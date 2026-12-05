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

const courts = ["Production", "Contrat", "Douane RDC", "Transport", "Fret maritime", "Douane CI", "Paiement"];
const rail = courts.map((nom, i) => {
  const li = element("li");
  li.append(element("span", "A" + (i + 1)), document.createTextNode(nom));
  parId("etapes").append(li);
  return li;
});
const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
let trajet = [];
let scenario = null;
let chaine = null;
let resultats = [];
let etat = "pret";
let automatique = false;
let temps = 0;
let image = null;
let dernierInstant = null;
let contexteLot = {};

function contexteLotCarte() {
  return {...contexteLot};
}

function arreterHorloge() {
  if (image !== null) cancelAnimationFrame(image);
  image = null;
  dernierInstant = null;
}

function commandes() {
  const jouer = {pret: "Lancer le parcours", lecture: "Pause", pause: "Reprendre", termine: "Rejouer le parcours"};
  const statut = {pret: "Prêt", lecture: "En cours", pause: "En pause", termine: "Terminé"};
  parId("texte-lecture").textContent = jouer[etat];
  parId("icone-lecture").textContent = etat === "lecture" ? "Ⅱ" : "▶︎";
  parId("etat-lecture").textContent = statut[etat];
  parId("depart").disabled = etat === "pret";
  parId("suivante").disabled = etat === "lecture" || etat === "termine";
  const enCours = etat === "pause" && temps < trajet[resultats.length - 1].duree;
  parId("suivante").textContent = enCours ? "Finir l’étape" : "Étape suivante";
}

function mettreAJourRail() {
  const dernier = resultats.length - 1;
  rail.forEach((li, i) => {
    const courant = i === dernier && etat !== "termine";
    const fait = i < dernier || etat === "termine";
    li.classList.toggle("actif", courant);
    li.classList.toggle("fait", fait);
    if (courant) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
    li.firstChild.textContent = "A" + (i + 1) + (fait ? " ✓" : "");
  });
}

function reinitialiser() {
  arreterHorloge();
  scenario = null;
  chaine = null;
  resultats = [];
  temps = 0;
  automatique = false;
  etat = "pret";
  const s = lireFormulaire();
  trajet = tracerCorridor(s.port_transit);
  choisirEtapeCarte(trajet[0]);
  avancerSurCarte(trajet[0], 0);
  const masse = Number.isFinite(s.masse_nette_t) ? valeurLisible(s.masse_nette_t, "t") : "–";
  const depart = departSelectionne();
  const villeDepart = donneesRoutesCarte.points[depart].nom;
  parId("depart-titre").textContent = villeDepart;
  parId("atlas-ville-depart").textContent = villeDepart;
  parId("atlas-note-depart").hidden = depart === "lubumbashi";
  parId("port-titre").textContent = s.port_transit;
  parId("lot-resume").textContent = [formulaire.elements.produit.selectedOptions[0].textContent, masse,
    /^\d{4}-\d{2}-\d{2}$/.test(s.date_lot) ? dateLisible(s.date_lot) : ""].filter(Boolean).join(" · ");
  const intervention = contexteLot.intervention;
  const note = [contexteLot.nom || contexteLot.id, contexteLot.echeance && "Échéance du " + dateLisible(contexteLot.echeance)];
  if (intervention) {
    const precision = intervention.type === "retard" ? "+" + intervention.jours + " j simulés" :
      "date constatée le " + dateLisible(intervention.date);
    note.push("Parcours révisé à A" + intervention.axe + " · " + precision);
  }
  const contexte = parId("contexte-expedition");
  contexte.textContent = note.filter(Boolean).join(" · ");
  contexte.hidden = !contexte.textContent;
  parId("restaurer-initial").hidden = !intervention;
  parId("lot-outil").textContent = [contexteLot.nom || contexteLot.id, masse, s.port_transit].filter(Boolean).join(" · ");
  for (const b of document.querySelectorAll("[data-exemple]")) {
    const identique = Object.entries(paquet.exemples[b.dataset.exemple]).every(([k, v]) => s[k] === v);
    b.setAttribute("aria-pressed", String(identique));
  }
  parId("numero-etape").textContent = "Avant le départ";
  parId("titre-etape").textContent = "Lot prêt à " + villeDepart;
  parId("lieu-etape").textContent = villeDepart + " · RDC";
  parId("libelle-sortie").textContent = "Masse du lot";
  parId("valeur-sortie").textContent = masse;
  parId("precision-sortie").textContent = "";
  parId("valeur-entree").textContent = "";
  parId("libelle-entree").textContent = "";
  parId("bloc-entree").hidden = true;
  parId("description-etape").textContent = "Lance le parcours pour suivre les sept modèles en continu. « Étape suivante » permet de les déclencher un par un.";
  parId("transmission").textContent = "Premier modèle · A1 Production et lot";
  parId("lien-axe").hidden = true;
  parId("erreur").textContent = "";
  parId("parametres-erreur").textContent = "";
  parId("annonce").textContent = "";
  parId("sorties").replaceChildren();
  parId("compteur").textContent = "0 / 7";
  parId("table-resultats").hidden = true;
  parId("attente").hidden = false;
  mettreAJourRail();
  commandes();
  document.dispatchEvent(new CustomEvent("lot-modifie", {detail: {scenario: s, contexte: contexteLotCarte()}}));
}

