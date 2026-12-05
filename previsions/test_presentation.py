"""Vérifie la disposition du carnet dans la page HTML distribuée."""
import unittest
from html.parser import HTMLParser
from pathlib import Path


class Emplacements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parents = []
        self.chemins = {}

    def handle_starttag(self, tag, attrs):
        attributs = dict(attrs)
        identifiant = attributs.get("id")
        classes = attributs.get("class", "").split()
        if identifiant:
            self.chemins[identifiant] = [*self.parents]
        if tag not in {"area", "base", "br", "col", "embed", "hr", "img", "input",
                       "link", "meta", "param", "source", "track", "wbr"}:
            self.parents.append((tag, identifiant, classes))

    def handle_endtag(self, tag):
        for indice in range(len(self.parents) - 1, -1, -1):
            if self.parents[indice][0] == tag:
                del self.parents[indice:]
                return


class TestPresentationCarte(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        emplacements = Emplacements()
        page = Path(__file__).resolve().parents[1] / "carte.html"
        emplacements.feed(page.read_text(encoding="utf-8"))
        cls.chemins = emplacements.chemins

    def test_details_et_vues_d_ensemble_partagent_leur_colonne(self):
        for detail, vue, bouton in [("atlas-local", "atlas-fenetre", "atlas-mode-detail"),
                                    ("detail-monde", "voyage-ensemble", "voyage-ouvrir-detail")]:
            with self.subTest(detail=detail):
                colonne = self.chemins[detail]
                self.assertEqual(self.chemins[vue], colonne)
                self.assertEqual(self.chemins[bouton][:-1], colonne)
                self.assertIn("scene", colonne[-2][2])

    def test_mesure_dans_la_fiche_a_cote_de_la_carte(self):
        for detail, mesure in [("atlas-local", "valeur-sortie"), ("detail-monde", "voyage-sortie")]:
            with self.subTest(detail=detail):
                scene = self.chemins[detail][:-1]
                chemin = self.chemins[mesure]
                self.assertEqual(chemin[:len(scene)], scene)
                self.assertIn("fiche", chemin[len(scene)][2])
