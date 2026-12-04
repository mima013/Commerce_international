// Les deux corridors de prévision sont pilotés par le même champ que le formulaire du lot.
(() => {
  const portLot = formulaire.elements.port_transit;
  const selectTrajet = parId("atlas-trajet");
  const panneauParcours = document.querySelector(".panel.parcours");
  let reference = null;
  let listeAffichee = "";
  window.corridorDocumentaireActif = () => reference;
  const corridors = {
    Durban: {
      pays: "Afrique du Sud",
      terre: "Depuis Lubumbashi (RDC), le lot gagne la Zambie par Kasumbalesa. Le corridor passe par Kapiri Mposhi et Lusaka, puis traverse le Zimbabwe entre Chirundu, Harare et Beitbridge. En Afrique du Sud, il rejoint Durban via Johannesburg.",
      mer: "De Durban, le navire contourne le sud de l’Afrique puis remonte la côte atlantique jusqu’au port d’Abidjan (Côte d’Ivoire)."
    },
    "Dar es Salaam": {
      pays: "Tanzanie",
      terre: "Depuis Lubumbashi (RDC), le lot gagne la Zambie par Kasumbalesa et passe par Kapiri Mposhi. Il entre en Tanzanie à Nakonde–Tunduma, traverse Mbeya puis rejoint le port de Dar es Salaam.",
      mer: "De Dar es Salaam, le navire emprunte le canal du Mozambique, contourne le sud de l’Afrique puis remonte la côte atlantique jusqu’au port d’Abidjan (Côte d’Ivoire)."
    }
  };
  function actualiserCorridor(port) {
    const corridor = corridors[port];
    parId("atlas-port").textContent = port;
    parId("atlas-pays-port").textContent = corridor.pays;
    const origine = departSelectionne();
    const prefixe = origine === "kolwezi" ? "Depuis Kolwezi, le lot rejoint Lubumbashi via Likasi. " :
      origine === "likasi" ? "Depuis Likasi, le lot rejoint Lubumbashi. " : "";
    parId("atlas-villes-terre").textContent = prefixe + corridor.terre;
    parId("atlas-passage-mer").textContent = corridor.mer;
  }
  function presenterTrajet() {
    const documentaire = Boolean(reference);
    const versAbidjan = estProlongementDocumentaire(reference);
    const embarquement = portDocumentaire(reference);
    selectTrajet.value = reference || portLot.value;
    panneauParcours.classList.toggle("en-documentaire", documentaire);
    parId("fin-titre").hidden = documentaire && !versAbidjan;
    parId("port-titre").textContent = embarquement || portLot.value;
    parId("fiche-documentaire").hidden = !documentaire;
    parId("fiche-previsions").hidden = documentaire;
    if (documentaire) {
      parId("doc-port").textContent = versAbidjan ? embarquement + " → Abidjan" : "Port de " + embarquement;
      const pays = embarquement === "Lobito" ? "Angola" : "Mozambique";
      const ocean = embarquement === "Lobito" ? "Côte atlantique" : "Océan Indien";
      parId("doc-pays").textContent = versAbidjan ? pays + " → Côte d’Ivoire" : pays + " · " + ocean;
      parId("doc-description").textContent = versAbidjan
        ? "Le conteneur embarque à " + embarquement + " et rejoint Abidjan par le canal de Vridi. Le tracé maritime est indicatif. Aucune date d’arrivée n’est calculée pour ce corridor."
        : "Le parcours terrestre se termine à " + embarquement + ". Choisis « Continuer vers Abidjan » pour embarquer à ce port.";
    }
  }

  function actualiserTronconsDocumentaires() {
    if (!reference) return;
    const menu = parId("atlas-local-section");
    const liste = parId("doc-troncons");
    const cle = reference + "/" + departSelectionne() + "/" + menu.length;
    if (cle !== listeAffichee) {
      listeAffichee = cle;
      liste.replaceChildren(...Array.from(menu.options, option => {
        const li = document.createElement("li");
        const bouton = document.createElement("button");
        bouton.type = "button";
        bouton.dataset.troncon = option.value;
        bouton.textContent = option.textContent.replace(/^\d+ · /, "");
        li.append(bouton);
        return li;
      }));
    }
    for (const bouton of liste.querySelectorAll("button")) {
      if (bouton.dataset.troncon === menu.value) bouton.setAttribute("aria-current", "step");
      else bouton.removeAttribute("aria-current");
    }
  }
  parId("doc-troncons").addEventListener("click", event => {
    const bouton = event.target.closest("button[data-troncon]");
    if (!bouton) return;
    const menu = parId("atlas-local-section");
    menu.value = bouton.dataset.troncon;
    menu.dispatchEvent(new Event("change"));
  });
  document.addEventListener("atlas-repere", actualiserTronconsDocumentaires);
  document.addEventListener("atlas-mode-local", e => {
    reference = e.detail.documentaire;
    presenterTrajet();
  });
  window.revenirAuTrajetPrevu = () => {
    if (reference) window.ouvrirAtlasDetail();
  };
  selectTrajet.addEventListener("change", () => {
    const prochain = selectTrajet.value;
    if (Object.hasOwn(corridors, prochain)) {
      window.revenirAuTrajetPrevu();
      if (portLot.value !== prochain) {
        portLot.value = prochain;
        portLot.dispatchEvent(new Event("change", {bubbles: true}));
      } else reinitialiser();
    } else {
      if (etat === "lecture") mettreEnPause();
      window.ouvrirAtlasDocumentaire(prochain);
    }
  });

  const documentation = parId("atlas-documentation");
  function afficherDocumentation() {
    parId("corridors-documentaires").style.display = documentation.checked ? "inline" : "none";
    parId("atlas-documentation-detail").hidden = !documentation.checked;
    for (const option of document.querySelectorAll("[data-port-documentaire]")) {
      option.hidden = !documentation.checked;
      option.disabled = !documentation.checked;
    }
  }
  documentation.addEventListener("change", afficherDocumentation);
  afficherDocumentation();

  const fenetre = parId("atlas-fenetre");
  const carte = fenetre.querySelector("svg.carte");
  const cadrage = parId("atlas-cadrage");
  const echelles = [1, 1.5, 2, 3, 4];
  let niveau = 0;
  const routes = donneesRoutesCarte;
  const espaceSVG = "http://www.w3.org/2000/svg";
  const reperes = document.createElementNS(espaceSVG, "g");
  reperes.setAttribute("class", "villes-corridor");
  reperes.setAttribute("aria-label", "Points de passage du corridor sélectionné");
  carte.insertBefore(reperes, carte.querySelector(".atlas-lieux"));
  const lieuxExistants = new Set(["kasumbalesa", "dar", "durban", "abidjan"]);
  const grandesVilles = new Set(["kapiri", "lusaka", "harare", "johannesburg", "mpika", "mbeya", "morogoro"]);

  function dessinerReperes(port) {
    const zoom = echelles[niveau];
    const points = new Set(tronconsDepuisDepart(routes, port, departSelectionne()).filter(t => t.mode === "route").flatMap(t => t.points));
    reperes.replaceChildren();
    const etiquettes = [];
    for (const id of points) {
      if (id === departSelectionne() || lieuxExistants.has(id) || (niveau === 0 && !grandesVilles.has(id))) continue;
      const p = routes.points[id];
      const {x, y} = projectionCarte(p.lon, p.lat);
      const lien = document.createElementNS(espaceSVG, "a");
      lien.setAttribute("href", "#details-trajet");
      lien.setAttribute("aria-label", p.nom + " · voir le tronçon");
      lien.setAttribute("transform", "translate(" + x + " " + y + ") scale(" + 1 / zoom + ")");
      lien.dataset.repere = id;
      const titre = document.createElementNS(espaceSVG, "title");
      titre.textContent = p.nom + " · voir le tronçon";
      const cible = document.createElementNS(espaceSVG, "circle");
      cible.setAttribute("r", "5.5");
      const centre = document.createElementNS(espaceSVG, "circle");
      centre.setAttribute("r", p.type === "frontiere" ? "3.3" : "2.6");
      centre.setAttribute("class", "point-ville");
      lien.append(titre, cible, centre);
      // À proximité de plusieurs villes, garder le repère et réserver le nom au zoom suivant.
      const largeur = 7 * p.nom.length + 10;
      const gauche = zoom * x + 6, haut = zoom * y - 16;
      if (niveau > 0 && etiquettes.every(b => haut + 15 < b.haut || haut > b.haut + 15 || gauche + largeur < b.gauche || gauche > b.droite)) {
        const nom = document.createElementNS(espaceSVG, "text");
        nom.setAttribute("x", "6");
        nom.setAttribute("y", "-4");
        nom.textContent = p.nom;
        lien.append(nom);
        etiquettes.push({haut, gauche, droite: gauche + largeur});
      }
      reperes.append(lien);
    }
  }
  reperes.addEventListener("click", e => {
    const lien = e.target.closest("[data-repere]");
    if (!lien || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.ouvrirOutilCarte("details-trajet");
    window.ouvrirAtlasDetail(lien.dataset.repere);
  });
  function mettreAJour(port) {
    actualiserCorridor(port);
    presenterTrajet();
    dessinerReperes(port);
  }
  document.addEventListener("lot-modifie", e => mettreAJour(e.detail.scenario.port_transit));
  mettreAJour(portLot.value);

  // Conserver le centre courant lors du zoom, y compris après un déplacement manuel.
  function cadrer(indice, centre) {
    const avant = carte.getBoundingClientRect();
    const x = centre?.x ?? (fenetre.scrollLeft + fenetre.clientWidth / 2) / avant.width;
    const y = centre?.y ?? (fenetre.scrollTop + fenetre.clientHeight / 2) / avant.height;
    niveau = indice;
    const valeur = echelles[niveau] * 100;
    fenetre.style.setProperty("--largeur-atlas", valeur + "%");
    const apres = carte.getBoundingClientRect();
    fenetre.scrollLeft = x * apres.width - fenetre.clientWidth / 2;
    fenetre.scrollTop = y * apres.height - fenetre.clientHeight / 2;
    parId("atlas-echelle").textContent = valeur + " %";
    parId("atlas-moins").disabled = niveau === 0;
    parId("atlas-plus").disabled = niveau === echelles.length - 1;
    dessinerReperes(portLot.value);
  }
  parId("atlas-moins").addEventListener("click", () => cadrer(niveau - 1));
  parId("atlas-plus").addEventListener("click", () => cadrer(niveau + 1));
  cadrage.addEventListener("change", () => {
    if (cadrage.value === "ensemble") {
      cadrer(0, {x: .5, y: .5});
    } else {
      const point = parId(cadrage.value).getBBox();
      const limites = carte.viewBox.baseVal;
      const x = (point.x + point.width / 2 - limites.x) / limites.width;
      const y = (point.y + point.height / 2 - limites.y) / limites.height;
      cadrer(fenetre.clientWidth < 470 ? 3 : 2, {x, y});
    }
    cadrage.value = "";
    fenetre.focus({preventScroll: true});
  });
})();
