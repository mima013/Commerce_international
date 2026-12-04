"""Vérifie la géographie et la continuité des itinéraires dans la page distribuée."""
import math
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path


class CheminsSVG(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.chemins = {}
        self.feed(page)

    def handle_starttag(self, tag, attributs):
        attrs = dict(attributs)
        if tag == "path" and "id" in attrs and "d" in attrs:
            self.chemins[attrs["id"]] = attrs["d"]


def projection(longitude, latitude):
    return 199 + 13 * longitude, 164 - 10 * latitude


def points(chemin):
    coordonnees = iter(map(float, re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", chemin)))
    return list(zip(coordonnees, coordonnees, strict=True))


def contient(chemin, point):
    """Parité des intersections du rayon horizontal, y compris les enclaves et îles."""
    x, y = point
    dedans = False
    for contour in re.findall(r"M([^zZ]+)[zZ]", chemin):
        sommets = points(contour)
        for (a, b), (c, d) in zip(sommets, sommets[1:] + sommets[:1]):
            if (b > y) != (d > y) and x < a + (y - b) * (c - a) / (d - b):
                dedans = not dedans
    return dedans


class TestCarteGeo(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        page = (Path(__file__).resolve().parents[1] / "carte.html").read_text(encoding="utf-8")
        cls.chemins = CheminsSVG(page).chemins

    def test_les_six_pays_occupent_leurs_emplacements_respectifs(self):
        # Points intérieurs éloignés des côtes et frontières simplifiées.
        reperes = {"COD": (23, -4), "ZMB": (28, -14), "ZWE": (29, -19),
                   "TZA": (35, -6), "ZAF": (25, -30), "CIV": (-5.5, 7.5)}
        for pays, coordonnees in reperes.items():
            with self.subTest(pays=pays):
                survoles = {code for code in reperes
                            if contient(self.chemins["geo-" + code], projection(*coordonnees))}
                self.assertEqual(survoles, {pays})

    def test_le_conteneur_rejoint_le_bon_port_puis_abidjan(self):
        sortie = points(self.chemins["sortie-rdc"])
        self.assertLess(math.dist(sortie[0], projection(27.47, -11.67)), 3, "Départ à Lubumbashi")
        self.assertLess(math.dist(sortie[-1], projection(27.80, -12.28)), 3, "Sortie à Kasumbalesa")
        for corridor, port in {"durban": (31.05, -29.87), "dar": (39.29, -6.82)}.items():
            with self.subTest(corridor=corridor):
                terre = points(self.chemins["terre-" + corridor])
                mer = points(self.chemins["mer-" + corridor])
                self.assertLess(math.dist(sortie[-1], terre[0]), 1)
                self.assertLess(math.dist(terre[-1], projection(*port)), 3)
                self.assertLess(math.dist(terre[-1], mer[0]), 1)
                self.assertLess(math.dist(mer[-1], projection(-4.02, 5.26)), 3)
                self.assertGreater(max(y for _, y in mer), projection(20, -34.83)[1],
                                   "Les deux itinéraires maritimes contournent le sud de l’Afrique")

    def test_les_branches_documentaires_rejoignent_leurs_ports(self):
        # La branche de Beira quitte le corridor du sud à Harare.
        reperes = {"lobito": ((27.47, -11.67), (13.55, -12.35)),
                   "beira": ((31.05, -17.83), (34.84, -19.83))}
        for corridor, (depart, port) in reperes.items():
            with self.subTest(corridor=corridor):
                trajet = points(self.chemins["documentaire-" + corridor])
                self.assertLess(math.dist(trajet[0], projection(*depart)), 3)
                self.assertLess(math.dist(trajet[-1], projection(*port)), 3)


if __name__ == "__main__":
    unittest.main()
