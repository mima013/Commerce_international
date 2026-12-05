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
  const portsModeles = Array.from(formulaire.elements.port_transit.options, o => o.value);
  const portsDocumentes = ["Beira", "Lobito"];
  const ports = Array.from(transit.options, option => option.value).filter(Boolean);
  const arrets = trajetLocal.querySelector('option[value="Lobito"]').parentElement;
  for (const port of ports.filter(nom => !portsDocumentes.includes(nom))) {
    arrets.append(new Option("Arrêt à " + port, "port:" + port));
  }
  let destination = "CIV";
  let metal = "";
  let partenaires = new Map();
  let embarquement = false;
  transit.value = formulaire.elements.port_transit.value;

  function classique() {
    return destination === "CIV" && portsModeles.includes(transit.value);
  }
  window.destinationMondeActive = () => !classique();

  function trajetDuDossier() {
    const port = transit.value;
    if (destination === "PORT") return portsDocumentes.includes(port) ? port : "port:" + port;
    if (portsDocumentes.includes(port)) return port + "-Abidjan";
    return regionaux.includes(port) ? "regional:" + port : port;
  }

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
    if (!/^https?:$/.test(location.protocol)) return;
    const url = new URL(location.href);
    for (const cle of ["destination","transit","metal","depart","embarquement","etape"]) url.searchParams.delete(cle);
    const port = transit.value;
    const defaut = classique() && port === paquet.exemples.cuivre.port_transit;
    if (destination && !defaut) {
      url.searchParams.set("destination", destination);
      if (port) url.searchParams.set("transit", port);
    }
    if (metal === "cobalt") url.searchParams.set("metal", metal);
    if (departSelectionne() !== "lubumbashi") url.searchParams.set("depart", departSelectionne());
    if (embarquement) url.searchParams.set("etape","embarquement");
    if (url.href !== location.href) history.replaceState(history.state, "", url.href);
  }

  function presenter() {
    if (destination && !["CIV","PORT"].includes(destination) && !partenaires.has(destination)) {
      attente.textContent = "Aucune exportation de " + metal + " vers cette destination (" + donnees.partners[destination] +
        ") dans les déclarations de " + periode + ". Choisis un pays de destination pour ce métal.";
      destination = "";
    }
    const monde = !classique();
    const mondePrecedent = panneau.classList.contains("en-monde");
    const detailLocal = parId("atlas-mode-detail").getAttribute("aria-pressed") === "true";
    const detailInternational = parId("voyage-ouvrir-detail").getAttribute("aria-pressed") === "true";
    const dossier = ["CIV","PORT"].includes(destination);
    const portSeulement = destination === "PORT";
    const port = transit.value;
    const nom = portSeulement ? port : destination === "CIV" ? "Abidjan" : donnees.partners[destination];
    const origine = departSelectionne();
    const nomOrigine = donneesRoutesCarte.points[origine].nom;
    pays.value = destination;
    panneau.classList.toggle("en-monde", monde);
    panneau.querySelector(".scene").hidden = monde;
    parId("titre-corridor").hidden = monde;
    parId("titre-trajet-monde").hidden = !monde;
    trajetLocal.closest("label").hidden = !dossier;
    transit.closest("label").hidden = dossier;
    if (dossier) trajetLocal.value = trajetDuDossier();
    transit.disabled = monde && !nom;
    parId("journal").hidden = monde;
    parId("etapes").hidden = monde;
    attente.hidden = Boolean(destination);
    if (monde) {
      const libelle = nom || "Destination à choisir";
      parId("titre-trajet-monde").textContent = [nomOrigine, !portSeulement && nom && port, libelle].filter(Boolean).join(" → ");
      parId("serie-visible").textContent = dossier ? "Scénario pédagogique" : "Exportations déclarées · " + periode;
      const routes = donneesRoutesCarte;
      const finTerrestre = portSeulement ? routes.corridors[port].filter(t => t.mode !== "mer").at(-1).points.at(-1) : null;
      const pointArrivee = portSeulement ? routes.points[finTerrestre] : destination === "CIV" ? routes.points.abidjan : null;
      parId("cap-trajet").textContent = "RDC → " + (pointArrivee?.pays || libelle);
      window.afficherVoyageMonde(nom ? {iso3: destination, nom, origine, nomOrigine, metal, portSeulement,
        observations: partenaires.get(destination) || [], produits: donnees.products, port: port || null, pointArrivee} : null);
      if (nom && !mondePrecedent) window.choisirVueVoyageMonde(detailLocal);
      parId("lecture").disabled = !nom;
      if (!nom) {
        parId("texte-lecture").textContent = "Lancer le parcours";
        parId("icone-lecture").textContent = "▶";
        parId("suivante").disabled = parId("depart").disabled = true;
      }
    } else {
      window.afficherVoyageMonde(null);
      if (mondePrecedent && detailLocal !== detailInternational) {
        parId(detailInternational ? "atlas-mode-detail" : "atlas-mode-ensemble").click();
      }
      parId("cap-trajet").textContent = "RDC → Côte d’Ivoire";
      parId("serie-visible").textContent = paquet.validation.n_total + " " + portee;
      parId("lecture").disabled = false;
      commandes();
    }
    mettreAJourAdresse();
  }

  function affecterTrajet(valeur, port, auQuai = false) {
    if (etat === "lecture") mettreEnPause();
    window.lectureVoyageMonde("pause");
    destination = valeur;
    transit.value = port;
    embarquement = auQuai;
    if (classique()) formulaire.elements.port_transit.value = port;
    reinitialiser();
  }

  function ouvrirAuQuai(naviguer) {
    if (naviguer) window.ouvrirOutilCarte("details-trajet");
    else if (location.hash !== "#trajet") {
      if (classique()) window.ouvrirAtlasDetail();
      else window.choisirVueVoyageMonde(true);
    }
    if (classique()) reprendreTrajetModeleAuPort();
    else window.reprendreVoyageAuPort();
  }

  function embarquer(port) {
    affecterTrajet("CIV", port, true);
    ouvrirAuQuai(true);
  }
  // Les anciens points d’entrée conservent le port et ouvrent le lecteur commun.
  window.ouvrirEmbarquementDocumentaire = port => { if (ports.includes(port)) embarquer(port); };
  window.ouvrirAtlasDocumentaire = nom => {
    const port = portDocumentaire(nom);
    if (portsDocumentes.includes(port)) affecterTrajet(nom === port ? "PORT" : "CIV", port);
  };
  window.retablirDestinationModelee = () => {
    destination = "CIV";
    transit.value = formulaire.elements.port_transit.value;
    embarquement = false;
    window.afficherVoyageMonde(null);
  };
  pays.addEventListener("change", () => {
    const port = transit.value || (["CIV","PORT"].includes(pays.value) ? formulaire.elements.port_transit.value : "");
    affecterTrajet(pays.value, port);
  });
  trajetLocal.addEventListener("change", () => {
    const v = trajetLocal.value;
    const arret = v.startsWith("port:") || portsDocumentes.includes(v);
    const port = portDocumentaire(v.replace(/^(?:regional|port):/, ""));
    affecterTrajet(arret ? "PORT" : "CIV", port);
  });
  transit.addEventListener("change", () => affecterTrajet(destination, transit.value));
  document.addEventListener("lot-modifie", e => {
    changerMetal(e.detail.scenario.produit);
    if (classique()) transit.value = e.detail.scenario.port_transit;
    presenter();
  });
  document.addEventListener("voyage-continuer-abidjan", e => {
    if (destination === "PORT" && transit.value === e.detail.port) embarquer(e.detail.port);
  });
  document.addEventListener("voyage-monde-etat", e => {
    if (classique()) return;
    const mode = e.detail.etat;
    const libelles = {pret: "Lancer le parcours", lecture: "Pause", pause: "Reprendre", termine: "Rejouer le parcours"};
    parId("texte-lecture").textContent = libelles[mode];
    parId("icone-lecture").textContent = mode === "lecture" ? "Ⅱ" : "▶";
    parId("suivante").textContent = e.detail.peutContinuer ? "Continuer vers Abidjan" : "Étape suivante";
    parId("suivante").disabled = mode === "lecture" || (e.detail.derniere && !e.detail.peutContinuer);
    parId("depart").disabled = mode === "pret";
  });

  function restaurerAdresse(initialisation) {
    const params = new URLSearchParams(location.search);
    const historique = params.get("embarquement");
    const ancienLien = portsDocumentes.includes(historique) && !params.has("destination");
    if (ancienLien && !location.hash && /^https?:$/.test(location.protocol)) {
      const url = new URL(location.href);
      url.hash = "details-trajet";
      history.replaceState(history.state,"",url.href);
    }
    const code = params.get("destination");
    const cible = ancienLien || !code ? "CIV" : code;
    const valide = ["CIV","PORT"].includes(cible) || Object.hasOwn(donnees.partners,cible);
    const metalAdresse = params.get("metal") === "cobalt" ? "cobalt" : "cuivre";
    const depart = [...selecteurDepart.options].find(o => o.value === params.get("depart"))?.value || "lubumbashi";
    const demande = ancienLien ? historique : params.get("transit");
    const port = ports.includes(demande) ? demande : ["CIV","PORT"].includes(cible) ? paquet.exemples.cuivre.port_transit : "";
    const auQuai = Boolean(port) && valide && cible !== "PORT" && (ancienLien || params.get("etape") === "embarquement");
    if (!initialisation && cible === destination && transit.value === port && departSelectionne() === depart
        && metalAdresse === metal && embarquement === auQuai) return;
    if (formulaire.elements.produit.value !== paquet.exemples[metalAdresse].produit) {
      remplirParametres(paquet.exemples[metalAdresse]);
    }
    selecteurDepart.value = depart;
    affecterTrajet(valide ? cible : "CIV", valide ? port : formulaire.elements.port_transit.value, auQuai);
    if (auQuai) ouvrirAuQuai(false);
  }
  window.addEventListener("popstate", () => restaurerAdresse(false));
  restaurerAdresse(true);
})();
