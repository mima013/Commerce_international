"""Vérifications des jointures et des champs facultatifs du tableau de bord."""
import json
import unittest

import pandas as pd

from chaine import RACINE
from donnees import charger_tables, lire_tables
from tableau_de_bord import construire_registre


class TestTableauDeBord(unittest.TestCase):
    def test_jointure_par_expedition(self):
        tables = lire_tables(RACINE / "donnees")
        tables["A5_Maritime"] = tables["A5_Maritime"].iloc[::-1]
        dossiers = charger_tables(tables)
        registre = construire_registre(dossiers, tables)
        self.assertEqual(len(registre), len(dossiers))
        premiere = next(ligne for ligne in registre if ligne["id"] == "SIM-001")
        self.assertEqual(premiere["scenario"]["masse_nette_t"], 22.079)
        self.assertEqual(premiere["couts"]["fret_usd"], 1687.28)
        self.assertEqual(premiere["echeance"], "2026-03-04")
        self.assertEqual(premiere["jalons"], ["2026-01-02", "2025-12-09", "2026-01-09",
                                              "2026-01-27", "2026-02-19", "2026-02-23", "2026-03-04"])

    def test_source_partielle_et_cout_nul(self):
        tables = lire_tables(RACINE / "donnees")
        tables["A7_Finance"] = tables["A7_Finance"].drop(columns="date_echeance")
        tables["A5_Maritime"].loc[0, "fret_usd"] = 0
        tables["A5_Maritime"].loc[0, "assurance_usd"] = pd.NA
        tables["A6_Douane_CI"] = tables["A6_Douane_CI"].drop(columns="droits_taxes_usd")
        registre = construire_registre(charger_tables(tables), tables)
        premiere = next(ligne for ligne in registre if ligne["id"] == "SIM-001")
        self.assertEqual(premiere["couts"]["fret_usd"], 0)
        self.assertIsNone(premiere["couts"]["assurance_usd"])
        self.assertIsNone(premiere["couts"]["droits_taxes_usd"])
        self.assertIsNone(premiere["echeance"])
        json.dumps(registre, allow_nan=False)


if __name__ == "__main__":
    unittest.main()
