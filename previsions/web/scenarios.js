// Comparaison et révision utilisent les poids de la carte et les paramètres du formulaire principal.
(() => {
  const saisie = parId("incident-formulaire");
  const jalons = new Map([
    [3, "Sortie de RDC"], [4, "Port de chargement"], [5, "Arrivée à Abidjan"],
    [6, "Mainlevée ivoirienne"], [7, "Paiement"]
  ]);
  let cleLot = null;
  let cleComparaison = null;
  let initial = null;
  let revision = null;

  function message(id, texte = "", erreur = false) {
    const zone = parId(id + "-message");
    zone.textContent = texte;
    zone.dataset.erreur = String(erreur);
  }

  function masquerRevision() {
    revision = null;
    parId("incident-resultat").hidden = true;
    parId("incident-lignes").replaceChildren();
    message("incident");
  }

  function scenarioDuLot() {
    const s = lireFormulaire();
    preparerScenario(s);
    return s;
  }

  function sortieInitiale(s) {
    if (!initial) initial = predireCascade(paquet.modeles, s);
    return initial;
  }

  function reglerSaisie() {
    const constat = saisie.elements.type.value === "constat";
    parId("incident-champ-jours").hidden = constat;
    parId("incident-champ-date").hidden = !constat;
    saisie.elements.jours.disabled = constat;
    saisie.elements.date.disabled = !constat;
    if (!parId("incident").open) return;
    try {
      const s = scenarioDuLot();
      const base = sortieInitiale(s);
      const axe = Number(saisie.elements.axe.value);
      saisie.elements.date.min = axe === 3 ? s.date_lot : base[axe - 2].date_estimee;
      parId("incident-repere").textContent = s.port_transit + " · Date prévue à ce jalon le " +
        dateLisible(base[axe - 1].date_estimee) + ".";
    } catch (err) {
      saisie.elements.date.removeAttribute("min");
      parId("incident-repere").textContent = "";
      message("incident", err.message, true);
    }
  }

  function actualiserScenarios() {
    const s = lireFormulaire();
    const comparaison = JSON.stringify({...s, port_transit: null});
    if (cleComparaison !== comparaison) {
      cleComparaison = comparaison;
      parId("comparateur-resultat").hidden = true;
      parId("comparateur-lignes").replaceChildren();
      message("comparateur");
    }
    const signature = JSON.stringify(s);
    if (cleLot !== signature) {
      cleLot = signature;
      initial = null;
      masquerRevision();
      saisie.elements.date.value = "";
      reglerSaisie();
    }
  }

  function ajouterJalon(corps, axe) {
    const ligne = corps.insertRow();
    const titre = element("th", "A" + axe + " · " + jalons.get(axe));
    titre.scope = "row";
    ligne.append(titre);
    return ligne;
  }

  function contexte(s) {
    const produit = s.produit === "cathode_cuivre" ? "Cathodes de cuivre" : "Hydroxyde de cobalt";
    return produit + " · " + valeurLisible(s.masse_nette_t, "t") + " · Lot du " + dateLisible(s.date_lot);
  }

  parId("comparer-corridors").addEventListener("click", () => {
    const corps = parId("comparateur-lignes");
    corps.replaceChildren();
    parId("comparateur-resultat").hidden = true;
    try {
      const s = scenarioDuLot();
      const {durban, dar} = comparerCorridors(paquet.modeles, s);
      for (const axe of [4, 5, 7]) {
        const a = durban[axe - 1].date_estimee;
        const b = dar[axe - 1].date_estimee;
        const ecart = ecartJoursCalendaires(a, b);
        const ligne = ajouterJalon(corps, axe);
        ligne.insertCell().textContent = dateLisible(a);
        ligne.insertCell().textContent = dateLisible(b);
        ligne.insertCell().textContent = ecart === 0 ? "Même date" :
          nombre(Math.abs(ecart)) + " j plus " + (ecart < 0 ? "tôt" : "tard");
      }
      message("comparateur", [contexte(s), verifierPlages(s)].filter(Boolean).join(" · "));
      parId("comparateur-resultat").hidden = false;
    } catch (err) {
      message("comparateur", err.message, true);
    }
  });

  for (const bouton of document.querySelectorAll("[data-lire-port]")) {
    bouton.addEventListener("click", () => {
      try {
        window.chargerLotCarte(scenarioDuLot(), {port: bouton.dataset.lirePort});
      } catch (err) {
        message("comparateur", err.message, true);
      }
    });
  }

  saisie.addEventListener("input", masquerRevision);
  saisie.addEventListener("change", ev => {
    masquerRevision();
    if (ev.target === saisie.elements.axe || ev.target === saisie.elements.type) {
      saisie.elements.date.value = "";
      reglerSaisie();
    }
  });
  parId("incident").addEventListener("toggle", reglerSaisie);
  saisie.addEventListener("submit", ev => {
    ev.preventDefault();
    masquerRevision();
    try {
      const s = scenarioDuLot();
      const axe = Number(saisie.elements.axe.value);
      const type = saisie.elements.type.value;
      const intervention = type === "retard" ? {axe, type, jours: saisie.elements.jours.valueAsNumber} :
        {axe, type, date: saisie.elements.date.value};
      const base = sortieInitiale(s);
      const apres = reviserJalons(paquet.modeles, s, base, intervention);
      for (const [numero] of jalons) {
        const a = base[numero - 1].date_estimee;
        const b = apres[numero - 1].date_estimee;
        const ligne = ajouterJalon(parId("incident-lignes"), numero);
        ligne.insertCell().textContent = dateLisible(a);
        const cellule = ligne.insertCell();
        cellule.textContent = dateLisible(b);
        if (numero === axe) {
          cellule.append(element("small", type === "retard" ? "Retard simulé" : "Date constatée"));
          ligne.dataset.jalonSaisi = "true";
        } else {
          cellule.append(element("small", numero < axe ? "Initiale conservée" : "Prévision recalculée"));
        }
        const ecart = ecartJoursCalendaires(a, b);
        ligne.insertCell().textContent = (ecart > 0 ? "+" : "") + nombre(ecart) + " j";
      }
      revision = {scenario: s, axe, intervention, initial: base, revise: apres};
      message("incident", [contexte(s) + " · Via " + s.port_transit, verifierPlages(s)].filter(Boolean).join(" · "));
      parId("incident-resultat").hidden = false;
      document.dispatchEvent(new CustomEvent("revision-lot", {detail: revision}));
    } catch (err) {
      message("incident", err.message, true);
    }
  });

  parId("incident-lire").addEventListener("click", () => {
    if (revision) window.chargerLotCarte(revision.scenario, {intervention: revision.intervention});
  });
  function ouvrirOutilCible() {
    if (location.hash === "#comparateur" || location.hash === "#incident") {
      parId(location.hash.slice(1)).open = true;
    }
  }
  document.addEventListener("lot-modifie", actualiserScenarios);
  window.addEventListener("hashchange", ouvrirOutilCible);
  window.actualiserScenarios = actualiserScenarios;
  actualiserScenarios();
  ouvrirOutilCible();
})();
