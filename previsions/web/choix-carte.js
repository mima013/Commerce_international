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
  document.addEventListener("lot-modifie", e => actualiserCorridor(e.detail.scenario.port_transit));
  actualiserCorridor(portLot.value);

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
