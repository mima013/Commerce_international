"""Reconstruit les îles et les emprises portuaires de Yangshan (OSM, ODbL 1.0).

Utilisation facultative avec Python et GDAL/OGR :
    python3 previsions/generer_contours_yangshan.py dossier-cache
Les quatre extraits XML OSM WGS84 sont gardés dans le cache pour réutilisation.
La façade d'accostage conserve ses sommets OSM au dix-millionième de degré.
"""
import argparse
import json
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import Request, urlopen

from osgeo import ogr

WEB = Path(__file__).resolve().parent / "web"
BBOX = [121.86, 30.37, 122.62, 30.80]
EXTRAITS = {
    "ouest": [121.86, 30.37, 122.24, 30.80],
    "est-nord": [122.24, 30.585, 122.62, 30.80],
    "est-sud-ouest": [122.24, 30.37, 122.43, 30.585],
    "est-sud-est": [122.43, 30.37, 122.62, 30.585],
}
QUAI = 2390609752
TERMINAUX = {288011754: "Terminal de Yangshan · phases I à III",
             822111020: "Terminal automatisé de Yangshan · phase IV"}


def charger(cache):
    cache.mkdir(parents=True, exist_ok=True)
    nodes, ways = {}, {}
    for nom, bbox in EXTRAITS.items():
        f = cache / f"plage-{nom}.osm"
        if not f.exists():
            url = "https://api.openstreetmap.org/api/0.6/map?bbox=" + ",".join(map(str, bbox))
            req = Request(url, headers={"User-Agent": "Commerce-International/1.0 (educational map)"})
            tmp = f.with_suffix(".part")
            with urlopen(req, timeout=120) as reponse, tmp.open("wb") as sortie:
                shutil.copyfileobj(reponse, sortie)
            tmp.replace(f)
        racine = ET.parse(f).getroot()
        for el in racine.findall("node"):
            nodes[int(el.get("id"))] = (float(el.get("lon")), float(el.get("lat")))
        for el in racine.findall("way"):
            tags = {tag.get("k"): tag.get("v") for tag in el.findall("tag")}
            cle = int(el.get("id"))
            if tags.get("natural") == "coastline" or cle in TERMINAUX:
                ways[cle] = ([int(n.get("ref")) for n in el.findall("nd")], tags, int(el.get("version")))
    return nodes, ways


def anneaux(ways):
    restants = {cle: liste for cle, (liste, tags, _) in ways.items() if tags.get("natural") == "coastline"}
    # OSM oriente le littoral avec la terre à gauche. Raccorder aux nœuds identiques.
    suites = {}
    for cle, refs in restants.items():
        if refs[0] != refs[-1]:
            if refs[0] in suites:
                raise ValueError(f"Littoral bifurqué au nœud {refs[0]}")
            suites[refs[0]] = cle
    while restants:
        cle = min(restants)
        refs = list(restants.pop(cle))
        sources = [cle]
        while refs[-1] != refs[0]:
            suivant = suites.get(refs[-1])
            if suivant not in restants:
                raise ValueError(f"Littoral incomplet au nœud {refs[-1]}")
            sources.append(suivant)
            refs.extend(restants.pop(suivant)[1:])
        yield sources, refs


def polygone(coords):
    anneau = ogr.Geometry(ogr.wkbLinearRing)
    for x, y in coords:
        anneau.AddPoint_2D(x, y)
    zone = ogr.Geometry(ogr.wkbPolygon)
    zone.AddGeometry(anneau)
    return zone


def objet(geom):
    w, e, s, n = geom.GetEnvelope()
    return {"bbox": [round(x, 7) for x in (w, s, e, n)],
            "geometry": json.loads(geom.ExportToJson(options=["COORDINATE_PRECISION=7"]))}


def produire(cache):
    ogr.UseExceptions()
    nodes, ways = charger(cache)
    w, s, e, n = BBOX
    cadre = polygone([(w,s),(e,s),(e,n),(w,n),(w,s)])
    terres, quais, ile_terminal = [], [], None
    for ids, refs in anneaux(ways):
        coords = [nodes[i] for i in refs]
        # Inverser les axes d'un anneau intérieur le remplirait comme une île.
        aire_signee = sum(a[0]*b[1] - b[0]*a[1] for a,b in zip(coords, coords[1:]))
        if aire_signee <= 0:
            raise ValueError(f"Anneau de littoral intérieur à traiter : {ids}")
        geo = polygone(coords)
        if not geo.IsValid():
            geo = geo.MakeValid()
        geo = geo.Intersection(cadre)
        if geo.IsEmpty():
            continue
        garder = QUAI in refs
        geo = geo if garder else geo.SimplifyPreserveTopology(0.00009)
        entree = objet(geo)
        entree["osm"] = ids
        terres.append(entree)
        if garder:
            ile_terminal = geo
    accostage = ogr.Geometry(ogr.wkbPoint)
    accostage.AddPoint_2D(*nodes[QUAI])
    if ile_terminal is None or ile_terminal.Boundary().Distance(accostage) > 1e-8:
        raise ValueError("Le repère d’accostage doit appartenir à la côte OSM.")
    terre = ogr.Geometry(ogr.wkbMultiPolygon)
    for t in terres:
        g = ogr.CreateGeometryFromJson(json.dumps(t["geometry"]))
        if g.GetGeometryName() == "MULTIPOLYGON":
            for m in g:
                terre.AddGeometry(m)
        else:
            terre.AddGeometry(g)
    for ident, nom in TERMINAUX.items():
        refs, _, version = ways[ident]
        zone = polygone([nodes[i] for i in refs])
        # L'emprise industrielle est un usage des terres. L'eau du port reste visible.
        geom = zone.Intersection(terre.UnionCascaded())
        if geom.IsEmpty():
            raise ValueError(f"Terminal hors terre : {ident}")
        if geom.GetGeometryName() == "GEOMETRYCOLLECTION":
            parties = [m.Clone() for m in geom if m.GetGeometryName() == "POLYGON"]
            ensemble = ogr.Geometry(ogr.wkbMultiPolygon)
            for m in parties:
                ensemble.AddGeometry(m)
            geom = ensemble.UnionCascaded()
        quais.append({**objet(geom), "nom": nom, "type": "terminal",
                      "osm": ident, "version": version,
                      "source": f"https://www.openstreetmap.org/way/{ident}"})
    data = {"bbox": BBOX, "terres": terres, "quais": quais,
            "sources": [{"nom": "© les contributeurs d’OpenStreetMap · littoral et terre-pleins de Yangshan (ODbL 1.0)",
                         "url": "https://www.openstreetmap.org/copyright"},
                        {"nom": "Façade du quai · nœud OpenStreetMap", "url": f"https://www.openstreetmap.org/node/{QUAI}"}]}
    dest = WEB / "yangshan.json"
    dest.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")
    print(f"{len(terres)} surfaces de terre · {len(quais)} emprises portuaires · {dest.stat().st_size} octets")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    produire(parser.parse_args().cache)
