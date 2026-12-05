"""Extraire les itinéraires de scénario du réseau maritime SeaRoute (Eurostat).

Entrée : marnet_plus_5km.gpkg, révision et source dans SOURCE. Les résultats
sont embarqués et ne nécessitent ni service de routage ni connexion à l'exécution.
"""
import argparse
from collections import defaultdict
from heapq import heappop, heappush
import json
import math
from pathlib import Path
import sqlite3
import struct

WEB = Path(__file__).resolve().parent / "web"
SOURCE = "https://github.com/eurostat/searoute/blob/88a2e568a8e0144d1f5a81c3931a7bc2bcce6901/modules/core/src/main/resources/marnet/marnet_plus_5km.gpkg"
# Le fichier Eurostat porte lui-même le nom des détroits et des canaux traversés.
PASSAGES = {"babelmandeb": "Détroit de Bab-el-Mandeb", "dover": "Pas de Calais",
            "gibraltar": "Détroit de Gibraltar", "kiel": "Canal de Kiel", "corinth": "Canal de Corinthe",
            "magellan": "Détroit de Magellan", "malacca": "Détroit de Malacca",
            "panama": "Canal de Panama", "suez": "Canal de Suez"}
# Ces positions servent à NOMMER un sommet de la route calculée s'il passe
# dans la zone indiquée (rayon en km). Elles ne forcent aucune escale.
ZONES = [
    ("Canal du Mozambique", 41.5, -18, 320), ("Au sud du cap des Aiguilles", 20, -35.8, 150),
    ("Au large de la Namibie", 12, -22, 270), ("Au large de l’Angola", 10.8, -10, 250),
    ("Golfe de Guinée", 2, 1, 360), ("Au large du Sénégal", -18.5, 14.7, 230),
    ("Au large des Canaries", -17.2, 27.4, 260), ("Au large d’Ouessant", -5.5, 48.5, 120),
    ("Manche occidentale", -3, 49.5, 160), ("Mer du Nord", 4.5, 53.3, 200),
    ("Skagerrak", 8.4, 57.8, 125), ("Mer Baltique", 19, 57, 230),
    ("Au sud de la Sicile", 14, 36, 140), ("Mer Rouge", 38, 20.5, 280),
    ("Golfe d’Aden", 48, 12.7, 230), ("Détroit d’Ormuz", 56.5, 26.5, 90),
    ("Mer d’Arabie", 64, 14, 470), ("Au sud du Sri Lanka", 80.4, 5.4, 230),
    ("Mer d’Andaman", 94.5, 7.5, 230), ("Détroit de Singapour", 103.75, 1.17, 65),
    ("Mer de Chine méridionale", 111, 12.5, 330), ("Détroit de Taïwan", 119.4, 24.4, 135),
    ("Mer de Chine orientale", 123, 28, 260), ("Détroit de Corée", 129.2, 34.4, 140),
    ("Approches de New York", -73.4, 40.25, 95), ("Approches du Saint-Laurent", -60, 48, 190),
    ("Mer des Caraïbes", -71, 15, 370), ("Au large de Madagascar", 51.5, -16, 300),
    ("Au large du Kenya", 41.6, -3.5, 160), ("Au large de la Tanzanie", 40.4, -6.4, 160),
]


def distance(a, b):
    lon, lat = map(math.radians, a)
    lon2, lat2 = map(math.radians, b)
    h = math.sin((lat2-lat)/2)**2 + math.cos(lat)*math.cos(lat2)*math.sin((lon2-lon)/2)**2
    return 12742 * math.asin(math.sqrt(min(h, 1)))


def lire_geometrie(blob):
    enveloppe = (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]
    debut = 8 + enveloppe
    ordre = "<" if blob[debut] else ">"
    type_geo, n = struct.unpack_from(ordre + "II", blob, debut+1)
    if type_geo != 2 or n < 2:
        raise ValueError("Ligne GeoPackage invalide")
    return tuple((round(x, 5), round(y, 5)) for x, y in struct.iter_unpack(ordre+"dd", blob[debut+9:]))


