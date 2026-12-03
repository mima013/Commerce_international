"""Tests de la transmission, des dates et de la parité Python / JavaScript."""
import json
import shutil
import subprocess
import unittest

import numpy as np

from chaine import ENTREES, RACINE, charger_modeles, predire
from donnees import charger, matrices
from entrainer import evaluer


class TestChaine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.modeles = charger_modeles(RACINE / "modeles")
        cls.dossiers = charger(RACINE / "donnees")
        cls.exemple = json.loads((RACINE / "exemples" / "cobalt.json").read_text(encoding="utf-8"))

    def test_transmission_physique_et_effet(self):
        sorties = predire(self.modeles, self.exemple)
        self.assertEqual(len(sorties), 7)
        self.assertIsNone(sorties[0]["entree_amont"])
        for a, b in zip(sorties, sorties[1:]):
            self.assertEqual(a["prevision"], b["entree_amont"])
        jours_physiques = [s["prevision"] for s in sorties[2:6]]
        self.assertEqual(jours_physiques, sorted(jours_physiques))
        self.assertGreaterEqual(sorties[0]["prevision"], 0)
        self.assertLessEqual(sorties[0]["prevision"], self.exemple["masse_nette_t"])
        autres = predire(self.modeles, {**self.exemple, "masse_nette_t": 19})
        self.assertTrue(all(a["prevision"] != b["prevision"] for a, b in zip(sorties, autres, strict=True)))

    def test_entrees_invalides(self):
        for champ, invalide in [("masse_nette_t", 0), ("prix_ref_usd_t", float("inf")),
                                ("taux_payabilite", 80), ("port_transit", "inconnu"),
                                ("date_lot", "2026-02-30"), ("prime_usd_t", -99000)]:
            with self.subTest(champ=champ), self.assertRaises(ValueError):
                predire(self.modeles, {**self.exemple, champ: invalide})

    def test_independance_des_etiquettes_de_test(self):
        x, y = matrices(self.dossiers)
        bilan, a = evaluer(self.dossiers, x, y, 10)
        futurs = self.dossiers.date_lot.ge(bilan["coupure"]).to_numpy()
        en_cours = ~futurs & self.dossiers.disponible_le.ge(bilan["coupure"]).to_numpy()
        y[en_cours | futurs, :] += 50
        _, b = evaluer(self.dossiers, x, y, 10)
        np.testing.assert_allclose(a["predit"], b["predit"])
        np.testing.assert_allclose(b["observe"] - a["observe"], 50.0)

    @unittest.skipUnless(shutil.which("node"), "Node.js facultatif pour le test inter-langages")
    def test_moteur_integre_a_la_page(self):
        scenarios = self.dossiers[list(ENTREES)].copy()
        scenarios["date_lot"] = scenarios["date_lot"].dt.strftime("%Y-%m-%d")
        cas = scenarios.to_dict(orient="records") + [self.exemple]
        # Relire le JS et les poids effectivement embarqués dans carte.html.
        js = r'''
const fs = require("node:fs");
const vm = require("node:vm");
const page = fs.readFileSync(process.argv[1], "utf8");
const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
const paquet = JSON.parse(scripts[0][1]);
const moteur = scripts[1][1];
const contexte = {modeles: paquet.modeles, cas: JSON.parse(fs.readFileSync(0, "utf8"))};
vm.createContext(contexte);
vm.runInContext(moteur, contexte);
// Un affichage différé de sept résultats précalculés ne respecte pas le mode pas à pas.
const visites = [];
const sondes = paquet.modeles.map(m => ({...m, get interception() {
  visites.push(m.axe);
  return m.interception;
}}));
const it = contexte.predireParEtapes(sondes, contexte.cas[0]);
const verification = require("node:assert/strict");
verification.equal(visites.length, 0);
let precedent = null;
for (let axe = 1; axe <= 7; axe++) {
  const r = it.next().value;
  verification.deepEqual(visites, Array.from({length: axe}, (_, i) => i + 1));
  verification.equal(r.entree_amont, precedent);
  precedent = r.prevision;
}
verification.equal(it.next().done, true);
const sortie = contexte.cas.map(s => contexte.predireCascade(paquet.modeles, s));
process.stdout.write(JSON.stringify(sortie));
'''
        page = RACINE.parent / "carte.html"
        copie = subprocess.run(["node", "-e", js, str(page)], input=json.dumps(cas), text=True,
                               capture_output=True, check=True)
        for s, web in zip(cas, json.loads(copie.stdout), strict=True):
            python = predire(self.modeles, s)
            for a, b in zip(python, web, strict=True):
                self.assertEqual(a["cible"], b["cible"])
                self.assertEqual(a.get("date_estimee"), b.get("date_estimee"))
                self.assertAlmostEqual(a["prevision"], b["prevision"], places=8)
                if a["entree_amont"] is not None:
                    self.assertAlmostEqual(a["entree_amont"], b["entree_amont"], places=8)


if __name__ == "__main__":
    unittest.main()