function remplirParametres(s) {
  for (const champ of Object.keys(paquet.exemples.cuivre)) {
    const v = s[champ];
    if (champ === "taux_payabilite") formulaire.elements.payabilite_pct.value = v * 100;
    else formulaire.elements[champ].value = v;
  }
}

function chargerExemple(nom) {
  if (!window.destinationMondeActive?.()) window.revenirAuTrajetPrevu?.();
  contexteLot = {};
  remplirParametres(paquet.exemples[nom]);
  reinitialiser();
}

function chargerLotCarte(s, choix = {}) {
  window.retablirDestinationModelee?.();
  window.revenirAuTrajetPrevu?.();
  const nouveau = {...s, port_transit: choix.port ?? s.port_transit};
  preparerScenario(nouveau);
  const actuel = lireFormulaire();
  const identique = Object.keys(actuel).every(champ => actuel[champ] === nouveau[champ]);
  const precedent = identique && !choix.id ? contexteLot : {};
  contexteLot = {id: choix.id ?? precedent.id, nom: choix.nom ?? precedent.nom, echeance: choix.echeance ?? precedent.echeance,
    intervention: choix.intervention ?? null};
  remplirParametres(nouveau);
  reinitialiser();
  window.ouvrirOutilCarte("trajet");
  if (jouer(true)) parId("lecture").focus({preventScroll: true});
}

