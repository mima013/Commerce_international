"""Projette les mêmes coordonnées pour la carte d’ensemble et le carnet des tronçons."""


def projeter(lon, lat):
    return 199 + 13 * lon, 164 - 10 * lat


def chemin_svg(coordonnees):
    points = [f"{x:.3f} {y:.3f}" for x, y in (projeter(*p) for p in coordonnees)]
    return "M" + points[0] + " L" + " ".join(points[1:])


def chemin_axe(troncons, axe):
    positions = []
    for troncon in troncons:
        if troncon["axe"] != axe:
            continue
        coords = troncon["geometrie"]
        if len(coords) < 2:
            raise ValueError(f"Géométrie incomplète pour {troncon['id']}")
        if positions and positions[-1] != coords[0]:
            raise ValueError(f"Rupture de tracé à {troncon['id']}")
        positions.extend(coords[1:] if positions else coords)
    if not positions:
        raise ValueError(f"Tracé absent pour l’axe {axe}")
    return chemin_svg(positions)


def inserer_routes(carte, routes):
    corridors = routes["corridors"]
    carte = carte.replace("__ROUTE_RDC__", chemin_axe(corridors["Durban"], 3))
    for port, cle in [("Durban", "DURBAN"), ("Dar es Salaam", "DAR")]:
        carte = carte.replace(f"__ROUTE_{cle}__", chemin_axe(corridors[port], 4))
        carte = carte.replace(f"__MER_{cle}__", chemin_axe(corridors[port], 5))
    for cle in ["lubumbashi", "kasumbalesa", "dar", "durban", "abidjan"]:
        point = routes["points"][cle]
        x, y = projeter(point["lon"], point["lat"])
        carte = carte.replace(f"__X_{cle.upper()}__", f"{x:.3f}")
        carte = carte.replace(f"__Y_{cle.upper()}__", f"{y:.3f}")
    return carte
