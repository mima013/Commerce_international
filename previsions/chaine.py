"""Inférence des sept modèles exportés. Les paramètres appris sont des fichiers JSON."""
from __future__ import annotations

import argparse
import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np


RACINE = Path(__file__).resolve().parent
PRODUITS = ("cathode_cuivre", "hydroxyde_cobalt")
PORTS = ("Durban", "Dar es Salaam")
PAIEMENTS = ("Lettre de crédit à paiement différé", "Virement à échéance")
ENTREES = ("produit", "masse_nette_t", "prix_ref_usd_t", "prime_usd_t",
           "taux_payabilite", "port_transit", "mode_paiement", "date_lot")
# Colonnes de la matrice interne. Elles proviennent uniquement du scénario initial.
MASSE, COBALT, PRIX_NET, PAYABILITE, DAR, VIREMENT = range(6)

AXES = [
    dict(axe=1, table="A1_Lots", nom="Production et lot", cible="metal_contenu_t",
         libelle="Métal contenu", unite="t", traits=["masse_cathodes_t", "masse_hydroxyde_t"],
         definition="Métal contenu dans le lot, avant réception du résultat d’analyse."),
    dict(axe=2, table="A2_Contrats", nom="Contrat et prix", cible="valeur_facture_usd",
         libelle="Valeur facturée", unite="USD", traits=["valeur_indicative_cu_usd", "valeur_indicative_co_usd"],
         definition="Métal estimé par A1 × payabilité × (prix de référence + prime), puis calibration par produit."),
    dict(axe=3, table="A3_Formalites", nom="Formalités RDC", cible="sortie_depuis_lot_j",
         libelle="Sortie autorisée", unite="j", traits=["facture_predite_usd", "cobalt"],
         definition="Date de sortie autorisée, estimée à partir de la valeur A2 et du produit."),
    dict(axe=4, table="A4_Terrestre", nom="Transport terrestre", cible="port_depuis_lot_j",
         libelle="Arrivée au port de chargement", unite="j", traits=["via_dar_es_salaam"],
         definition="Date A3 augmentée du temps estimé jusqu’au port de chargement."),
    dict(axe=5, table="A5_Maritime", nom="Fret maritime", cible="abidjan_depuis_lot_j",
         libelle="Arrivée à Abidjan", unite="j", traits=["via_dar_es_salaam"],
         definition="Date A4 augmentée de l’attente au port et de la traversée estimées."),
    dict(axe=6, table="A6_Douane_CI", nom="Douane ivoirienne", cible="mainlevee_depuis_lot_j",
         libelle="Mainlevée", unite="j", traits=["cobalt"],
         definition="Date A5 augmentée du temps estimé entre l’arrivée du navire et la mainlevée."),
    dict(axe=7, table="A7_Finance", nom="Clôture financière", cible="paiement_depuis_lot_j",
         libelle="Paiement", unite="j", traits=["mainlevee_predite_j", "via_dar_es_salaam", "virement"],
         definition="Date estimée du règlement. L’écart avec la date A6 peut être négatif."),
]


def convertir(scenario: dict) -> tuple[list[float], date]:
    """Valide un scénario saisi au jour du lot, avant l'analyse de teneur."""
    absentes = [champ for champ in ENTREES if champ not in scenario]
    if absentes:
        raise ValueError("Champs manquants : " + ", ".join(absentes))
    for champ, permises in (("produit", PRODUITS), ("port_transit", PORTS), ("mode_paiement", PAIEMENTS)):
        if scenario[champ] not in permises:
            raise ValueError(f"{champ} inconnu. Valeurs admises : {', '.join(permises)}")
    nombres = []
    for champ in ("masse_nette_t", "prix_ref_usd_t", "prime_usd_t", "taux_payabilite"):
        valeur = scenario[champ]
        if isinstance(valeur, (str, bool)) or not isinstance(valeur, (int, float, np.number)) or not np.isfinite(valeur):
            raise ValueError(f"{champ} doit être un nombre fini.")
        nombres.append(float(valeur))
    masse, prix, prime, taux = nombres
    if masse <= 0 or prix <= 0 or not np.isfinite(prix + prime) or prix + prime <= 0 or not 0 < taux <= 1:
        raise ValueError("Vérifier la masse, le prix net positif et la payabilité comprise entre 0 exclu et 1.")
    jour = date.fromisoformat(str(scenario["date_lot"]))
    if jour.isoformat() != str(scenario["date_lot"]):
        raise ValueError("date_lot doit être au format AAAA-MM-JJ.")
    return [masse, float(scenario["produit"] == PRODUITS[1]), prix + prime, taux,
            float(scenario["port_transit"] == PORTS[1]), float(scenario["mode_paiement"] == PAIEMENTS[1])], jour


