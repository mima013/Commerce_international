"""Contrôles du calibrage terrestre et du calendrier international conditionnel."""
import copy
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from chaine import charger_modeles, predire
from entrainer import charger_routes
from international import construire_parametres, projeter_jalons


WEB = Path(__file__).resolve().parent / "web"


def routes_integrees():
    routes, _ = charger_routes(WEB)
    return routes


def lot(port, arrivee):
    return {"id": "TEST", "scenario": {"port_transit": port}, "jalons": [
        "2026-01-01", "2026-01-01", "2026-01-04", arrivee,
        "2026-02-14", "2026-02-20", "2026-02-18"
    ]}


class TestInternational(unittest.TestCase):
    def test_calibrage_port_et_origine(self):
        routes = routes_integrees()
        registre = [lot("Durban", "2026-01-14"), lot("Dar es Salaam", "2026-01-24")]
        modele = construire_parametres(registre, routes, "SIMULE")
        corridors = modele["corridors"]
        self.assertEqual(modele["n_calibrage"], 2)
        self.assertEqual(corridors["lubumbashi"]["Durban"]["distance_km"], 2755)
        self.assertEqual(corridors["lubumbashi"]["Dar es Salaam"]["distance_km"], 2158)
        pente = (2755 * 10 + 2158 * 20) / (2755 ** 2 + 2158 ** 2)
        self.assertAlmostEqual(modele["jours_par_km"], pente)
        self.assertAlmostEqual(corridors["lubumbashi"]["Durban"]["jours"], 2755 * pente)
        self.assertGreater(corridors["kolwezi"]["Durban"]["jours"], corridors["likasi"]["Durban"]["jours"])
        self.assertGreater(corridors["likasi"]["Durban"]["jours"], corridors["lubumbashi"]["Durban"]["jours"])
        self.assertEqual(modele["delais_reference"]["paiement"], -2)
        # Les coûts et les quantités du commerce mondial n'entrent pas dans ce calibrage.
        registre[0]["jalons"][3] = "2026-01-24"
        revise = construire_parametres(registre, routes, "SIMULE")
        self.assertGreater(revise["jours_par_km"], pente)

    def test_geometries_indicatives_ne_deviennent_pas_des_distances(self):
        routes = routes_integrees()
        routes["corridors"]["Port test"] = copy.deepcopy(routes["corridors"]["Durban"])
        del routes["corridors"]["Port test"][2]["distance_km"]
        model = construire_parametres([lot("Durban", "2026-01-14")], routes, "SIMULE")
        for origine in model["corridors"].values():
            for port in ["Lobito", "Port test"]:
                self.assertIsNone(origine[port]["distance_km"])
                self.assertIsNone(origine[port]["jours"])
                self.assertTrue(origine[port]["distance_indicative"])
                self.assertGreaterEqual(origine[port]["distance_documentee_km"], 0)
        self.assertEqual(model["corridors"]["kolwezi"]["Lobito"]["distance_documentee_km"], 0)

    def test_hypotheses_et_cascade(self):
        delais = dict(acheminement=12, transit=25, douane=3, paiement=9)
        self.assertEqual(projeter_jalons(5, delais), [17, 42, 45, 54])
        self.assertEqual(projeter_jalons(5, {**delais, "transit": 0, "paiement": -2}),
                         [17, 17, 20, 18])
        self.assertEqual(projeter_jalons(5, {**delais, "douane": None}), [17, 42, None, None])
        self.assertEqual(projeter_jalons(5, {}), [None] * 4)

    @unittest.skipUnless(shutil.which("node"), "La comparaison JavaScript requiert Node.js.")
    def test_memes_sorties_en_python_et_javascript(self):
        previsions = WEB.parent
        modeles = charger_modeles(previsions / "modeles")
        entrees = []
        for exemple in sorted((previsions / "exemples").glob("*.json")):
            lot_initial = json.loads(exemple.read_text())
            for jours in ([21.20686731127981, 25, 3, 9], [None, 25, 3, 9], [16, 0, 0, -1]):
                entrees.append({"lot": lot_initial, "delais": dict(zip(
                    ("acheminement", "transit", "douane", "paiement"), jours, strict=True))})
        programme = (WEB / "moteur.js").read_text() + "\n" + (WEB / "previsions-monde.js").read_text()
        programme += """
const {modeles, entrees} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(entrees.map(e =>
  prevoirAxesMonde(modeles, e.lot, e.delais).map(r => r.prevision)
)));
"""
        resultat = subprocess.run(["node", "-e", programme], check=True, text=True, capture_output=True,
                                  input=json.dumps({"modeles": modeles, "entrees": entrees}))
        for entree, sorties_js in zip(entrees, json.loads(resultat.stdout), strict=True):
            chaine_rdc = [s["prevision"] for s in predire(modeles[:3], entree["lot"])]
            sorties_py = chaine_rdc + projeter_jalons(chaine_rdc[-1], entree["delais"])
            for js, py in zip(sorties_js, sorties_py, strict=True):
                if py is None:
                    self.assertIsNone(js)
                else:
                    self.assertAlmostEqual(js, py)

    def test_donnees_invalides(self):
        with self.assertRaises(ValueError):
            construire_parametres([], routes_integrees(), "SIMULE")
        with self.assertRaises(ValueError):
            construire_parametres([lot("Durban", "2026-01-03")], routes_integrees(), "SIMULE")
        for value in ["", True, float("nan"), -1]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                projeter_jalons(5, {"transit": value})
        with self.assertRaises(ValueError):
            projeter_jalons(5, dict(acheminement=0, transit=0, douane=0, paiement=-9))


if __name__ == "__main__":
    unittest.main()
