"""Données historiques affichées après l'inférence, jointes au grain d'une expédition."""
from __future__ import annotations

import numpy as np
import pandas as pd

from chaine import ENTREES
from donnees import CLE, JALONS


COUTS_PAR_TABLE = {
    "A3_Formalites": ["redevances_usd"],
    "A4_Terrestre": ["cout_terrestre_usd"],
    "A5_Maritime": ["fret_usd", "assurance_usd"],
    "A6_Douane_CI": ["droits_taxes_usd"],
}


def construire_registre(dossiers: pd.DataFrame, tables: dict[str, pd.DataFrame]) -> list[dict]:
    """Expose les scénarios et les jalons validés, sans exporter les dossiers bancaires bruts."""
    dates = ["date_lot", "date_contrat", *JALONS]
    registre = dossiers[[*ENTREES, "date_contrat", *JALONS]].copy()
    for champ in dates:
        registre[champ] = registre[champ].dt.strftime("%Y-%m-%d")

    couts = [champ for champs in COUTS_PAR_TABLE.values() for champ in champs]
    for nom, champs in COUTS_PAR_TABLE.items():
        table = tables[nom].set_index(CLE).reindex(columns=champs)
        for champ in champs:
            montants = pd.to_numeric(table[champ], errors="coerce")
            registre[champ] = montants.where(np.isfinite(montants))

    finance = tables["A7_Finance"].set_index(CLE).reindex(columns=["date_echeance"])
    registre["echeance"] = pd.to_datetime(finance["date_echeance"], errors="coerce").dt.strftime("%Y-%m-%d")
    # Un poste hors du jeu de données reste absent du calcul. Un zéro enregistré reste un zéro.
    registre = registre.astype(object).where(registre.notna(), None)
    return [
        {
            "id": identifiant,
            "scenario": {c: ligne[c] for c in ENTREES},
            "echeance": ligne["echeance"],
            "jalons": [ligne[c] for c in dates],
            "couts": {c: ligne[c] for c in couts},
        }
        for identifiant, ligne in registre.to_dict(orient="index").items()
    ]
