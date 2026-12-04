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

function dateDuJalon(origine, jours) {
  const date = new Date(origine);
  date.setUTCDate(date.getUTCDate() + Math.round(jours));
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) throw new Error("Date estimée hors limites.");
  return date.toISOString().slice(0, 10);
}

function predireUnAxe(modele, axe, x, precedent) {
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
  if (modele.unite === "j") etape.date_estimee = dateDuJalon(x.origine, valeur);
  return etape;
}

function verifierIncident(intervention) {
  if (!intervention || !Number.isInteger(intervention.axe) || intervention.axe < 3 || intervention.axe > 6) {
    throw new Error("Choisis un jalon physique entre A3 et A6.");
  }
  if (intervention.type === "retard") {
    if (!Number.isSafeInteger(intervention.jours) || intervention.jours < 0) {
      throw new Error("Saisis un retard en jours entiers, supérieur ou égal à zéro.");
    }
  } else if (intervention.type === "constat") {
    const iso = intervention.date;
    const date = new Date(iso + "T00:00:00Z");
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000") ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
      throw new Error("Saisis une date constatée valide.");
    }
  } else {
    throw new Error("Choisis un retard ou une date constatée.");
  }
}

function ecartJoursCalendaires(debut, fin) {
  return (Date.parse(fin + "T00:00:00Z") - Date.parse(debut + "T00:00:00Z")) / 86400000;
}

function corrigerJalon(initial, origine, intervention) {
  const ecart = intervention.type === "retard" ? intervention.jours :
    ecartJoursCalendaires(initial.date_estimee, intervention.date);
  const precedent = initial.axe === 3 ? 0 : initial.entree_amont;
  const cible = initial.prevision + ecart;
  if (Math.round(cible) < Math.round(precedent)) {
    throw new Error("La date constatée doit être le " + dateDuJalon(origine, precedent) +
      " ou plus tard pour respecter l’ordre des jalons.");
  }
  // L’observation donne le jour civil. Sur un même jour, respecter aussi l’ordre des valeurs non arrondies.
  const valeur = Math.max(precedent, cible);
  return {...initial, prevision: valeur, date_estimee: dateDuJalon(origine, valeur),
    statut_jalon: intervention.type === "retard" ? "simule" : "constate",
    prevision_initiale: initial.prevision, date_initiale: initial.date_estimee};
}

// Chaque appel à next() évalue un seul axe avec la sortie brute du précédent.
function* predireParEtapes(modeles, scenario, intervention = null) {
  if (modeles.length !== 7) throw new Error("La série doit contenir sept modèles.");
  const x = preparerScenario(scenario);
  if (intervention !== null) verifierIncident(intervention);
  let precedent = null;
  for (const [i, modele] of modeles.entries()) {
    const axe = i + 1;
    let etape = predireUnAxe(modele, axe, x, precedent);
    if (intervention && intervention.axe === axe) etape = corrigerJalon(etape, x.origine, intervention);
    precedent = etape.prevision;
    yield etape;
  }
}

function predireCascade(modeles, scenario) {
  return Array.from(predireParEtapes(modeles, scenario));
}

function comparerCorridors(modeles, scenario) {
  return {
    durban: predireCascade(modeles, {...scenario, port_transit: "Durban"}),
    dar: predireCascade(modeles, {...scenario, port_transit: "Dar es Salaam"})
  };
}

// Conserve la prévision initiale et ne sollicite que les modèles situés après le jalon saisi.
function reviserJalons(modeles, scenario, initial, intervention) {
  verifierIncident(intervention);
  if (initial.length !== 7 || modeles.length !== 7) throw new Error("La chaîne initiale doit compter sept jalons.");
  const x = preparerScenario(scenario);
  const apres = initial.slice(0, intervention.axe - 1);
  let etape = corrigerJalon(initial[intervention.axe - 1], x.origine, intervention);
  apres.push(etape);
  for (let i = intervention.axe; i < modeles.length; i++) {
    etape = predireUnAxe(modeles[i], i + 1, x, etape.prevision);
    apres.push(etape);
  }
  return apres;
}
