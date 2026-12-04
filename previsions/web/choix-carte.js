// Les deux corridors de prévision sont pilotés par le même champ que le formulaire du lot.
(() => {
  const portLot = formulaire.elements.port_transit;
  const boutonsPort = document.querySelectorAll("[data-port-carte]");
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
    for (const bouton of boutonsPort) {
      bouton.setAttribute("aria-pressed", String(bouton.dataset.portCarte === port));
    }
    parId("atlas-port").textContent = port;
    parId("atlas-pays-port").textContent = corridor.pays;
    parId("atlas-villes-terre").textContent = corridor.terre;
    parId("atlas-passage-mer").textContent = corridor.mer;
  }
  for (const bouton of boutonsPort) {
    bouton.addEventListener("click", () => {
      if (portLot.value === bouton.dataset.portCarte) return;
      portLot.value = bouton.dataset.portCarte;
      portLot.dispatchEvent(new Event("change", {bubbles: true}));
    });
  }

  const documentation = parId("atlas-documentation");
  const liaisons = parId("atlas-liaisons-documentaires");
  const retourLot = parId("atlas-revenir-lot");
  const boutonsReference = [...liaisons.querySelectorAll("[data-detail-documentaire]")];
  for (const bouton of boutonsReference) {
    bouton.addEventListener("click", () => window.ouvrirAtlasDocumentaire(bouton.dataset.detailDocumentaire));
  }
  retourLot.addEventListener("click", () => window.ouvrirAtlasDetail());
  document.addEventListener("atlas-mode-local", e => {
    const reference = e.detail.documentaire;
    parId("atlas-vitesse-label").hidden = Boolean(reference);
    for (const bouton of boutonsReference) bouton.setAttribute("aria-pressed", String(reference === bouton.dataset.detailDocumentaire));
    retourLot.hidden = !reference;
  });
  function afficherDocumentation() {
    parId("corridors-documentaires").style.display = documentation.checked ? "inline" : "none";
    parId("atlas-documentation-detail").hidden = !documentation.checked;
    liaisons.hidden = !documentation.checked;
    if (!documentation.checked && !retourLot.hidden) window.ouvrirAtlasDetail();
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
  const routes = JSON.parse(parId("routes-detail").textContent);
  const espaceSVG = "http://www.w3.org/2000/svg";
  const reperes = document.createElementNS(espaceSVG, "g");
  reperes.setAttribute("class", "villes-corridor");
  reperes.setAttribute("aria-label", "Points de passage du corridor sélectionné");
  carte.insertBefore(reperes, carte.querySelector(".atlas-lieux"));
  const lieuxExistants = new Set(["lubumbashi", "kasumbalesa", "dar", "durban", "abidjan"]);
  const grandesVilles = new Set(["kapiri", "lusaka", "harare", "johannesburg", "mpika", "mbeya", "morogoro"]);

  function dessinerReperes(port) {
    const zoom = echelles[niveau];
    const points = new Set(routes.corridors[port].filter(t => t.mode === "route").flatMap(t => t.points));
    reperes.replaceChildren();
    const etiquettes = [];
    for (const id of points) {
      if (lieuxExistants.has(id) || (niveau === 0 && !grandesVilles.has(id))) continue;
      const p = routes.points[id];
      const x = 199 + 13 * p.lon;
      const y = 164 - 10 * p.lat;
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