def caracteristiques(axe: int, x: np.ndarray, amont: np.ndarray | None) -> np.ndarray:
    if axe == 1:
        base = x[:, MASSE]
    elif axe == 2:
        base = amont * x[:, PAYABILITE] * x[:, PRIX_NET]
    elif axe == 3:
        return np.column_stack((amont, x[:, COBALT]))
    elif axe in (4, 5, 6):
        # L'entrée amont sert d'origine temporelle dans appliquer().
        return x[:, [COBALT if axe == 6 else DAR]]
    else:
        return np.column_stack((amont, x[:, [DAR, VIREMENT]]))
    return np.column_stack((base * (1 - x[:, COBALT]), base * x[:, COBALT]))


def appliquer(modele: dict, x: np.ndarray, amont: np.ndarray | None) -> np.ndarray:
    axe = modele["axe"]
    traits = caracteristiques(axe, x, amont)
    ajustement = traits @ np.asarray(modele["coefficients"]) + modele["interception"]
    if axe == 1:
        sortie = np.clip(ajustement, 0, x[:, MASSE])
    elif axe in (4, 5, 6):
        sortie = amont + np.maximum(0, ajustement)
    elif axe == 7:
        sortie = np.maximum(0, amont + ajustement)
    else:
        sortie = np.maximum(0, ajustement)
    if not np.isfinite(sortie).all():
        raise ValueError(f"Résultat non fini à l’axe {axe}. Vérifier les ordres de grandeur.")
    return sortie


def cascade(modeles: list | tuple, x: np.ndarray) -> list[np.ndarray]:
    sorties = []
    precedent = None
    for modele in modeles:
        precedent = appliquer(modele, x, precedent)
        sorties.append(precedent)
    return sorties


def charger_modeles(dossier: Path) -> list[dict]:
    with (dossier / "manifeste.json").open(encoding="utf-8") as f:
        manifeste = json.load(f)
    modeles = []
    for axe, nom in enumerate(manifeste["fichiers"], start=1):
        modele = json.loads((dossier / nom).read_text(encoding="utf-8"))
        if modele["axe"] != axe or modele["serie"] != manifeste["serie"]:
            raise ValueError("Les modèles doivent appartenir à la même série et suivre l’ordre A1 à A7.")
        modeles.append(modele)
    if len(modeles) != 7:
        raise ValueError("La série doit contenir sept modèles.")
    return modeles


def predire(modeles: list[dict], scenario: dict) -> list[dict]:
    ligne, depart = convertir(scenario)
    resultats = []
    precedent = None
    for modele, vecteur in zip(modeles, cascade(modeles, np.asarray([ligne])), strict=True):
        valeur = float(vecteur[0])
        etape = dict(axe=modele["axe"], cible=modele["cible"], entree_amont=precedent,
                     prevision=valeur, unite=modele["unite"])
        if modele["unite"] == "j":
            etape["date_estimee"] = (depart + timedelta(days=int(np.floor(valeur + 0.5)))).isoformat()
        resultats.append(etape)
        precedent = valeur  # Garder la précision complète pour l'axe suivant.
    return resultats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario", type=Path, help="Scénario JSON.")
    parser.add_argument("--modeles", type=Path, default=RACINE / "modeles")
    args = parser.parse_args()
    try:
        valeurs = json.loads(args.scenario.read_text(encoding="utf-8"))
        print(json.dumps(predire(charger_modeles(args.modeles), valeurs), ensure_ascii=False, indent=2))
    except (ValueError, KeyError, OSError, OverflowError) as exc:
        parser.exit(2, f"Erreur : {exc}\n")
