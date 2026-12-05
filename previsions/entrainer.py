"""Entraîner la cascade, l'évaluer à une date de coupure, puis exporter la page et les poids."""
from __future__ import annotations

import argparse
import hashlib
import json
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

from chaine import AXES, COBALT, RACINE, caracteristiques, cascade
from donnees import charger_tables, lire_tables, matrices
from geometrie import chemin_svg, inserer_routes
from international import construire_parametres
from tableau_de_bord import construire_registre


N_PLIS = 7
ALPHA = 8.0


def ajuster(axe, x, y, amont):
    z = caracteristiques(axe, x, amont)
    if axe <= 2:
        # Deux pentes indépendantes, une par produit. Une masse nulle donne un montant nul.
        reg = LinearRegression(fit_intercept=False).fit(z, y)
        coeffs, origine = reg.coef_, 0.0
        famille = "Régression linéaire par produit, sans constante"
    else:
        # Les axes 4 à 7 apprennent l'écart au jalon prédit, avec une entrée amont hors pli.
        cible = y - amont if axe >= 4 else y
        echelle = StandardScaler().fit(z)
        reg = Ridge(alpha=ALPHA, solver="svd").fit(echelle.transform(z), cible)
        coeffs = reg.coef_ / echelle.scale_
        origine = float(reg.intercept_ - echelle.mean_ @ coeffs)
        famille = "Régression ridge sur entrées standardisées"
    return {**AXES[axe - 1], "famille": famille, "coefficients": coeffs.tolist(),
            "interception": origine, "n_entrainement": len(y)}


def entrainer_cascade(x, y):
    """Cross-fitting imbriqué. Un pli absent à un niveau reste absent de tous ses ancêtres."""
    classes = x[:, COBALT].astype(int)
    if np.bincount(classes, minlength=2).min() < N_PLIS:
        raise ValueError(f"Il faut au moins {N_PLIS} dossiers de chaque produit dans le jeu d’apprentissage.")
    numero_pli = np.empty(len(y), dtype=int)
    decoupage = StratifiedKFold(N_PLIS, shuffle=True, random_state=2026)
    for numero, (_, indices) in enumerate(decoupage.split(x, classes)):
        numero_pli[indices] = numero

    @lru_cache(maxsize=None)
    def ajuster_prefixe(plis, profondeur):
        if profondeur == 0:
            return ()
        presents = np.isin(numero_pli, plis)
        prefixe = ajuster_prefixe(plis, profondeur - 1)
        amont = None
        if profondeur > 1:
            predictions = np.full(len(x), np.nan)
            for tenu_a_part in plis:
                autres = tuple(p for p in plis if p != tenu_a_part)
                enseignants = ajuster_prefixe(autres, profondeur - 1)
                masque = numero_pli == tenu_a_part
                predictions[masque] = cascade(enseignants, x[masque])[-1]
            amont = predictions[presents]
        dernier = ajuster(profondeur, x[presents], y[presents, profondeur - 1], amont)
        return (*prefixe, dernier)

    try:
        return list(ajuster_prefixe(tuple(range(N_PLIS)), len(AXES)))
    finally:
        ajuster_prefixe.cache_clear()


def evaluer(dossiers, x, y, taille_test):
    if not 1 <= taille_test < len(dossiers):
        raise ValueError("La taille de test doit laisser des dossiers pour l’apprentissage.")
    coupure = dossiers["date_lot"].iloc[-taille_test]
    test = dossiers["date_lot"].ge(coupure).to_numpy()
    # Les envois antérieurs encore ouverts à la coupure sont écartés des deux ensembles.
    historique = dossiers["disponible_le"].lt(coupure).to_numpy()
    appris = entrainer_cascade(x[historique], y[historique])
    sorties = cascade(appris, x[test])
    lignes, details = [], []
    for i, (axe, estime) in enumerate(zip(AXES, sorties, strict=True)):
        cles = ["produit"] if i <= 2 else ["port_transit"]
        if i == 6:
            cles.append("mode_paiement")
        # Référence simple calculée uniquement sur les dossiers historiques.
        train = dossiers.loc[historique]
        medianes = train.groupby(cles)[axe["cible"]].median().to_dict()
        globale = float(np.median(y[historique, i]))
        reference = []
        for valeurs in dossiers.loc[test, cles].itertuples(index=False, name=None):
            cle = valeurs[0] if len(valeurs) == 1 else valeurs
            reference.append(float(medianes.get(cle, globale)))
        observe = y[test, i]
        lignes.append(dict(axe=i + 1, cible=axe["cible"], unite=axe["unite"],
                           mae=float(np.mean(np.abs(estime - observe))),
                           mae_reference=float(np.mean(np.abs(np.asarray(reference) - observe))),
                           groupes_reference=cles))
        for identifiant, reel, prev, ref in zip(dossiers.index[test], observe, estime, reference, strict=True):
            details.append(dict(id_expedition=identifiant, axe=i + 1, cible=axe["cible"],
                                unite=axe["unite"], observe=float(reel), predit=float(prev), reference=ref))
    statut = str(dossiers["statut_donnee"].iloc[0])
    champs = ["masse_nette_t", "prix_ref_usd_t", "prime_usd_t", "taux_payabilite"]
    plages = {produit: {c: [float(g[c].min()), float(g[c].max())] for c in champs}
              for produit, g in dossiers.groupby("produit")}
    resume = dict(statut=statut, n_total=len(dossiers), n_apprentissage_test=int(historique.sum()),
                  n_intermediaires=int((~(historique | test)).sum()), n_test=int(test.sum()),
                  coupure=coupure.date().isoformat(), debut=dossiers.date_lot.min().date().isoformat(),
                  fin=dossiers.date_lot.max().date().isoformat(), n_plis=N_PLIS, ridge_alpha=ALPHA,
                  mesures=lignes, plages_par_produit=plages)
    return resume, pd.DataFrame(details)


