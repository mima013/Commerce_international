"""Lecture du registre et des sept tables, au grain d'une expédition."""
from __future__ import annotations

from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pandas as pd

from chaine import AXES, ENTREES, convertir


TABLES = ["Expeditions"] + [axe["table"] for axe in AXES]
CLE = "id_expedition"
COLONNES = {
    "Expeditions": ["date_base", "produit", "port_transit"],
    "A1_Lots": ["date_lot", "produit", "masse_nette_t", "metal_contenu_t"],
    "A2_Contrats": ["produit", "date_contrat", "fin_cotation", "prix_ref_usd_t", "prime_usd_t",
                    "taux_payabilite", "valeur_facture_usd"],
    "A3_Formalites": ["date_sortie_autorisee"],
    "A4_Terrestre": ["port_transit", "arrivee_port"],
    "A5_Maritime": ["port_chargement", "port_dechargement", "arrivee_reelle"],
    "A6_Douane_CI": ["date_mainlevee"],
    "A7_Finance": ["mode_paiement", "date_paiement"],
}
JALONS = ["date_sortie_autorisee", "arrivee_port", "arrivee_reelle", "date_mainlevee", "date_paiement"]


def lire_tables(source: Path) -> dict[str, pd.DataFrame]:
    if source.is_dir():
        return {t: pd.read_csv(source / f"{t}.csv", dtype={CLE: str}) for t in TABLES}
    if source.suffix.lower() == ".zip":
        with ZipFile(source) as archive:
            return {t: pd.read_csv(archive.open(f"{t}.csv"), dtype={CLE: str}) for t in TABLES}
    if source.suffix.lower() == ".xlsx":
        # Dans le classeur fourni, les trois premières lignes décrivent chaque feuille.
        return pd.read_excel(source, sheet_name=TABLES, header=3, dtype={CLE: str}, engine="openpyxl")
    raise ValueError("Indiquer un dossier de CSV, l’archive ZIP d’origine ou le classeur XLSX.")


def charger(source: Path) -> pd.DataFrame:
    return charger_tables(lire_tables(source))


def charger_tables(tables: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Valide et joint les tables d'une même lecture du dossier, de l'archive ou du classeur."""
    resultat = pd.DataFrame()
    for nom, table in tables.items():
        requises = [CLE, "statut_donnee", *COLONNES[nom]]
        manquantes = set(requises) - set(table.columns)
        if manquantes:
            raise ValueError(f"{nom} : colonnes absentes {sorted(manquantes)}")
        table = table[requises].copy()
        if table.empty or table.isna().any().any():
            raise ValueError(f"{nom} : table vide ou champs requis manquants.")
        if table[CLE].astype(str).str.strip().eq("").any() or table[CLE].duplicated().any():
            raise ValueError(f"{nom} : identifiant vide ou répété.")
        table = table.set_index(CLE, verify_integrity=True)
        if nom == "Expeditions":
            resultat = table
            continue
        if set(table.index) != set(resultat.index):
            raise ValueError(f"{nom} : les identifiants divergent de ceux du registre.")
        table = table.reindex(resultat.index)
        partagees = resultat.columns.intersection(table.columns)
        for champ in partagees:
            if not resultat[champ].eq(table[champ]).all():
                raise ValueError(f"{nom} : désaccord sur {champ} pour une même expédition.")
        resultat = resultat.join(table.drop(columns=partagees), validate="one_to_one")

    if resultat["statut_donnee"].nunique() != 1:
        raise ValueError("Séparer les séries de provenances différentes avant l’entraînement.")
    if not resultat["port_transit"].eq(resultat["port_chargement"]).all() or not resultat["port_dechargement"].eq("Abidjan").all():
        raise ValueError("Les ports doivent correspondre au scénario de départ retenu et à la destination Abidjan.")
    for champ in ["date_base", "date_lot", "date_contrat", "fin_cotation", *JALONS]:
        resultat[champ] = pd.to_datetime(resultat[champ], errors="raise").dt.normalize()
    if not resultat["date_lot"].eq(resultat["date_base"]).all():
        raise ValueError("Le jour de départ du registre diffère du jour du lot.")
    if resultat[["date_contrat", "fin_cotation"]].max(axis=1).gt(resultat["date_lot"]).any():
        raise ValueError("Le contrat et son prix de référence doivent être connus au jour du lot.")

    for date_cible, axe in zip(JALONS, AXES[2:], strict=True):
        resultat[axe["cible"]] = (resultat[date_cible] - resultat["date_lot"]).dt.days
    cibles = [a["cible"] for a in AXES]
    for champ in ["masse_nette_t", "prix_ref_usd_t", "prime_usd_t", "taux_payabilite", *cibles]:
        resultat[champ] = pd.to_numeric(resultat[champ], errors="raise")
    y = resultat[cibles].to_numpy(dtype=float)
    if not np.isfinite(y).all() or (y < 0).any() or (np.diff(y[:, 2:6], axis=1) < 0).any():
        raise ValueError("Les cibles doivent être finies et les quatre jalons physiques successifs.")
    if resultat["metal_contenu_t"].gt(resultat["masse_nette_t"]).any():
        raise ValueError("Le métal contenu ne peut dépasser la masse nette.")
    resultat["disponible_le"] = resultat[JALONS + ["date_lot"]].max(axis=1)
    return resultat.sort_values(["date_lot", CLE])


def matrices(dossiers: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    scenarios = dossiers[list(ENTREES)].copy()
    scenarios["date_lot"] = scenarios["date_lot"].dt.strftime("%Y-%m-%d")
    x = np.asarray([convertir(s)[0] for s in scenarios.to_dict(orient="records")])
    y = dossiers[[a["cible"] for a in AXES]].to_numpy(dtype=float)
    return x, y
