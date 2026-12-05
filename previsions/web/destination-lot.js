// Le choix du pays appartient au lot. Les sept modèles gardent leur périmètre vers Abidjan.
(() => {
  const donnees = JSON.parse(parId("donnees-exportations").textContent);
  const pays = parId("atlas-destination");
  const transit = parId("atlas-transit-monde");
  const trajetLocal = parId("atlas-trajet");
  const panneau = document.querySelector(".panel.parcours");
  const attente = parId("destination-attente");
  const periode = [...donnees.years].sort().join("–");
  const regionaux = donneesRoutesCarte.ports_regionaux;
  const groupeRegional = document.createElement("optgroup");
  groupeRegional.label = "Vers Abidjan · scénario de durée";
  for (const port of regionaux) {
    const arrivee = donneesRoutesCarte.corridors[port].at(-1).points.at(-1);
    const nomPays = donneesRoutesCarte.points[arrivee].pays;
    transit.querySelector("optgroup").append(new Option("Via " + port + " · " + nomPays, port));
    groupeRegional.append(new Option("Via " + port + " → Abidjan", "regional:" + port));
  }
  trajetLocal.append(groupeRegional);
  let portRegional = "";
  let destination = "CIV";
  let metal = "";
  let partenaires = new Map();

  function auMonde() {
    return Boolean(portRegional) || (destination !== "CIV" && destination !== "PORT");
  }
  window.destinationMondeActive = auMonde;

  function changerMetal(produit) {
    const suivant = produit === "hydroxyde_cobalt" ? "cobalt" : "cuivre";
    if (metal === suivant) return;
    metal = suivant;
    partenaires = new Map();
    for (const ligne of donnees.observations) {
      if (donnees.products[ligne.code].metal !== metal) continue;
      if (!partenaires.has(ligne.iso3)) partenaires.set(ligne.iso3, []);
      partenaires.get(ligne.iso3).push(ligne);
    }
    const ordre = [...partenaires.keys()].sort((a, b) => donnees.partners[a].localeCompare(donnees.partners[b], "fr"));
    const groupe = parId("destinations-metal");
    groupe.label = "Exportations de " + metal + " · " + periode;
    groupe.replaceChildren(...ordre.map(iso => new Option(donnees.partners[iso], iso)));
  }

  function mettreAJourAdresse() {
    // La carte fonctionne également si l’on ouvre le fichier HTML hors ligne.
    if (!/^https?:$/.test(location.protocol)) return;
    const url = new URL(location.href);
    for (const cle of ["destination", "transit", "metal", "depart"]) url.searchParams.delete(cle);
    if (destination && auMonde()) {
      url.searchParams.delete("embarquement");
      url.searchParams.set("destination", destination);
      if (metal === "cobalt") url.searchParams.set("metal", metal);
      if (transit.value) url.searchParams.set("transit", transit.value);
      if (departSelectionne() !== "lubumbashi") url.searchParams.set("depart", departSelectionne());
    }
    if (url.href !== location.href) history.replaceState(history.state, "", url.href);
  }

  function presenter() {
    if (destination && destination !== "CIV" && auMonde() && !partenaires.has(destination)) {
      attente.textContent = "Aucune exportation de " + metal + " vers cette destination (" + donnees.partners[destination] +
        ") dans les déclarations de " + periode + ". Choisis un pays de destination pour ce métal.";
      destination = "";
    }
    const monde = auMonde();
    const mondePrecedent = panneau.classList.contains("en-monde");
    const detailLocal = parId("atlas-mode-detail").getAttribute("aria-pressed") === "true";
    const detailInternational = parId("voyage-ouvrir-detail").getAttribute("aria-pressed") === "true";
    const nom = portRegional ? "Abidjan" : donnees.partners[destination];
    const origine = departSelectionne();
    const nomOrigine = donneesRoutesCarte.points[origine].nom;
    pays.value = destination;
    panneau.classList.toggle("en-monde", monde);
    panneau.querySelector(".scene").hidden = monde;
    parId("titre-corridor").hidden = monde;
    parId("titre-trajet-monde").hidden = !monde;
    trajetLocal.closest("label").hidden = monde && !portRegional;
    transit.closest("label").hidden = !monde || Boolean(portRegional);
    if (portRegional) trajetLocal.value = "regional:" + portRegional;
    transit.disabled = monde && !nom;
    parId("journal").hidden = monde;
    parId("etapes").hidden = monde;
    attente.hidden = Boolean(destination);
    if (monde) {
      const libelle = nom || "Destination à choisir";
      parId("titre-trajet-monde").textContent = [nomOrigine, nom && transit.value, libelle].filter(Boolean).join(" → ");
      parId("cap-trajet").textContent = "RDC → " + libelle;
      parId("serie-visible").textContent = portRegional ? "Scénario pédagogique" : "Exportations déclarées · " + periode;
      window.afficherVoyageMonde(nom ? {iso3: destination, nom, origine, nomOrigine, metal,
        observations: partenaires.get(destination) || [], produits: donnees.products, port: transit.value || null,
        pointArrivee: portRegional ? donneesRoutesCarte.points.abidjan : null} : null);
      if (nom && !mondePrecedent) window.choisirVueVoyageMonde(detailLocal || location.hash === "#details-trajet");
      parId("lecture").disabled = !nom;
      if (!nom) {
        parId("texte-lecture").textContent = "Lancer le parcours";
        parId("icone-lecture").textContent = "▶";
        parId("suivante").disabled = parId("depart").disabled = true;
      }
    } else {
      window.afficherVoyageMonde(null);
      const doc = window.corridorDocumentaireActif();
      if (mondePrecedent && !doc && detailLocal !== detailInternational) {
        parId(detailInternational ? "atlas-mode-detail" : "atlas-mode-ensemble").click();
      }
      const fin = destination === "PORT" ? (doc === "Beira" ? "Mozambique" : "Angola") : "Côte d’Ivoire";
      parId("cap-trajet").textContent = "RDC → " + fin;
      parId("serie-visible").textContent = doc ? "Corridor documentaire" : paquet.validation.n_total + " " + portee;
      parId("lecture").disabled = false;
      commandes();
    }
    mettreAJourAdresse();
  }

  function choisirDestination(valeur) {
    if (etat === "lecture") mettreEnPause();
    window.suspendreLectureDocumentaire?.();
    const etaitInternational = auMonde();
    const doc = window.corridorDocumentaireActif();
    const portChoisi = etaitInternational ? transit.value : (portDocumentaire(doc) || formulaire.elements.port_transit.value);
    destination = valeur;
    portRegional = "";
    if (destination === "PORT") {
      const port = ["Lobito", "Beira"].includes(portChoisi) ? portChoisi : "Lobito";
      if (doc !== port) window.ouvrirAtlasDocumentaire(port);
    } else if (destination === "CIV") {
      if (regionaux.includes(portChoisi)) portRegional = portChoisi;
      else if (["Lobito", "Beira"].includes(portChoisi)) {
        if (doc !== portChoisi + "-Abidjan") window.ouvrirAtlasDocumentaire(portChoisi + "-Abidjan");
      } else {
        if (doc) window.revenirAuTrajetPrevu();
        if (portChoisi) formulaire.elements.port_transit.value = portChoisi;
      }
    } else if (!etaitInternational) {
      transit.value = portChoisi;
    }
    reinitialiser();
  }

  window.retablirDestinationModelee = () => {
    destination = "CIV";
    portRegional = "";
    window.afficherVoyageMonde(null);
  };
  pays.addEventListener("change", () => choisirDestination(pays.value));
  trajetLocal.addEventListener("change", e => {
    const port = regionaux.find(n => trajetLocal.value === "regional:" + n);
    if (!port) {portRegional = ""; return;}
    e.stopImmediatePropagation();
    window.suspendreLectureDocumentaire?.();
    destination = "CIV"; portRegional = port; transit.value = port;
    reinitialiser();
  }, true);
  transit.addEventListener("change", presenter);
  document.addEventListener("lot-modifie", e => {
    changerMetal(e.detail.scenario.produit);
    presenter();
  });
  document.addEventListener("atlas-mode-local", e => {
    if (auMonde()) return;
    destination = ["Lobito", "Beira"].includes(e.detail.documentaire) ? "PORT" : "CIV";
    presenter();
  });
  document.addEventListener("voyage-monde-etat", e => {
    if (!auMonde()) return;
    const mode = e.detail.etat;
    const libelles = {pret: "Lancer le parcours", lecture: "Pause", pause: "Reprendre", termine: "Rejouer le parcours"};
    parId("texte-lecture").textContent = libelles[mode];
    parId("icone-lecture").textContent = mode === "lecture" ? "Ⅱ" : "▶";
    parId("suivante").textContent = "Étape suivante";
    parId("suivante").disabled = mode === "lecture" || e.detail.derniere;
    parId("depart").disabled = mode === "pret";
  });

  function restaurerAdresse(initialisation) {
    const params = new URLSearchParams(location.search);
    const iso = params.get("destination");
    const versAbidjan = iso === "CIV" && regionaux.includes(params.get("transit"));
    if (!Object.hasOwn(donnees.partners, iso) && !versAbidjan) {
      if (initialisation) {
        changerMetal(lireFormulaire().produit);
        presenter();
      } else if (auMonde()) {
        choisirDestination("CIV");
        const port = params.get("embarquement");
        if (["Lobito", "Beira"].includes(port)) window.ouvrirEmbarquementDocumentaire(port);
      }
      return;
    }
    const metalDemande = params.get("metal") === "cobalt" ? "cobalt" : "cuivre";
    const depart = [...selecteurDepart.options].find(o => o.value === params.get("depart"))?.value || "lubumbashi";
    const port = [...transit.options].find(o => o.value === params.get("transit"))?.value || "";
    if (iso === destination && metal === metalDemande && depart === departSelectionne() && port === transit.value) return;
    destination = iso;
    portRegional = versAbidjan ? port : "";
    if (formulaire.elements.produit.value !== paquet.exemples[metalDemande].produit) {
      if (initialisation) remplirParametres(paquet.exemples[metalDemande]);
      else formulaire.elements.produit.value = paquet.exemples[metalDemande].produit;
    }
    selecteurDepart.value = depart;
    transit.value = port;
    window.suspendreLectureDocumentaire?.();
    reinitialiser();
  }
  window.addEventListener("popstate", () => restaurerAdresse(false));
  restaurerAdresse(true);
})();
