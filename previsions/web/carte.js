// Les routes utilisent le même repère géographique que les frontières du SVG.
const carte = document.getElementById("carte");
const lieuxCarte = [...carte.querySelectorAll(".lieu")];
const vehicules = [...carte.querySelectorAll("[data-veh]")];
const cargo = document.getElementById("cargo");
const courrier = document.getElementById("courrier");

function pointCarte(id) {
  const point = document.getElementById(id);
  return {x: Number(point.getAttribute("cx")), y: Number(point.getAttribute("cy"))};
}

const origineCarte = pointCarte("point-lubumbashi");
const arriveeCarte = pointCarte("point-abidjan");

function geometrie(id) {
  const chemin = document.getElementById(id);
  return {chemin, longueur: chemin.getTotalLength(), trace: document.getElementById("trace-" + id)};
}

function tracerCorridor(port) {
  const corridor = port === "Durban" ? "durban" : "dar";
  for (const groupe of carte.querySelectorAll(".atlas-routes [data-corridor]")) {
    const actif = groupe.dataset.corridor === corridor;
    groupe.classList.toggle("selectionne", actif);
    // La section commune en Zambie prend le style de l’itinéraire sélectionné.
    if (actif) groupe.parentNode.append(groupe);
  }
  for (const trait of carte.querySelectorAll(".effectue")) trait.style.visibility = "hidden";
  document.getElementById("desc-carte").textContent =
    "Départ à Lubumbashi en RDC et arrivée commune à Abidjan en Côte d’Ivoire. " +
    "Le corridor Sud traverse la Zambie, le Zimbabwe et l’Afrique du Sud jusqu’à Durban. " +
    "Le corridor Est traverse la Zambie et la Tanzanie jusqu’à Dar es Salaam. " +
    "Corridor sélectionné via " + port + ". Les lieux ouvrent le dossier de leur étape.";
  const etapes = [
    {lieu: "Usine de Lubumbashi · RDC", reperes: ["usine"], vehicule: "crate", duree: 3400},
    {lieu: "Lubumbashi · Contrat de l’exportateur", reperes: ["usine"], vehicule: "crate",
      document: geometrie("contrat-doc"), duree: 3600},
    {lieu: "Lubumbashi → Kasumbalesa · Frontière RDC–Zambie", reperes: ["kasumbalesa"], vehicule: "truck",
      piste: geometrie("sortie-rdc"), duree: 3800},
    {lieu: "Kasumbalesa → " + port, reperes: [corridor], vehicule: "truck",
      piste: geometrie("terre-" + corridor), duree: 4700},
    {lieu: port + " → Port d’Abidjan", reperes: [corridor, "abidjan"], vehicule: "ship",
      piste: geometrie("mer-" + corridor), duree: 6000},
    {lieu: "Port d’Abidjan · Douane ivoirienne", reperes: ["abidjan"], vehicule: "crate",
      position: arriveeCarte, duree: 3600},
    {lieu: "Abidjan · Règlement de l’acheteur", reperes: ["abidjan"], vehicule: "crate",
      position: arriveeCarte, document: geometrie("paiement-doc"), duree: 3600}
  ];
  for (const [i, etape] of etapes.entries()) {
    etape.axe = i + 1;
    if (etape.piste) etape.piste.trace.style.strokeDasharray = String(etape.piste.longueur);
  }
  return etapes;
}

const dossiersCarte = {
  usine: {axe: 1, nom: "Lubumbashi, départ en RDC"}, kasumbalesa: {axe: 3, nom: "Kasumbalesa, frontière RDC–Zambie"},
  dar: {axe: 4, nom: "Port de Dar es Salaam"}, durban: {axe: 4, nom: "Port de Durban"},
  abidjan: {axe: 5, nom: "Abidjan, arrivée en Côte d’Ivoire"}
};

function choisirEtapeCarte(etape) {
  for (const lieu of lieuxCarte) {
    const actuel = etape.reperes.includes(lieu.dataset.lieu);
    lieu.classList.toggle("actuel", actuel);
    const dossier = dossiersCarte[lieu.dataset.lieu];
    const axe = actuel ? etape.axe : dossier.axe;
    lieu.setAttribute("href", "index.html#axe-" + axe);
    lieu.setAttribute("aria-label", dossier.nom + ". Ouvrir le dossier de l’axe " + axe + " dans un nouvel onglet.");
  }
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
    placer(cargo, point, apres.x >= avant.x ? 1 : -1);
    piste.trace.style.strokeDashoffset = String(piste.longueur - position);
    piste.trace.style.visibility = fraction > 0 ? "visible" : "hidden";
  } else {
    placer(cargo, etape.position || origineCarte);
  }
  if (etape.document) {
    const {chemin, longueur} = etape.document;
    placer(courrier, chemin.getPointAtLength(longueur * fraction));
  }
  window.positionAtlasDetail?.(etape.axe, fraction);
}
