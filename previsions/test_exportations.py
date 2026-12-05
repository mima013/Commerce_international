"""Contrôles du périmètre douanier et du fond de carte livré avec le site."""
import json
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
import unittest


WEB = Path(__file__).resolve().parent / "web"


class TestExportations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.donnees = json.loads((WEB / "donnees-exportations.json").read_text(), parse_float=Decimal)

    def test_destinations_cartographiees(self):
        monde = json.loads((WEB / "monde-exportations.json").read_text())
        pays = {p["iso3"]: p for p in monde["countries"]}
        lignes = self.donnees["observations"]
        partenaires = {r["iso3"] for r in lignes}
        self.assertEqual(partenaires, set(self.donnees["partners"]))
        self.assertTrue(partenaires.isdisjoint({"WLD", "UNS", "COD"}))
        self.assertEqual(len(lignes), len({(r["year"], r["code"], r["iso3"]) for r in lignes}))
        for iso in partenaires | {"COD"}:
            self.assertTrue(0 <= pays[iso]["x"] <= monde["viewBox"][2], iso)
            self.assertTrue(0 <= pays[iso]["y"] <= monde["viewBox"][3], iso)

    def test_sommes_par_annee_et_produit(self):
        groupes = defaultdict(list)
        for r in self.donnees["observations"] + self.donnees["unspecified"]:
            groupes[r["year"], r["code"]].append(r["kusd"])
            metal = self.donnees["products"][r["code"]]["metal"]
            self.assertIn(r["code"], self.donnees["coverage"][metal])
        totaux = {(r["year"], r["code"]): r["kusd"] for r in self.donnees["worldTotals"]}
        self.assertEqual(groupes.keys(), totaux.keys())
        for cle, montants in groupes.items():
            # WITS arrondit chaque ligne et le montant mondial à 0,01 millier USD.
            marge = (len(montants) + 1) * Decimal("0.005")
            self.assertLessEqual(abs(sum(montants) - totaux[cle]), marge, cle)

    def test_arrondis_et_masses_absentes(self):
        valeurs = {(r["year"], r["code"], r["iso3"]): r for r in self.donnees["observations"]}
        finlande = valeurs[2024, "282200", "FIN"]
        self.assertEqual((finlande["kusd"], finlande["kg"]), (0, 2))
        self.assertIsNone(valeurs[2025, "260500", "ZAF"]["kg"])
        self.assertEqual(valeurs[2024, "260300", "SRB"]["kusd"], Decimal("70868.88"))


if __name__ == "__main__":
    unittest.main()