function afficherEtape(r, modele, surCarte) {
  const axe = r.axe;
  const source = axe === 1 ? "Masse du lot" : "Entrée reçue de A" + (axe - 1);
  const entree = axe === 1 ? valeurLisible(scenario.masse_nette_t, "t") :
    valeurLisible(r.entree_amont, resultats[axe - 2].unite);
  const sortie = r.date_estimee ? dateLisible(r.date_estimee) : valeurLisible(r.prevision, r.unite);
  const precision = r.date_estimee ? valeurLisible(r.prevision, "j") + " depuis la date du lot" : "";
  parId("numero-etape").textContent = "Modèle A" + axe + " sur 7";
  parId("titre-etape").textContent = modele.nom;
  parId("lieu-etape").textContent = surCarte.lieu;
  const intervention = contexteLot.intervention;
  let nature = "prévision";
  if (r.statut_jalon) nature = r.statut_jalon === "constate" ? "date constatée" : "retard simulé";
  else if (intervention && axe > intervention.axe) nature = "prévision révisée";
  parId("libelle-sortie").textContent = modele.libelle + " · " + nature;
  parId("valeur-sortie").textContent = sortie;
  parId("precision-sortie").textContent = precision;
  parId("bloc-entree").hidden = false;
  parId("libelle-entree").textContent = source;
  parId("valeur-entree").textContent = entree;
  parId("description-etape").textContent = r.statut_jalon ? "Le jalon était initialement prévu le " +
    dateLisible(r.date_initiale) + ". Le jalon révisé alimente le modèle suivant." : axe === 7 ?
    "Le règlement peut intervenir avant la mainlevée. L’enveloppe représente l’instruction de paiement." : modele.definition;
  parId("transmission").textContent = axe < 7 ? "Prochaine entrée → A" + (axe + 1) + " · " + paquet.modeles[axe].nom :
    "Fin de la chaîne · Paiement estimé";
  parId("lien-axe").hidden = false;
  parId("lien-axe").href = "index.html#axe-" + axe;
  parId("annonce").textContent = "Modèle A" + axe + ", " + modele.nom + ". " + source + ", " + entree + ". " + modele.libelle + ", " + sortie + ".";

  const ligne = parId("sorties").insertRow();
  ligne.dataset.axe = String(axe);
  const lien = element("a", "A" + axe + " · " + modele.nom);
  lien.href = "index.html#axe-" + axe;
  ligne.insertCell().append(lien, element("small", modele.libelle));
  ligne.insertCell().append(element("strong", entree), element("small", source));
  const cellule = ligne.insertCell();
  cellule.append(element("strong", sortie));
  if (precision) cellule.append(element("small", precision));
  if (nature !== "prévision") cellule.append(element("small", nature));
  parId("compteur").textContent = axe + " / 7";
  parId("table-resultats").hidden = false;
  parId("attente").hidden = true;
}

function lancerModeleSuivant() {
  const r = chaine.next().value;
  const etape = trajet[r.axe - 1];
  resultats.push(r);
  temps = 0;
  choisirEtapeCarte(etape);
  avancerSurCarte(etape, mouvementReduit.matches ? 1 : 0);
  afficherEtape(r, paquet.modeles[r.axe - 1], etape);
  mettreAJourRail();
  rail[r.axe - 1].style.setProperty("--avance", mouvementReduit.matches ? "1" : "0");
}

function mettreEnPause() {
  arreterHorloge();
  etat = "pause";
  automatique = false;
  commandes();
}

function terminerEtape() {
  if (resultats.length === paquet.modeles.length) {
    arreterHorloge();
    etat = "termine";
    mettreAJourRail();
    commandes();
    parId("annonce").textContent = "Parcours terminé. Paiement estimé le " + dateLisible(resultats.at(-1).date_estimee) + ".";
  } else if (automatique) {
    lancerModeleSuivant();
    image = requestAnimationFrame(animer);
  } else {
    mettreEnPause();
  }
}

function afficherErreur(erreur) {
  reinitialiser();
  parId("erreur").textContent = erreur.message;
}

function animer(instant) {
  image = null;
  if (etat !== "lecture") return;
  try {
    const i = resultats.length - 1;
    const etape = trajet[i];
    if (dernierInstant !== null) {
      const vitesse = Number(parId("atlas-vitesse").value);
      // En mouvement réduit, la carte montre déjà l’arrivée du jalon ; laisser le temps de lire sa fiche.
      const dureeLecture = mouvementReduit.matches ? Math.min(4000, etape.duree) : etape.duree;
      const delta = Math.min(250, Math.max(0, instant - dernierInstant));
      temps = Math.min(etape.duree, temps + delta * vitesse * etape.duree / dureeLecture);
    }
    dernierInstant = instant;
    const fraction = temps / etape.duree;
    if (!mouvementReduit.matches) {
      avancerSurCarte(etape, fraction);
      rail[i].style.setProperty("--avance", String(fraction));
    }
    if (fraction >= 1) terminerEtape();
    else image = requestAnimationFrame(animer);
  } catch (err) {
    afficherErreur(err);
  }
}