def reseau(fichier):
    graph = defaultdict(dict)
    with sqlite3.connect(fichier.resolve().as_uri()+"?mode=ro", uri=True) as db:
        for blob, passage in db.execute('SELECT geometry, pass FROM type'):
            # Aucun scénario n'a besoin d'emprunter un passage saisonnier polaire.
            if passage in ("northwest", "northeast", "bering"):
                continue
            coords = lire_geometrie(blob)
            for a, b in zip(coords, coords[1:]):
                if a != b:
                    poids = distance(a, b)
                    graph[a][b] = graph[b][a] = (poids, PASSAGES.get(passage))
    return graph


def dijkstra(graph, origine):
    cout = {origine: 0.0}
    avant = {}
    file = [(0.0, origine)]
    while file:
        n, a = heappop(file)
        if n != cout[a]:
            continue
        for b, (longueur, _) in graph[a].items():
            val = n + longueur
            if val < cout.get(b, math.inf):
                avant[b], cout[b] = a, val
                heappush(file, (val, b))
    return avant


def nom_large(p):
    x, y = p
    return f"En mer · {abs(y):.1f}° {'N' if y>=0 else 'S'}, {abs(x):.1f}° {'E' if x>=0 else 'O'}".replace(".", ",")


def reperer(chemin, graph):
    cumul = [0.]
    passages = {}
    for i, (a, b) in enumerate(zip(chemin, chemin[1:]), 1):
        km, nom = graph[a][b]
        cumul.append(cumul[-1] + km)
        if nom:
            passages.setdefault(nom, []).append(i)
    total = cumul[-1]
    if total < 16:
        return []
    candidats = [(indices[len(indices)//2], nom) for nom,indices in passages.items()]
    for nom, lon, lat, rayon in ZONES:
        i = min(range(len(chemin)), key=lambda k: distance(chemin[k], (lon,lat)))
        if distance(chemin[i],(lon,lat)) <= rayon:
            candidats.append((i, nom))
    controles = {}
    for i, nom in candidats:
        if 80 < cumul[i] < total-100 and all(abs(cumul[i]-cumul[j]) > 160 for j in controles):
            controles[i] = nom
    # Un tronçon d'approche conserve son propre cadrage près du port choisi.
    approche = min(range(len(cumul)), key=lambda k: abs(total-cumul[k]-min(80,total*.35)))
    if 0 < approche < len(cumul)-1:
        controles[approche] = "Approche maritime"
    for a, b in zip([0, *sorted(controles)], [*sorted(controles),len(chemin)-1]):
        subdivisions = math.ceil((cumul[b]-cumul[a])/2300)
        for j in range(1,subdivisions):
            cible = cumul[a] + (cumul[b]-cumul[a])*j/subdivisions
            i = min(range(a+1,b),key=lambda k:abs(cumul[k]-cible),default=a)
            if a < i < b:
                controles[i] = nom_large(chemin[i])
    return sorted(controles.items())


def construire(gpkg):
    from entrainer import charger_routes
    routes, _ = charger_routes(WEB)
    escales = json.loads((WEB / "escales-monde.json").read_text())["destinations"]
    graph = reseau(gpkg)
    # Rechercher les raccordements dans la composante océanique connectée.
    reference = min(graph, key=lambda p:distance(p,(39.4,-6.7)))
    sommets = set(dijkstra(graph, reference)) | {reference}
    def proche(point):
        cible = (point["lon"],point["lat"])
        return min(sommets,key=lambda p:distance(p,cible))
    arrivees = {iso:proche((d.get("intermediaires") or [d["port"]])[0])
                for iso,d in escales.items() if d.get("port")}
    points, numeros, trajets = [], {}, {}
    for port, sections in routes["corridors"].items():
        dernier = [s for s in sections if s["mode"] != "mer"][-1]["points"][-1]
        origine = proche(routes["points"][dernier])
        precedent = dijkstra(graph, origine)
        trajets[port] = {}
        for iso, arrivee in arrivees.items():
            chemin = [arrivee]
            while chemin[-1] != origine:
                chemin.append(precedent[chemin[-1]])
            chemin.reverse()
            indices = []
            for point in chemin:
                if point not in numeros:
                    numeros[point]=len(points)
                    points.append(point)
                indices.append(numeros[point])
            trajets[port][iso] = {"trace":indices, "jalons":reperer(chemin,graph)}
    return {"source":SOURCE, "licence":"EUPL-1.2", "points":points, "trajets":trajets}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gpkg",type=Path)
    args=parser.parse_args()
    data=construire(args.gpkg)
    (WEB/"liaisons-maritimes.json").write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