def texte_json(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, indent=2) + "\n"


def ecrire(chemin, texte):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n", dir=chemin.parent,
                                     delete=False, suffix=".tmp") as tmp:
        tmp.write(texte)
    Path(tmp.name).replace(chemin)


def charger_routes(web):
    """Charge les tronçons embarqués et résout leurs références aux sections communes."""
    routes = json.loads((web / "routes-detail.json").read_text(encoding="utf-8"))
    documentaires = json.loads((web / "routes-documentaires.json").read_text(encoding="utf-8"))
    regionaux = json.loads((web / "corridors-regionaux.json").read_text(encoding="utf-8"))
    sections = {t["id"]: t for trajet in routes["corridors"].values() for t in trajet}
    sources = {s["url"]: s for s in routes["sources"]}
    for complement in (documentaires, regionaux):
        for groupe in ("corridors", "prolongements"):
            for port, troncons in complement.get(groupe, {}).items():
                resolves = [sections[t] if isinstance(t, str) else t for t in troncons]
                routes.setdefault(groupe, {})[port] = resolves
                sections.update({t["id"]: t for t in resolves})
        for identifiant, point in complement["points"].items():
            if identifiant in routes["points"] and point != routes["points"][identifiant]:
                raise ValueError(f"Repère géographique en conflit : {identifiant}")
            routes["points"][identifiant] = point
        sources.update({s["url"]: s for s in complement["sources"]})
    routes["sources"] = list(sources.values())
    routes["ports_regionaux"] = list(regionaux["corridors"])
    return routes, documentaires


