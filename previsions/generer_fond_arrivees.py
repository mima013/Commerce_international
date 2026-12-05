"""Découpe les couches Natural Earth 1:10 millions autour des arrivées du carnet.

Exécution facultative avec les liaisons Python de GDAL et GEOS :
    python3 previsions/generer_fond_arrivees.py /chemin/vers/cache-natural-earth
Les archives officielles, dans le domaine public, sont téléchargées dans ce cache.
Le fond décrit le contexte régional, sans précision nautique ni infrastructures à quai.
"""

import argparse
import json
import shutil
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

from osgeo import ogr

WEB = Path(__file__).resolve().parent / "web"
COUCHES = {
    "pays": ("cultural", "admin_0_countries"),
    "villes": ("cultural", "populated_places_simple"),
    "provinces": ("cultural", "admin_1_states_provinces_lines"),
    "rivieres": ("physical", "rivers_lake_centerlines"),
    "lacs": ("physical", "lakes"),
}


def obtenir_archive(cache, famille, nom):
    archive = cache / f"ne_10m_{nom}.zip"
    if not archive.exists():
        url = f"https://naturalearth.s3.amazonaws.com/10m_{famille}/{archive.name}"
        temporaire = archive.with_suffix(".part")
        with urlopen(url, timeout=120) as source, temporaire.open("wb") as sortie:
            shutil.copyfileobj(source, sortie)
        with ZipFile(temporaire) as zipfile:
            if zipfile.testzip() is not None:
                raise ValueError(f"Archive Natural Earth endommagée : {url}")
        temporaire.replace(archive)
    return ogr.Open("/vsizip/" + str(archive.resolve()))


def emprise(escale):
    points = [escale.get("port"), escale.get("ville"), *escale.get("intermediaires", []),
              *escale.get("pointsTerrestres", [])]
    coords = [(p["lon"], p["lat"]) for p in points if p]
    if not coords:
        return None
    longitudes, latitudes = zip(*coords)
    return [round(min(longitudes) - 1.6, 4), round(min(latitudes) - 1.15, 4),
            round(max(longitudes) + 1.6, 4), round(max(latitudes) + 1.15, 4)]


def rectangle(b):
    w, s, e, n = b
    return ogr.CreateGeometryFromWkt(f"POLYGON (({w} {s},{e} {s},{e} {n},{w} {n},{w} {s}))")


def geometrie_decoupee(geometrie, cadre, tolerance, polygones):
    # Intersecter séparément les îles évite de parcourir le monde pour chaque port.
    if geometrie.GetGeometryName().startswith("MULTI"):
        morceaux = [geometrie.GetGeometryRef(i) for i in range(geometrie.GetGeometryCount())]
    else:
        morceaux = [geometrie]
    multi = ogr.Geometry(ogr.wkbMultiPolygon if polygones else ogr.wkbMultiLineString)
    noms = ("POLYGON", "MULTIPOLYGON") if polygones else ("LINESTRING", "MULTILINESTRING")
    c_ouest, c_est, c_sud, c_nord = cadre.GetEnvelope()
    for partie in morceaux:
        ouest, est, sud, nord = partie.GetEnvelope()
        if est < c_ouest or ouest > c_est or nord < c_sud or sud > c_nord:
            continue
        geo = partie.Intersection(cadre)
        if not geo or geo.IsEmpty():
            continue
        if geo.GetGeometryName() == noms[0]:
            multi.AddGeometry(geo)
        else:
            for i in range(geo.GetGeometryCount()):
                enfant = geo.GetGeometryRef(i)
                if enfant.GetGeometryName() == noms[0]:
                    multi.AddGeometry(enfant)
    if not multi.GetGeometryCount():
        return None
    geo = multi.SimplifyPreserveTopology(tolerance)
    if geo.GetGeometryCount() == 1 and geo.GetGeometryName() == noms[1]:
        geo = geo.GetGeometryRef(0).Clone()
    coordonnees = json.loads(geo.ExportToJson(options=["COORDINATE_PRECISION=4"]))
    if not polygones:
        # De très courts fragments de limite se réduisent à un point après arrondi.
        lignes = coordonnees["coordinates"]
        if coordonnees["type"] == "LineString":
            lignes = [lignes]
        lignes = [ligne for ligne in lignes if any(p != ligne[0] for p in ligne[1:])]
        if not lignes:
            return None
        if len(lignes) == 1:
            coordonnees = {"type": "LineString", "coordinates": lignes[0]}
        else:
            coordonnees = {"type": "MultiLineString", "coordinates": lignes}
    ouest, est, sud, nord = geo.GetEnvelope()
    return {
        "bbox": [round(c, 4) for c in (ouest, sud, est, nord)],
        "geometry": coordonnees,
    }


def couche_locale(ds, genre, b):
    resultat = []
    cadre = rectangle(b)
    couche = ds.GetLayer()
    couche.SetSpatialFilterRect(*b)
    # Les arrivées par voie intérieure couvrent parfois plusieurs pays.
    grande = b[2] - b[0] > 6 or b[3] - b[1] > 5
    fin = 0.0025 if genre == "pays" else 0.004
    tolerance = fin * (2.5 if grande else 1)
    for f in couche:
        geom = f.GetGeometryRef()
        if geom is None:
            continue
        if genre == "villes":
            resultat.append((f.GetField("pop_max") or 0, {
                "nom": f.GetField("name"), "lon": round(geom.GetX(), 4), "lat": round(geom.GetY(), 4)
            }))
            continue
        entree = geometrie_decoupee(geom, cadre, tolerance, genre in ("pays", "lacs"))
        if entree is None:
            continue
        if genre == "pays":
            entree["nom"] = f.GetField("NAME_FR") or f.GetField("ADMIN")
            code = f.GetField("ISO_A3_EH")
            entree["code"] = f.GetField("ADM0_A3") if code in (None, "-99") else code
        elif genre in ("lacs", "rivieres"):
            entree["type"] = "lac" if genre == "lacs" else "riviere"
            nom = f.GetField("name_fr") or f.GetField("name")
            if nom:
                entree["nom"] = nom
        resultat.append(entree)
    if genre == "villes":
        return [v for _, v in sorted(resultat, key=lambda v: -v[0])[:100]]
    return resultat


def produire(cache):
    cache.mkdir(parents=True, exist_ok=True)
    bases = {cle: obtenir_archive(cache, *desc) for cle, desc in COUCHES.items()}
    escales = json.loads((WEB / "escales-monde.json").read_text(encoding="utf8"))["destinations"]
    fonds = {}
    for code, e in escales.items():
        b = emprise(e)
        if not b:
            continue
        contenu = {nom: couche_locale(ds, nom, b) for nom, ds in bases.items()}
        fonds[code] = {"bbox": b, "pays": contenu["pays"], "villes": contenu["villes"],
                       "provinces": contenu["provinces"], "eaux": contenu["rivieres"] + contenu["lacs"]}
    dest = WEB / "geographie-arrivees.json"
    dest.write_text(json.dumps(fonds, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    return len(fonds), dest.stat().st_size


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    ogr.UseExceptions()
    nombre, octets = produire(parser.parse_args().cache)
    print(f"{nombre} fonds régionaux · {octets:,} octets")
