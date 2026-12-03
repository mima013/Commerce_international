// Même contrat d'inférence que chaine.py. Les poids sont chargés depuis les JSON entraînés.
"use strict";

function preparerScenario(s) {
  const produits = ["cathode_cuivre", "hydroxyde_cobalt"];
  const ports = ["Durban", "Dar es Salaam"];
  const paiements = ["Lettre de crédit à paiement différé", "Virement à échéance"];
  if (!produits.includes(s.produit) || !ports.includes(s.port_transit) || !paiements.includes(s.mode_paiement)) {
    throw new Error("Vérifie le produit, le port et le mode de paiement.");
  }
  const nombres = [s.masse_nette_t, s.prix_ref_usd_t, s.prime_usd_t, s.taux_payabilite];
  const prixNet = s.prix_ref_usd_t + s.prime_usd_t;
  if (!nombres.every(Number.isFinite) || s.masse_nette_t <= 0 || s.prix_ref_usd_t <= 0 ||
      !Number.isFinite(prixNet) || prixNet <= 0 || s.taux_payabilite <= 0 || s.taux_payabilite > 1) {
    throw new Error("Vérifie la masse, le prix net et la payabilité.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date_lot) || s.date_lot.startsWith("0000")) {
    throw new Error("Saisis une date valide au format AAAA-MM-JJ.");
  }
  const origine = new Date(s.date_lot + "T00:00:00Z");
  if (!Number.isFinite(origine.getTime()) || origine.toISOString().slice(0, 10) !== s.date_lot) {
    throw new Error("La date du lot est invalide.");
  }
  return {masse: s.masse_nette_t, cobalt: Number(s.produit === produits[1]), prixNet,
    taux: s.taux_payabilite, dar: Number(s.port_transit === ports[1]),
    virement: Number(s.mode_paiement === paiements[1]), origine};
}

function traitsPour(axe, x, precedent) {
  if (axe <= 2) {
    const base = axe === 1 ? x.masse : precedent * x.taux * x.prixNet;
    return [base * (1 - x.cobalt), base * x.cobalt];
  }
  if (axe === 3) return [precedent, x.cobalt];
  if (axe === 4 || axe === 5) return [x.dar];
  if (axe === 6) return [x.cobalt];
  return [precedent, x.dar, x.virement];
}

// Chaque appel à next() évalue un seul axe avec la sortie brute du précédent.
function* predireParEtapes(modeles, scenario) {
  if (modeles.length !== 7) throw new Error("La série doit contenir sept modèles.");
  const x = preparerScenario(scenario);
  let precedent = null;
  for (const [i, modele] of modeles.entries()) {
    const axe = i + 1;
    const traits = traitsPour(axe, x, precedent);
    if (modele.axe !== axe || traits.length !== modele.coefficients.length) {
      throw new Error("Les paramètres du modèle A" + axe + " sont incohérents.");
    }
    const ajustement = traits.reduce((somme, v, j) => somme + v * modele.coefficients[j], modele.interception);
    let valeur;
    if (axe === 1) valeur = Math.min(x.masse, Math.max(0, ajustement));
    else if (axe >= 4 && axe <= 6) valeur = precedent + Math.max(0, ajustement);
    else if (axe === 7) valeur = Math.max(0, precedent + ajustement);
    else valeur = Math.max(0, ajustement);
    if (!Number.isFinite(valeur)) throw new Error("Résultat hors limites à l’axe " + axe + ".");
    const etape = {axe, cible: modele.cible, entree_amont: precedent, prevision: valeur, unite: modele.unite};
    if (modele.unite === "j") {
      const date = new Date(x.origine);
      date.setUTCDate(date.getUTCDate() + Math.round(valeur));
      if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) throw new Error("Date estimée hors limites.");
      etape.date_estimee = date.toISOString().slice(0, 10);
    }
    precedent = valeur;
    yield etape;
  }
}

function predireCascade(modeles, scenario) {
  return Array.from(predireParEtapes(modeles, scenario));
}