def exporter(sortie, modeles, rapport, details, registre):
    exemples = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((RACINE / "exemples").glob("*.json"))}
    version = hashlib.sha256(texte_json([modeles, rapport]).encode()).hexdigest()[:16]
    for modele in modeles:
        modele["serie"] = version
    integration = {"modeles": modeles, "validation": rapport, "exemples": exemples,
                   "registre": registre, "tests": details.to_dict(orient="records")}
    web = RACINE / "web"
    page = (web / "carte.template.html").read_text(encoding="utf-8")
    identite = (RACINE.parent / "visuels" / "identite.css").read_text(encoding="utf-8")
    # Les ressources de cette feuille deviennent relatives à carte.html une fois intégrées.
    page = page.replace("/*IDENTITE*/", identite.replace('url("./', 'url("visuels/'))
    page = page.replace("/*STYLES*/", (web / "parcours.css").read_text(encoding="utf-8"))
    outils = ["scenarios", "registre", "analyses", "atlas-local", "rues", "exportations", "voyage-monde", "detail-monde"]
    for outil in outils:
        fragment = (web / f"{outil}.html").read_text(encoding="utf-8")
        page = page.replace(f"<!--{outil.upper()}-->", fragment)
    styles_outils = "\n".join((web / f"{outil}.css").read_text(encoding="utf-8") for outil in outils)
    scripts = ["scenarios", "registre", "analyses", "choix-carte", "pays-carte", "rues", "yangshan", "atlas-local",
               "exportations", "previsions-monde", "prolongements", "voyage-monde", "detail-monde", "destination-lot", "navigation"]
    scripts_outils = "\n".join((web / f"{outil}.js").read_text(encoding="utf-8") for outil in scripts)
    page = page.replace("/*STYLES_OUTILS*/", styles_outils).replace("/*OUTILS*/", scripts_outils)
    carte = (web / "corridor.svg").read_text(encoding="utf-8")
    routes, documentaires = charger_routes(web)
    carte = inserer_routes(carte, routes)
    integration["international"] = construire_parametres(registre, routes, rapport["statut"])
    for fichier in ["geographie", "corridors-documentaires"]:
        marqueur = "<!--" + fichier.upper().replace("-", "_") + "-->"
        if marqueur not in carte:
            raise ValueError(f"Couche manquante dans corridor.svg : {marqueur}")
        carte = carte.replace(marqueur, (web / f"{fichier}.svg").read_text(encoding="utf-8"))
    for nom, troncons in documentaires["corridors"].items():
        # La partie commune avec Durban figure déjà sur la carte d’ensemble.
        branche = [s for s in troncons if isinstance(s, dict)]
        coordonnees = [p for s in branche for p in s["geometrie"]]
        carte = carte.replace(f"__DOC_{nom.upper()}__", chemin_svg(coordonnees))
    for nom, troncons in routes["prolongements"].items():
        coordonnees = troncons[0]["geometrie"].copy()
        for troncon in troncons[1:]:
            if coordonnees[-1] != troncon["geometrie"][0]:
                raise ValueError(f"Rupture du prolongement de {nom} au tronçon {troncon['id']}")
            coordonnees.extend(troncon["geometrie"][1:])
        if coordonnees[0] != routes["corridors"][nom][-1]["geometrie"][-1]:
            raise ValueError(f"Le prolongement ne part pas du terminus de {nom}.")
        carte = carte.replace(f"__PROLONGEMENT_{nom.upper()}__", chemin_svg(coordonnees))
    page = page.replace("<!--CARTE-->", carte)
    fond = json.loads((web / "geographie-detail.json").read_text(encoding="utf-8"))
    exportations = json.loads((web / "donnees-exportations.json").read_text(encoding="utf-8"))
    monde = json.loads((web / "monde-exportations.json").read_text(encoding="utf-8"))
    for marqueur, donnees in [("ROUTES_DETAIL", routes), ("FOND_DETAIL", fond), ("DONNEES", integration),
                              ("DONNEES_EXPORTATIONS", exportations), ("MONDE_EXPORTATIONS", monde),
                              ("ESCALES_MONDE", json.loads((web / "escales-monde.json").read_text(encoding="utf-8"))),
                              ("YANGSHAN_GEOGRAPHIE", json.loads((web / "yangshan.json").read_text(encoding="utf-8"))),
                              ("FOND_ARRIVEES", json.loads((web / "geographie-arrivees.json").read_text(encoding="utf-8"))),
                              ("LIAISONS_MARITIMES", json.loads((web / "liaisons-maritimes.json").read_text(encoding="utf-8")))]:
        contenu = json.dumps(donnees, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        page = page.replace(f"<!--{marqueur}-->", contenu)
    page = page.replace("/*MOTEUR*/", (web / "moteur.js").read_text(encoding="utf-8"))
    interface = "\n".join((web / nom).read_text(encoding="utf-8") for nom in ["itineraires.js", "carte.js", "interface.js"])
    page = page.replace("/*INTERFACE*/", interface)
    dossier_modeles = sortie / "previsions"
    noms = [f"{m['table']}.json" for m in modeles]
    for nom, modele in zip(noms, modeles, strict=True):
        ecrire(dossier_modeles / "modeles" / nom, texte_json(modele))
    ecrire(dossier_modeles / "modeles" / "manifeste.json", texte_json(dict(serie=version, fichiers=noms)))
    ecrire(dossier_modeles / "modeles" / "international.json", texte_json(integration["international"]))
    ecrire(dossier_modeles / "validation.json", texte_json(rapport))
    ecrire(dossier_modeles / "predictions_test.csv", details.to_csv(index=False, lineterminator="\n"))
    ecrire(sortie / "carte.html", page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--donnees", type=Path, default=RACINE / "donnees")
    parser.add_argument("--sortie", type=Path, default=RACINE.parent, help="Racine du site de destination.")
    parser.add_argument("--test", type=int, default=10, help="Nombre minimal des lots les plus récents réservés au test.")
    args = parser.parse_args()
    tables = lire_tables(args.donnees)
    dossiers = charger_tables(tables)
    x, y = matrices(dossiers)
    rapport, details = evaluer(dossiers, x, y, args.test)
    modeles = entrainer_cascade(x, y)
    exporter(args.sortie, modeles, rapport, details, construire_registre(dossiers, tables))
    print(f"{len(modeles)} modèles réajustés sur {len(y)} dossiers. Page disponible dans {args.sortie / 'carte.html'}.")
    for axe, mesure in zip(AXES, rapport["mesures"], strict=True):
        print(f"A{axe['axe']} {axe['libelle']} : MAE {mesure['mae']:.3f} {axe['unite']} ; "
              f"référence {mesure['mae_reference']:.3f} {axe['unite']}")


if __name__ == "__main__":
    main()
