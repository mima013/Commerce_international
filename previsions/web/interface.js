const paquet = JSON.parse(document.getElementById("parametres-appris").textContent);
const formulaire = document.getElementById("scenario");
const parId = id => document.getElementById(id);
const formatDate = new Intl.DateTimeFormat("fr-FR", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
const nombre = (v, dec = 1) => new Intl.NumberFormat("fr-FR", {maximumFractionDigits: dec}).format(v);
const dateLisible = iso => formatDate.format(new Date(iso + "T00:00:00Z"));
const portee = paquet.validation.statut === "SIMULE" ? "expéditions simulées" : "expéditions · " + paquet.validation.statut;

function valeurLisible(v, unite) {
  if (unite === "USD") return nombre(v, 0) + " USD";
  if (unite === "t") return nombre(v, 3) + " t";
  return "J+" + nombre(v, 1);
}

function element(tag, texte, classe) {
  const node = document.createElement(tag);
  if (texte !== undefined) node.textContent = texte;
  if (classe) node.className = classe;
  return node;
}

function lireFormulaire() {
  const champs = formulaire.elements;
  return {
    produit: champs.produit.value, date_lot: champs.date_lot.value,
    masse_nette_t: champs.masse_nette_t.valueAsNumber, prix_ref_usd_t: champs.prix_ref_usd_t.valueAsNumber,
    prime_usd_t: champs.prime_usd_t.valueAsNumber, taux_payabilite: champs.payabilite_pct.valueAsNumber / 100,
    port_transit: champs.port_transit.value, mode_paiement: champs.mode_paiement.value
  };
}

function verifierPlages(s) {
  const plages = paquet.validation.plages_par_produit[s.produit];
  const titres = {masse_nette_t: "masse nette", prix_ref_usd_t: "prix de référence",
    prime_usd_t: "prime ou décote", taux_payabilite: "payabilité"};
  const ecarts = Object.entries(plages).filter(([k, [min, max]]) => s[k] < min || s[k] > max);
  return ecarts.length ? "Hors des valeurs d’entraînement pour ce produit (" +
    ecarts.map(([k]) => titres[k]).join(", ") + "). Les estimations extrapolent." : "";
}

function tracer(s, resultats) {
  const lignes = resultats.map((r, i) => {
    const m = paquet.modeles[i];
    const ligne = element("tr");
    ligne.dataset.axe = String(m.axe);
    const description = ligne.insertCell();
    const groupe = element("div", undefined, "group");
    const nom = element("div");
    const lienAxe = element("a", m.nom, "name");
    lienAxe.href = "index.html#axe-" + m.axe;
    nom.append(lienAxe, element("span", m.libelle, "sub"));
    groupe.append(element("span", "A" + m.axe, "num"), nom);
    description.append(groupe);
    const entree = ligne.insertCell();
    const v = i ? valeurLisible(r.entree_amont, resultats[i - 1].unite) : valeurLisible(s.masse_nette_t, "t");
    entree.append(element("span", v, "from"), element("span", i ? "depuis A" + i : "masse du lot", "minor"));
    const sortie = ligne.insertCell();
    sortie.append(element("span", r.date_estimee ? dateLisible(r.date_estimee) : valeurLisible(r.prevision, r.unite), "quantity"));
    if (r.date_estimee) sortie.append(element("span", valeurLisible(r.prevision, "j") + " depuis le lot", "minor"));
    return ligne;
  });
  parId("sorties").replaceChildren(...lignes);
  parId("table-resultats").hidden = false;
  parId("attente").hidden = true;
  parId("statut").textContent = s.port_transit + " → Abidjan · Lot du " + dateLisible(s.date_lot) + " · 7 prévisions calculées";
}

function effacer() {
  parId("sorties").replaceChildren();
  parId("table-resultats").hidden = true;
  parId("attente").hidden = false;
  parId("statut").textContent = "Paramètres en cours de saisie";
  parId("erreur").textContent = "";
}

function calculer() {
  try {
    const s = lireFormulaire();
    const resultats = predireCascade(paquet.modeles, s);
    tracer(s, resultats);
    parId("erreur").textContent = verifierPlages(s);
  } catch (erreur) {
    effacer();
    parId("erreur").textContent = erreur.message;
  }
}

function chargerExemple(nom) {
  const exemple = paquet.exemples[nom];
  for (const [champ, v] of Object.entries(exemple)) {
    if (champ === "taux_payabilite") formulaire.elements.payabilite_pct.value = v * 100;
    else formulaire.elements[champ].value = v;
  }
  calculer();
}

function afficherEvaluation() {
  const bilan = paquet.validation;
  parId("serie-visible").textContent = bilan.n_total + " " + portee;
  parId("origine-donnees").textContent = "· " + bilan.n_test + " lots de test";
  parId("protocole").textContent = "Au " + dateLisible(bilan.coupure) + ", " + bilan.n_apprentissage_test +
    " expéditions clôturées servent à l’apprentissage. Les " + bilan.n_intermediaires +
    " dossiers en cours à cette date sont écartés. Les erreurs ci-dessous portent sur les " +
    bilan.n_test + " lots suivants, prédits de bout en bout. Les modèles de cette page ont ensuite été réentraînés sur les " +
    bilan.n_total + " dossiers.";
  const lignes = bilan.mesures.map((s, i) => {
    const ligne = element("tr");
    ligne.insertCell().textContent = "A" + s.axe + " · " + paquet.modeles[i].libelle;
    for (const v of [s.mae, s.mae_reference]) {
      ligne.insertCell().textContent = nombre(v, s.unite === "USD" ? 0 : 2) + " " + s.unite;
    }
    return ligne;
  });
  parId("scores").replaceChildren(...lignes);
}

function ouvrirEvaluationCiblee() {
  if (location.hash === "#evaluation") parId("evaluation").open = true;
}
window.addEventListener("hashchange", ouvrirEvaluationCiblee);
ouvrirEvaluationCiblee();
for (const bouton of document.querySelectorAll("[data-exemple]")) {
  bouton.addEventListener("click", () => chargerExemple(bouton.dataset.exemple));
}
formulaire.addEventListener("input", effacer);
formulaire.addEventListener("change", effacer);
formulaire.addEventListener("invalid", effacer, true);
formulaire.addEventListener("submit", e => {
  e.preventDefault();
  calculer();
  if (!parId("table-resultats").hidden && matchMedia("(max-width: 725px)").matches) {
    parId("res-title").scrollIntoView({block: "start"});
  }
});
afficherEvaluation();
chargerExemple("cuivre");
