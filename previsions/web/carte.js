// Les positions reprennent le schéma du dossier. Les durées de lecture sont en millisecondes.
const origineCarte = {x: 860, y: 392};
const douaneAbidjan = {x: 258, y: 386};
const batiments = [...document.querySelectorAll(".lieu")];
const vehicules = [...document.querySelectorAll("[data-veh]")];
const cargo = document.getElementById("cargo");
const courrier = document.getElementById("courrier");

function geometrie(id) {
  const chemin = document.getElementById(id);
  return {chemin, longueur: chemin.getTotalLength(), trace: document.getElementById("trace-" + id)};
}

function tracerCorridor(port) {
  const corridor = port === "Durban" ? "durban" : "dar";
  for (const g of document.querySelectorAll("[data-corridor]")) {
    g.style.display = g.dataset.corridor === corridor ? "" : "none";
  }
  for (const trait of document.querySelectorAll(".effectue")) trait.style.visibility = "hidden";
  for (const lieu of batiments) {
    const portInactif = ["durban", "dar"].includes(lieu.dataset.lieu) && lieu.dataset.lieu !== corridor;
    lieu.classList.toggle("secondaire", portInactif);
  }
  document.getElementById("desc-carte").textContent =
    "Corridor sélectionné de Lubumbashi à Abidjan via " + port + ". Les bâtiments ouvrent le dossier de leur axe.";
  const etapes = [
    {lieu: "Usine de Lubumbashi · RDC", reperes: ["usine"], vehicule: "crate", duree: 3400},
    {lieu: "Lubumbashi · Exportateur et banque", reperes: ["usine", "banque"], vehicule: "crate",
      document: geometrie("contrat-doc"), duree: 3600},
    {lieu: "Lubumbashi → Kasumbalesa", reperes: ["kasumbalesa"], vehicule: "truck",
      piste: geometrie("sortie-rdc"), duree: 3800},
    {lieu: "Kasumbalesa → " + port, reperes: ["gare", corridor], vehicule: "train",
      piste: geometrie("terre-" + corridor), duree: 4700},
    {lieu: port + " → Port d’Abidjan", reperes: [corridor, "abidjan"], vehicule: "ship",
      piste: geometrie("mer-" + corridor), duree: 6000},
    {lieu: "Abidjan · Port et douane ivoirienne", reperes: ["douane"], vehicule: "truck",
      piste: geometrie("douane-ci"), duree: 3600},
    {lieu: "Abidjan · Règlement de l’acheteur", reperes: ["acheteur"], vehicule: "crate", position: douaneAbidjan,
      document: geometrie("paiement-doc"), duree: 3600}
  ];
  for (const {piste} of etapes) {
    if (piste) piste.trace.style.strokeDasharray = String(piste.longueur);
  }
  return etapes;
}

function choisirEtapeCarte(etape) {
  for (const lieu of batiments) lieu.classList.toggle("actuel", etape.reperes.includes(lieu.dataset.lieu));
  for (const v of vehicules) v.style.display = v.dataset.veh === etape.vehicule ? "inline" : "none";
  courrier.setAttribute("visibility", etape.document ? "visible" : "hidden");
}

function placer(objet, point, sens = 1) {
  objet.setAttribute("transform", "translate(" + point.x.toFixed(2) + " " + point.y.toFixed(2) + ") scale(" + sens + " 1)");
}

function avancerSurCarte(etape, fraction) {
  const piste = etape.piste;
  if (piste) {
    const position = piste.longueur * fraction;
    const point = piste.chemin.getPointAtLength(position);
    const avant = piste.chemin.getPointAtLength(Math.max(0, position - 1));
    const apres = piste.chemin.getPointAtLength(Math.min(piste.longueur, position + 1));
    const versLaDroite = apres.x >= avant.x;
    const sens = versLaDroite === (etape.vehicule !== "train") ? 1 : -1;
    placer(cargo, point, sens);
    piste.trace.style.strokeDashoffset = String(piste.longueur - position);
    piste.trace.style.visibility = fraction > 0 ? "visible" : "hidden";
  } else {
    placer(cargo, etape.position || origineCarte);
  }
  if (etape.document) {
    const {chemin, longueur} = etape.document;
    placer(courrier, chemin.getPointAtLength(longueur * fraction));
  }
}
