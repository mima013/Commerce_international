(() => {
  const registre = parId("registre");
  const donnees = paquet.registre;
  const personnels = new Map();
  const echeances = new Map();
  const previsions = new WeakMap();
  const prefixe = "mima013.commerce-international.registre.v1.";
  const jalons = ["Sans jalon à cette date", "Lot constitué", "Contrat signé", "Sortie de RDC", "Port de chargement", "Arrivée à Abidjan", "Mainlevée", "Paiement"];
  const produits = {cathode_cuivre: "Cuivre", hydroxyde_cobalt: "Cobalt"};
  const taillePage = 8;
  let page = 0;
  let brouillon = null;

  function dateValide(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000")) return false;
    const date = new Date(iso + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso;
  }

  function lireStockage(cle, brut) {
    if (cle.startsWith("echeance/")) {
      const valeur = brut === null ? null : JSON.parse(brut);
      const id = cle.slice("echeance/".length);
      if (brut === null) echeances.delete(id);
      else if (valeur === "" || dateValide(valeur)) echeances.set(id, valeur);
      return;
    }
    if (!cle.startsWith("lot/")) return;
    const id = cle.slice(4);
    if (brut === null) {
      personnels.delete(id);
      return;
    }
    const lot = JSON.parse(brut);
    if (lot.id !== id || !id.startsWith("LOCAL-") || typeof lot.nom !== "string" || !lot.nom.trim()) return;
    preparerScenario(lot.scenario);
    if (lot.echeance && !dateValide(lot.echeance)) return;
    if (lot.intervention) verifierIncident(lot.intervention);
    personnels.set(id, lot);
  }

  function enregistrer(cle, valeur) {
    try {
      localStorage.setItem(prefixe + cle, JSON.stringify(valeur));
      return true;
    } catch {
      return false;
    }
  }

  function importerStockage() {
    personnels.clear();
    echeances.clear();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const cle = localStorage.key(i);
        if (cle && cle.startsWith(prefixe)) {
          try { lireStockage(cle.slice(prefixe.length), localStorage.getItem(cle)); } catch { /* Ignorer uniquement l’entrée illisible. */ }
        }
      }
    } catch {
      parId("registre-info").textContent = "Le stockage du navigateur est indisponible. Les modifications resteront dans cet onglet.";
    }
  }

  function echeanceDu(lot) {
    return echeances.has(lot.id) ? echeances.get(lot.id) : lot.echeance || "";
  }

  function previsionDu(lot) {
    if (!previsions.has(lot)) {
      const calcul = {initiale: "", retenue: "", erreur: ""};
      try {
        calcul.initiale = predireCascade(paquet.modeles, lot.scenario)[6].date_estimee;
        calcul.retenue = lot.intervention ? Array.from(predireParEtapes(paquet.modeles, lot.scenario, lot.intervention))[6].date_estimee : calcul.initiale;
      } catch (err) {
        // Une ancienne variante peut contenir un constat incompatible avec de nouveaux coefficients.
        calcul.erreur = err.message;
      }
      previsions.set(lot, calcul);
    }
    return previsions.get(lot);
  }

  function situationDu(lot, situation) {
    const dates = lot.jalons || [];
    let axe = 0;
    let date = "";
    const dateConstatee = lot.intervention?.type === "constat" ? lot.intervention.date : null;
    for (let i = 0; i < 7; i++) {
      const d = dateConstatee && lot.intervention.axe === i + 1 ? dateConstatee : dates[i];
      if (d && d <= situation && d >= date) {
        axe = i + 1;
        date = d;
      }
    }
    const regle = dates[6] && dates[6] <= situation ? dates[6] : "";
    const echeance = echeanceDu(lot);
    const aVenir = lot.scenario.date_lot > situation;
    const revisionConnue = Boolean(lot.intervention && !aVenir && (!dateConstatee || dateConstatee <= situation));
    const prevision = aVenir ? null : previsionDu(lot);
    const initiale = prevision?.initiale || "";
    const retenue = revisionConnue ? prevision.retenue : initiale;
    const ecart = echeance && (regle || retenue) ? ecartJoursCalendaires(echeance, regle || retenue) : 0;
    const depassee = Boolean(!aVenir && echeance && echeance < situation && !regle);
    const alerte = Boolean(!aVenir && !regle && echeance && (ecart > 0 || depassee));
    return {lot, axe, date, regle, echeance, initiale, retenue, revisionConnue, aVenir, ecart, depassee, alerte,
      erreur: prevision?.erreur || ""};
  }

  function suivi(s) {
    if (s.aVenir) return ["Lot à venir", ""];
    if (s.regle) {
      const precision = !s.echeance ? "" : s.ecart > 0 ? s.ecart + " j après l’échéance" : "Dans les délais";
      return ["Réglé le " + dateLisible(s.regle), precision];
    }
    if (!s.echeance) return ["Sans échéance", ""];
    if (s.depassee) return ["Échéance dépassée", "Aucun règlement consigné à cette date"];
    if (!s.retenue) return ["Prévision à vérifier", ""];
    if (s.ecart > 0) return ["Retard prévu", "+" + s.ecart + " j sur l’échéance"];
    return ["Prévu dans les délais", ""];
  }

  function cellule(ligne, libelle) {
    const td = ligne.insertCell();
    td.dataset.libelle = libelle;
    return td;
  }

  function ajouterLigne(s) {
    const lot = s.lot;
    const nom = lot.nom || lot.id;
    const ligne = parId("registre-lignes").insertRow();
    const titre = element("th", nom);
    titre.scope = "row";
    titre.append(element("small", produits[lot.scenario.produit] + " · " + lot.scenario.port_transit),
      element("small", dateLisible(lot.scenario.date_lot) + (lot.nom ? " · Personnel" : " · Simulé")));
    ligne.append(titre);
    const etape = cellule(ligne, "Dernier jalon");
    etape.textContent = (s.axe ? "A" + s.axe + " · " : "") + jalons[s.axe];
    if (s.date) etape.append(element("small", dateLisible(s.date)));

    const estimation = cellule(ligne, "Paiement prévu (A7)");
    estimation.textContent = s.aVenir ? "À la constitution du lot" : s.retenue ? dateLisible(s.retenue) : "Indisponible";
    if (s.erreur && !s.retenue) estimation.append(element("small", s.erreur));
    else if (s.revisionConnue) estimation.append(element("small", "Révisé · Initialement le " + dateLisible(s.initiale)));
    const champ = element("input");
    champ.type = "date";
    champ.value = s.echeance;
    champ.setAttribute("aria-label", "Échéance de paiement de " + nom);
    champ.dataset.lot = lot.id;
    champ.addEventListener("change", () => {
      if (!champ.validity.valid || (champ.value && !dateValide(champ.value))) { champ.reportValidity(); return; }
      const valeur = champ.value;
      echeances.set(lot.id, valeur);
      const persiste = enregistrer("echeance/" + lot.id, valeur);
      parId("registre-info").textContent = "Échéance de " + nom + " mise à jour" + (persiste ? "." : " pour cet onglet uniquement.");
      afficherRegistre();
      const autre = Array.from(parId("registre-lignes").querySelectorAll("input")).find(c => c.dataset.lot === lot.id);
      (autre || parId("registre-alertes")).focus({preventScroll: true});
    });
    cellule(ligne, "Échéance de paiement").append(champ);
    const paiement = cellule(ligne, "Suivi du paiement");
    const [libelle, precision] = suivi(s);
    paiement.textContent = libelle;
    if (precision) paiement.append(element("small", precision));
    if (s.alerte) paiement.className = "registre-alerte";

    const ouvrir = element("button", "Ouvrir", "registre-lien");
    ouvrir.type = "button";
    ouvrir.setAttribute("aria-label", "Ouvrir " + nom + " sur la carte");
    ouvrir.addEventListener("click", () => {
      const calcul = previsionDu(lot);
      window.chargerLotCarte({...lot.scenario}, {
        id: lot.id, nom, echeance: echeanceDu(lot), intervention: !calcul.erreur && lot.intervention || undefined
      });
    });
    const actions = cellule(ligne, "Carte");
    actions.append(ouvrir);
    if (personnels.has(lot.id)) {
      const retirer = element("button", "Supprimer", "registre-lien");
      retirer.type = "button";
      retirer.setAttribute("aria-label", "Supprimer le lot personnel " + nom);
      actions.append(retirer);
      retirer.addEventListener("click", () => {
        const confirmer = element("button", "Confirmer", "registre-lien");
        const annuler = element("button", "Annuler", "registre-lien");
        confirmer.type = annuler.type = "button";
        actions.replaceChildren(element("small", "Supprimer ce lot personnel ?"), confirmer, annuler);
        annuler.focus();
        annuler.addEventListener("click", () => { actions.replaceChildren(ouvrir, retirer); retirer.focus(); });
        confirmer.addEventListener("click", () => {
          personnels.delete(lot.id);
          echeances.delete(lot.id);
          let message = "Lot " + nom + " supprimé.";
          try {
            localStorage.removeItem(prefixe + "lot/" + lot.id);
            localStorage.removeItem(prefixe + "echeance/" + lot.id);
          } catch {
            message = nom + " retiré de cet onglet. Le stockage du navigateur est inaccessible.";
          }
          parId("registre-info").textContent = message;
          afficherRegistre();
          parId("registre-ajouter").focus();
        });
      });
    }
  }

  function compter() {
    const total = donnees.length + personnels.size;
    parId("registre-total").textContent = total + (total > 1 ? " dossiers" : " dossier");
  }

  function afficherRegistre() {
    compter();
    if (!registre.open) return;
    const situation = parId("registre-date").value;
    const lignes = parId("registre-lignes");
    lignes.replaceChildren();
    if (!dateValide(situation)) {
      parId("registre-bilan").textContent = "Renseigne une date de situation valide pour afficher le registre.";
      parId("registre-pages").hidden = true;
      return;
    }
    const produit = parId("registre-produit").value;
    const port = parId("registre-port").value;
    const axe = parId("registre-axe").value;
    const alertes = parId("registre-alertes").checked;
    const situations = [...personnels.values(), ...donnees]
      .filter(lot => (!produit || produit === lot.scenario.produit) && (!port || port === lot.scenario.port_transit))
      .map(lot => situationDu(lot, situation))
      .filter(s => (!axe || s.axe === Number(axe)) && (!alertes || s.alerte))
      .sort((a,b) => Number(Boolean(b.lot.nom)) - Number(Boolean(a.lot.nom)) ||
        (b.lot.cree || 0) - (a.lot.cree || 0) || Number(b.alerte) - Number(a.alerte) ||
        Number(a.aVenir) - Number(b.aVenir) || b.lot.scenario.date_lot.localeCompare(a.lot.scenario.date_lot) ||
        a.lot.id.localeCompare(b.lot.id));
    const total = situations.length;
    const risques = situations.filter(s => s.alerte).length;
    const pages = Math.max(1, Math.ceil(total / taillePage));
    page = Math.min(page, pages - 1);
    parId("registre-bilan").textContent = total ? total + (total > 1 ? " dossiers" : " dossier") + " · " + risques +
      (risques > 1 ? " alertes" : " alerte") + " au " + dateLisible(situation) : "Aucune expédition ne correspond aux filtres.";
    situations.slice(page * taillePage, (page + 1) * taillePage).forEach(ajouterLigne);
    parId("registre-page").textContent = "Page " + (page + 1) + " sur " + pages;
    parId("registre-pages").hidden = pages < 2;
    parId("registre-avant").disabled = page === 0;
    parId("registre-apres").disabled = page + 1 >= pages;
  }

  function fermerFormulaire() {
    brouillon = null;
    parId("registre-formulaire").hidden = true;
    parId("registre-ajouter").setAttribute("aria-expanded", "false");
  }

  parId("registre-ajouter").addEventListener("click", () => {
    if (brouillon) { fermerFormulaire(); return; }
    try {
      const scenario = lireFormulaire();
      preparerScenario(scenario);
      const contexte = window.contexteLotCarte?.() || {};
      brouillon = {scenario, intervention: contexte.intervention || null};
      parId("registre-description-lot").textContent = produits[scenario.produit] + " · " + valeurLisible(scenario.masse_nette_t, "t") +
        " · " + scenario.port_transit + " · " + dateLisible(scenario.date_lot) + (brouillon.intervention ? " · Prévision révisée" : "");
      parId("registre-nom").value = "";
      parId("registre-nouvelle-echeance").value = contexte.echeance || "";
      parId("registre-formulaire").hidden = false;
      parId("registre-ajouter").setAttribute("aria-expanded", "true");
      parId("registre-nom").focus();
    } catch (err) {
      parId("registre-info").textContent = err.message;
    }
  });

  parId("registre-annuler").addEventListener("click", () => { fermerFormulaire(); parId("registre-ajouter").focus(); });
  parId("registre-formulaire").addEventListener("submit", e => {
    e.preventDefault();
    if (!brouillon) return;
    const nom = parId("registre-nom").value.trim();
    if (!nom) { parId("registre-info").textContent = "Donne un nom au lot."; parId("registre-nom").focus(); return; }
    const id = "LOCAL-" + Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
    const lot = {id, nom, cree: Date.now(), ...brouillon, echeance: parId("registre-nouvelle-echeance").value};
    const calcul = previsionDu(lot);
    if (calcul.erreur) { parId("registre-info").textContent = calcul.erreur; return; }
    personnels.set(id, lot);
    const persiste = enregistrer("lot/" + id, lot);
    fermerFormulaire();
    for (const champ of ["registre-produit", "registre-port", "registre-axe"]) parId(champ).value = "";
    parId("registre-alertes").checked = false;
    page = 0;
    const dateMinimum = lot.intervention?.type === "constat" ? lot.intervention.date : lot.scenario.date_lot;
    const ajusterDate = !dateValide(parId("registre-date").value) || parId("registre-date").value < dateMinimum;
    if (ajusterDate) parId("registre-date").value = dateMinimum;
    parId("registre-info").textContent = nom + (persiste ? " enregistré dans ce navigateur." : " ajouté pour cet onglet uniquement.") +
      (ajusterDate ? " Situation affichée au " + dateLisible(dateMinimum) + "." : "");
    afficherRegistre();
    parId("registre-ajouter").focus();
  });

  for (let i = 1; i <= 7; i++) {
    const option = element("option", "A" + i + " · " + jalons[i]);
    option.value = String(i);
    parId("registre-axe").append(option);
  }
  for (const champ of ["date", "produit", "port", "axe", "alertes"]) {
    parId("registre-" + champ).addEventListener("change", () => { page = 0; afficherRegistre(); });
  }
  parId("registre-avant").addEventListener("click", () => { page--; afficherRegistre(); });
  parId("registre-apres").addEventListener("click", () => { page++; afficherRegistre(); });
  document.addEventListener("lot-modifie", fermerFormulaire);
  registre.addEventListener("toggle", afficherRegistre);
  window.addEventListener("storage", e => {
    if (e.key === null) importerStockage();
    else if (e.key.startsWith(prefixe)) {
      try { lireStockage(e.key.slice(prefixe.length), e.newValue); } catch { return; }
    } else return;
    afficherRegistre();
  });
  parId("registre-date").value = paquet.validation.coupure;
  importerStockage();
  afficherRegistre();
})();
