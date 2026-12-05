"""Calibrage du segment terrestre et repères de scénario pour les destinations internationales."""
from __future__ import annotations

from datetime import date
from math import asin, cos, isfinite, radians, sin, sqrt
from statistics import median


ORIGINES = ("lubumbashi", "likasi", "kolwezi")
DELAIS = ("acheminement", "transit", "douane", "paiement")


def longueur_km(points):
    """Longueur géodésique d'une polyligne en longitude/latitude (approximation sphérique)."""
    longueur = 0.0
    for depart, arrivee in zip(points, points[1:]):
        lon_a, lat_a = map(radians, depart)
        lon_b, lat_b = map(radians, arrivee)
        h = sin((lat_b - lat_a) / 2) ** 2 + cos(lat_a) * cos(lat_b) * sin((lon_b - lon_a) / 2) ** 2
        longueur += 12_742 * asin(sqrt(min(1.0, h)))
    return longueur


def caracteriser_corridors(routes):
    """Distances documentées des tracés terrestres disponibles. La section d'approche suit le même choix que la carte."""
    corridors = routes["corridors"]
    approche = corridors["Lobito"][0]
    coordonnees = approche["geometrie"]
    approche_par_origine = {}
    for origine in ORIGINES:
        lieu = routes["points"][origine]
        index = coordonnees.index([lieu["lon"], lieu["lat"]])
        proportion = longueur_km(coordonnees[:index + 1]) / longueur_km(coordonnees)
        approche_par_origine[origine] = approche["distance_km"] * proportion

    resultat = {origine: {} for origine in ORIGINES}
    for port, parcours in corridors.items():
        terrestres = [t for t in parcours if t["mode"] in ("route", "rail")]
        if not terrestres:
            raise ValueError(f"Aucune section terrestre pour {port}.")
        longueurs = [t.get("distance_km") for t in terrestres]
        if any(v is not None and (not isfinite(v) or v < 0) for v in longueurs):
            raise ValueError(f"Distance de tronçon invalide pour {port}.")
        km_documentes = sum(v for v in longueurs if v is not None)
        rail = any(t["mode"] == "rail" for t in terrestres)
        incomplete = any(v is None for v in longueurs)
        for origine, approche_km in approche_par_origine.items():
            # Vers Lobito la ville est sur le tracé de départ ; vers les autres ports elle ajoute une approche.
            distance = km_documentes - approche_km if port == "Lobito" else km_documentes + approche_km
            if not isfinite(distance) or distance < 0 or (distance == 0 and not incomplete):
                raise ValueError(f"Distance invalide pour {origine} et {port}.")
            resultat[origine][port] = {"distance_km": None if incomplete else round(distance, 1),
                                       "distance_documentee_km": round(distance, 1),
                                       "mode": "route_rail" if rail else "route",
                                       "distance_indicative": incomplete}
    return resultat


def construire_parametres(registre, routes, statut):
    """Ajuste jours = coefficient × km par moindres carrés, sans constante, pour A4.

    Les distances des corridors au départ de Lubumbashi servent de repère géographique
    aux lots du site-école. La cible est l'intervalle entre la sortie autorisée (A3) et
    l'arrivée au port (A4), attentes comprises. A5–A7 ont des hypothèses éditables.
    """
    corridors = caracteriser_corridors(routes)
    if not registre:
        raise ValueError("Le calibrage international requiert des lots de référence.")
    somme_km_jours = somme_km_carres = 0.0
    delais = {cle: [] for cle in DELAIS}
    ports_reference = {}
    for lot in registre:
        port = lot["scenario"]["port_transit"]
        km = corridors["lubumbashi"][port]["distance_km"]
        if km is None:
            raise ValueError(f"Le port de calibrage {port} doit disposer d’une distance complète.")
        dates = [date.fromisoformat(jour) for jour in lot["jalons"][2:7]]
        durees = [(fin - debut).days for debut, fin in zip(dates, dates[1:])]
        if len(durees) != len(DELAIS) or any(j < 0 for j in durees[:3]):
            raise ValueError(f"Jalons physiques incohérents pour le lot {lot['id']}.")
        for cle, jours in zip(DELAIS, durees, strict=True):
            delais[cle].append(jours)
        somme_km_jours += km * durees[0]
        somme_km_carres += km * km
        ports_reference[port] = ports_reference.get(port, 0) + 1

    pente = somme_km_jours / somme_km_carres
    for destinations in corridors.values():
        for corridor in destinations.values():
            km = corridor["distance_km"]
            corridor["jours"] = None if km is None else km * pente
    return {
        "reference": statut,
        "n_calibrage": len(registre),
        "ports_reference": ports_reference,
        "jours_par_km": pente,
        "delais_reference": {cle: median(valeurs) for cle, valeurs in delais.items()},
        "corridors": corridors,
        "methode_a4": "Régression linéaire sans constante sur les jours A4 moins A3 et la distance terrestre de référence.",
        "portee": "Référence géographique Lubumbashi. Les extrapolations hors corridors de calibrage sont indicatives. Une distance incomplète demande un délai saisi.",
        "methode_a5_a7": "Cumul des délais saisis. Les médianes initiales proviennent des envois vers Abidjan.",
    }


def projeter_jalons(sortie_rdc, delais):
    """Jalons cumulés en jours depuis le lot. Un délai absent laisse ce jalon et la suite indéterminés."""
    if isinstance(sortie_rdc, bool) or not isinstance(sortie_rdc, (int, float)) or not isfinite(sortie_rdc) or sortie_rdc < 0:
        raise ValueError("Le jalon A3 doit être un nombre positif ou nul.")
    resultats = []
    precedent = sortie_rdc
    for cle in DELAIS:
        jours = delais.get(cle)
        if jours is not None and (isinstance(jours, bool) or not isinstance(jours, (int, float)) or
                                  not isfinite(jours) or (jours < 0 and cle != "paiement")):
            raise ValueError(f"Délai invalide pour {cle}.")
        if jours is None or precedent is None:
            precedent = None
        else:
            precedent += jours
            if not isfinite(precedent) or precedent < 0:
                raise ValueError("Le jalon doit rester dans le calendrier du lot.")
        resultats.append(precedent)
    return resultats