function jouer(enContinu) {
  try {
    if (etat === "termine") reinitialiser();
    if (!chaine) {
      if (!formulaire.checkValidity()) {
        parId("parametres").open = true;
        formulaire.reportValidity();
        return false;
      }
      scenario = lireFormulaire();
      chaine = predireParEtapes(paquet.modeles, scenario, contexteLot.intervention ?? null);
      parId("erreur").textContent = verifierPlages(scenario);
    }
    automatique = enContinu;
    etat = "lecture";
    if (!resultats.length || temps >= trajet[resultats.length - 1].duree) lancerModeleSuivant();
    commandes();
    dernierInstant = null;
    if (mouvementReduit.matches && !automatique) {
      temps = trajet[resultats.length - 1].duree;
      terminerEtape();
    } else {
      image = requestAnimationFrame(animer);
    }
    return true;
  } catch (err) {
    afficherErreur(err);
    parId("parametres").open = true;
    return false;
  }
}

// Le prolongement d’un arrêt au port retrouve la cascade historique au quai.
function reprendreTrajetModeleAuPort() {
  if (!jouer(false)) return;
  mettreEnPause();
  while (resultats.length < 4) lancerModeleSuivant();
  const etape = trajet[3];
  temps = etape.duree;
  avancerSurCarte(etape, 1);
  rail[3].style.setProperty("--avance", "1");
  window.positionAtlasDetail?.(5, 0);
  commandes();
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

for (const bouton of document.querySelectorAll("[data-exemple]")) {
  bouton.addEventListener("click", () => chargerExemple(bouton.dataset.exemple));
}
selecteurDepart.addEventListener("change", reinitialiser);
parId("lecture").addEventListener("click", () => {
  if (window.destinationMondeActive()) window.lectureVoyageMonde("lecture");
  else if (etat === "lecture") mettreEnPause();
  else jouer(true);
});
parId("suivante").addEventListener("click", () => {
  if (window.destinationMondeActive()) window.lectureVoyageMonde("suivante");
  else jouer(false);
});
parId("depart").addEventListener("click", () => {
  if (window.destinationMondeActive()) window.lectureVoyageMonde("depart");
  else reinitialiser();
  parId("lecture").focus();
});
parId("restaurer-initial").addEventListener("click", () => {
  contexteLot = {...contexteLot, intervention: null};
  reinitialiser();
  parId("lecture").focus({preventScroll: true});
});
parId("modifier").addEventListener("click", () => {
  if (etat === "lecture") mettreEnPause();
  window.lectureVoyageMonde("pause");
  parId("parametres").open = true;
  formulaire.elements.produit.focus();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && etat === "lecture") mettreEnPause();
  if (document.hidden) window.lectureVoyageMonde?.("pause");
});
mouvementReduit.addEventListener("change", () => {
  if (!resultats.length) return;
  const i = resultats.length - 1;
  const fraction = mouvementReduit.matches ? 1 : temps / trajet[i].duree;
  avancerSurCarte(trajet[i], fraction);
  rail[i].style.setProperty("--avance", String(fraction));
});
function lotEdite() {
  if (!window.destinationMondeActive?.()) window.revenirAuTrajetPrevu?.();
  contexteLot = {};
  reinitialiser();
}
formulaire.addEventListener("input", lotEdite);
formulaire.addEventListener("change", lotEdite);
formulaire.addEventListener("submit", e => {
  e.preventDefault();
  if (parId("parametres-outil").contains(formulaire)) {
    try {
      preparerScenario(lireFormulaire());
    } catch (err) {
      parId("parametres-erreur").textContent = err.message;
      return;
    }
    parId("parametres-erreur").textContent = "";
    parId("parametres").open = false;
    parId("parametres").querySelector("summary").focus();
    return;
  }
  reinitialiser();
  if (window.destinationMondeActive()) {
    if (!parId("atlas-destination").value) {
      parId("atlas-destination").focus();
      return;
    }
    window.lectureVoyageMonde("lecture");
    parId("parametres").open = false;
    parId("lecture").focus();
  } else if (jouer(true)) {
    parId("parametres").open = false;
    parId("lecture").focus();
  }
});
afficherEvaluation();
chargerExemple("cuivre");
