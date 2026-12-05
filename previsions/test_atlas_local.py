"""Contrôle les tracés que l’atlas embarque dans la page utilisable hors ligne."""
import json
import math
import re
import unittest
from pathlib import Path


def distance_km(a, b):
    lon_a, lat_a = map(math.radians, a)
    lon_b, lat_b = map(math.radians, b)
    hav = math.sin((lat_b - lat_a) / 2) ** 2
    hav += math.cos(lat_a) * math.cos(lat_b) * math.sin((lon_b - lon_a) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(hav)))


class TestAtlasLocal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        web = Path(__file__).resolve().parent / "web"
        page = (web.parents[1] / "carte.html").read_text(encoding="utf-8")
        script = re.search(r'<script\b[^>]*\bid="routes-detail"[^>]*>(.*?)</script>', page, re.S)
        if not script:
            raise AssertionError("Les données de l’atlas détaillé manquent dans carte.html")
        cls.atlas = json.loads(script[1])
        cls.source = json.loads((web / "routes-detail.json").read_text(encoding="utf-8"))

    def test_la_page_distribue_les_traces_a_jour(self):
        for nom, troncons in self.source["corridors"].items():
            with self.subTest(port=nom):
                self.assertTrue(self.atlas["corridors"][nom] == troncons, "Régénérer carte.html.")
        for cle, point in self.source["points"].items():
            self.assertEqual(self.atlas["points"][cle], point)

    def test_liaisons_et_embarquements_sans_sauts(self):
        points = self.atlas["points"]
        ports_terrestres = {
            "Beira": ("beira", (34.84, -19.83)), "Lobito": ("lobito", (13.55, -12.35)),
            "Walvis Bay": ("walvis-bay", (14.50, -22.95)), "Nacala": ("nacala", (40.67, -14.53)),
        }
        self.assertTrue(ports_terrestres.keys() <= self.atlas["corridors"].keys())
        for port, troncons in self.atlas["corridors"].items():
            precedent = None
            ids = set()
            for s in troncons:
                with self.subTest(port=port, troncon=s["id"]):
                    self.assertNotIn(s["id"], ids)
                    ids.add(s["id"])
                    self.assertGreaterEqual(len(s["points"]), 2)
                    trace = s["geometrie"]
                    self.assertGreaterEqual(len(trace), 2)
                    for repere, position in [(s["points"][0], trace[0]), (s["points"][-1], trace[-1])]:
                        p = points[repere]
                        self.assertLess(distance_km(position, (p["lon"], p["lat"])), 6, repere)
                    if precedent:
                        self.assertEqual(precedent["points"][-1], s["points"][0])
                        self.assertLess(distance_km(precedent["geometrie"][-1], trace[0]), .5)
                    precedent = s
            with self.subTest(port=port):
                modes = [s["mode"] for s in troncons]
                if port not in {"Durban", "Dar es Salaam"}:
                    self.assertTrue(all(mode in {"route", "rail"} for mode in modes))
                    repere, coord_port = ports_terrestres[port]
                    self.assertEqual(troncons[-1]["points"][-1], repere)
                    self.assertLess(distance_km(troncons[-1]["geometrie"][-1], coord_port), 12)
                    continue
                embarquement = modes.index("mer")
                self.assertEqual(modes[:embarquement], ["route"] * embarquement)
                self.assertEqual(modes[embarquement:], ["mer"] * (len(modes) - embarquement))
                self.assertGreater(embarquement, 0)
                debut_mer = troncons[embarquement]["geometrie"][0]
                coord_port = {"Durban": (31.03, -29.87), "Dar es Salaam": (39.29, -6.83)}[port]
                self.assertLess(distance_km(debut_mer, coord_port), 12)
                self.assertLess(distance_km(troncons[-1]["geometrie"][-1], (-4.01, 5.27)), 12)

    def test_passages_frontaliers_dans_le_sens_de_lexportation(self):
        # Le tronçon commun sort de RDC à Kasumbalesa. Chaque branche franchit
        # ensuite ses propres frontières avant l'embarquement sur l'océan Indien.
        commun = [("Lubumbashi", (27.47, -11.67)), ("Kasumbalesa", (27.80, -12.28)),
                  ("Kapiri Mposhi", (28.67, -13.97))]
        branches = {
            "Durban": [("Chirundu", (28.85, -16.03)), ("Beitbridge", (29.99, -22.21))],
            "Dar es Salaam": [("Nakonde–Tunduma", (32.76, -9.31))],
        }
        for port, suite in branches.items():
            points = self.atlas["points"]
            jalons = [points[pid] for s in self.atlas["corridors"][port] if s["mode"] == "route"
                      for pid in s["points"]]
            dernier = -1
            for nom, coord in commun + suite:
                with self.subTest(port=port, jalon=nom):
                    distances = [distance_km((p["lon"], p["lat"]), coord) for p in jalons]
                    indice = distances.index(min(distances))
                    self.assertLess(distances[indice], 12)
                    self.assertGreater(indice, dernier)
                    dernier = indice


if __name__ == "__main__":
    unittest.main()
