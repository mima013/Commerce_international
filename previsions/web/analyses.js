(() => {
  const postes = [
    ["redevances_usd", "Redevances en RDC"],
    ["cout_terrestre_usd", "Transport terrestre"],
    ["fret_usd", "Fret maritime"],
    ["assurance_usd", "Assurance"],
    ["droits_taxes_usd", "Droits et taxes en Côte d’Ivoire"]
  ];
  const produits = {cathode_cuivre: "Cathodes de cuivre", hydroxyde_cobalt: "Hydroxyde de cobalt"};
  const dossiers = new Map(paquet.registre.map(lot => [lot.id, lot]));
  const ports = [...new Set(paquet.registre.map(lot => lot.scenario.port_transit))].sort();
  const filtreProduit = parId("couts-produit");
  const choixCouts = parId("couts-perimetre");
  const choixTest = parId("ecarts-expedition");

  function option(valeur, texte) {
    const item = element("option", texte);
    item.value = valeur;
    return item;
  }

  function libelleLot(lot) {
    return [lot.id, produits[lot.scenario.produit] || lot.scenario.produit,
      lot.scenario.port_transit].join(" · ");
  }

  function totaliser(lots) {
    let masse = 0;
    let n = 0;
    const montants = postes.map(() => 0);
    for (const lot of lots) {
      const poids = lot.scenario.masse_nette_t;
      if (!Number.isFinite(poids) || poids <= 0 || !lot.couts ||
          !postes.every(([cle]) => Number.isFinite(lot.couts[cle]) && lot.couts[cle] >= 0)) continue;
      masse += poids;
      n++;
      postes.forEach(([cle], i) => { montants[i] += lot.couts[cle]; });
    }
    return {n, masse, montants, total: montants.reduce((somme, montant) => somme + montant, 0)};
  }

  function lotsParProduit() {
    return paquet.registre.filter(lot => !filtreProduit.value || lot.scenario.produit === filtreProduit.value);
  }

  function mettreAJourPerimetres() {
    const avant = choixCouts.value;
    const lots = lotsParProduit();
    choixCouts.replaceChildren(option("", "Tous les lots"));
    const parPort = element("optgroup");
    parPort.label = "Par corridor";
    for (const port of ports) {
      if (lots.some(lot => lot.scenario.port_transit === port)) {
        parPort.append(option("port/" + port, "Via " + port));
      }
    }
    const parLot = element("optgroup");
    parLot.label = "Par expédition";
    for (const lot of lots) parLot.append(option("lot/" + lot.id, libelleLot(lot)));
    choixCouts.append(parPort, parLot);
    if ([...choixCouts.options].some(o => o.value === avant)) choixCouts.value = avant;
    afficherCouts();
  }

  function ligneMontant(nom, montant, masse, total) {
    const ligne = element("tr");
    const titre = element("th", nom);
    titre.scope = "row";
    ligne.append(titre);
    ligne.insertCell().textContent = nombre(montant, 2);
    ligne.insertCell().textContent = nombre(montant / masse, 2);
    const cellule = ligne.insertCell();
    if (total === 0) {
      cellule.textContent = "—";
    } else {
      const part = 100 * montant / total;
      const jauge = element("span", undefined, "analyse-part");
      jauge.setAttribute("aria-hidden", "true");
      const barre = element("i");
      barre.style.width = part.toFixed(2) + "%";
      jauge.append(barre);
      cellule.append(jauge, document.createTextNode(nombre(part, 1) + " %"));
    }
    return ligne;
  }

  function afficherCouts() {
    const lots = lotsParProduit();
    const cartes = ports.map(port => {
      const selection = lots.filter(lot => lot.scenario.port_transit === port);
      const {n, masse, total} = totaliser(selection);
      const carte = element("div", undefined, "analyse-corridor");
      const cout = n ? nombre(total / masse, 2) + " USD/t" : "Indisponible";
      const quantite = n + " lot" + (n > 1 ? "s" : "") + " sur " + selection.length + " · " + nombre(masse, 2) + " t nettes";
      carte.append(element("b", port), element("strong", cout), element("small", quantite));
      return carte;
    });
    parId("couts-corridors").replaceChildren(...cartes);

    let selection = lots;
    const perimetre = choixCouts.value;
    if (perimetre.startsWith("lot/")) selection = lots.filter(l => l.id === perimetre.slice(4));
    if (perimetre.startsWith("port/")) selection = lots.filter(l => l.scenario.port_transit === perimetre.slice(5));
    const {n, masse, montants, total} = totaliser(selection);
    parId("couts-table").hidden = n === 0;
    if (!n) {
      parId("couts-resume").textContent = "Aucun lot avec une masse nette et cinq montants renseignés dans cette sélection.";
      parId("couts-lignes").replaceChildren();
      parId("couts-total").replaceChildren();
      return;
    }
    const pic = Math.max(...montants);
    const dominants = postes.filter((p, i) => montants[i] === pic).map(p => p[1]).join(" et ");
    const resume = n + " lot" + (n > 1 ? "s" : "") + " · " + nombre(total, 2) + " USD pour " + nombre(masse, 2) + " t nettes.";
    const dominant = total > 0 ? " Poste principal · " + dominants + " (" + nombre(pic / total * 100, 1) + " %)." : "";
    const exclus = selection.length - n;
    const lacunes = exclus ? " Dossiers incomplets écartés · " + exclus + "." : "";
    parId("couts-resume").textContent = resume + dominant + lacunes;
    parId("couts-lignes").replaceChildren(...postes.map(([, nom], i) => ligneMontant(nom, montants[i], masse, total)));
    parId("couts-total").replaceChildren(ligneMontant("Total", total, masse, total));
  }

  function ecartLisible(v, unite) {
    const precision = unite === "t" ? 5 : 2;
    if (v === 0) return "0 " + unite;
    if (Math.abs(v) < 0.5 * 10 ** -precision) return "≈ 0 " + unite;
    return (v > 0 ? "+" : "−") + nombre(Math.abs(v), precision) + " " + unite;
  }

  function celluleValeur(ligne, valeur, unite, dateLot) {
    const cellule = ligne.insertCell();
    if (unite === "j" && dateLot) {
      const date = new Date(dateLot + "T00:00:00Z");
      date.setUTCDate(date.getUTCDate() + Math.round(valeur));
      cellule.append(document.createTextNode(formatDate.format(date)), element("small", "J+" + nombre(valeur, 2)));
    } else {
      cellule.textContent = nombre(valeur, unite === "t" ? 5 : 2) + " " + unite;
    }
  }

  const testsParLot = new Map();
  for (const r of paquet.tests) {
    if (!testsParLot.has(r.id_expedition)) testsParLot.set(r.id_expedition, []);
    testsParLot.get(r.id_expedition).push(r);
  }

  function afficherEcarts() {
    const id = choixTest.value;
    const observations = testsParLot.get(id) || [];
    parId("ecarts-table").hidden = !observations.length;
    const dateLot = dossiers.get(id)?.scenario.date_lot;
    let ecartAmont = 0;
    let plusGrand = null;
    const lignes = observations.map(r => {
      const modele = paquet.modeles[r.axe - 1];
      const ecart = r.predit - r.observe;
      const ligne = element("tr");
      const nom = element("th", "A" + r.axe + " · " + modele.libelle);
      nom.scope = "row";
      ligne.append(nom);
      celluleValeur(ligne, r.predit, r.unite, dateLot);
      celluleValeur(ligne, r.observe, r.unite, dateLot);
      ligne.insertCell().textContent = ecartLisible(ecart, r.unite);
      const duree = ligne.insertCell();
      if (r.unite === "j") {
        const ajout = ecart - ecartAmont;
        ecartAmont = ecart;
        duree.textContent = ecartLisible(ajout, "j");
        if (!plusGrand || Math.abs(ajout) > Math.abs(plusGrand.valeur)) {
          plusGrand = {valeur: ajout, axe: r.axe};
        }
      } else {
        duree.textContent = "Sans objet";
      }
      return ligne;
    });
    parId("ecarts-lignes").replaceChildren(...lignes);
    const paiement = observations.find(r => r.axe === 7);
    if (!paiement || !plusGrand) {
      parId("ecarts-resume").textContent = "Aucun bilan complet de test pour cette sélection.";
      return;
    }
    parId("ecarts-resume").textContent = "Écart au paiement · " + ecartLisible(paiement.predit - paiement.observe, "j") +
      ". Plus grand écart de durée · A" + plusGrand.axe + " " + paquet.modeles[plusGrand.axe - 1].nom +
      " (" + ecartLisible(plusGrand.valeur, "j") + ").";
  }

  const produitsPresents = new Set(paquet.registre.map(l => l.scenario.produit));
  for (const code of produitsPresents) filtreProduit.append(option(code, produits[code] || code));
  parId("couts-origine").textContent = "Historique de " + paquet.registre.length + " " + portee +
    ". Compare les coûts enregistrés pour une tonne nette de produit expédié entre Durban et Dar es Salaam.";
  for (const [id, observations] of testsParLot) {
    observations.sort((a, b) => a.axe - b.axe);
    choixTest.append(option(id, dossiers.has(id) ? libelleLot(dossiers.get(id)) : id));
  }
  parId("ecarts-effectif").textContent = testsParLot.size + " lots de test";
  parId("ecarts-origine").textContent = "Compare les sorties de la chaîne de test aux observations de chaque lot. " +
    "Les modèles d’évaluation ont été ajustés avec les dossiers clôturés avant le " + dateLisible(paquet.validation.coupure) + ".";
  filtreProduit.addEventListener("change", mettreAJourPerimetres);
  choixCouts.addEventListener("change", afficherCouts);
  choixTest.addEventListener("change", afficherEcarts);
  mettreAJourPerimetres();
  afficherEcarts();
})();
