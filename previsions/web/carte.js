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

const donneesRoutesCarte = JSON.parse(document.getElementById("routes-detail").textContent);
const selecteurDepart = document.getElementById("atlas-depart");
function departSelectionne() {
  return selecteurDepart.value;
}

function projectionCarte(lon, lat) {
  return {x: 199 + 13 * lon, y: 164 - 10 * lat};
}
function cheminDesTroncons(troncons) {
  const positions = troncons.flatMap((s, i) => i ? s.geometrie.slice(1) : s.geometrie);
  return positions.map(([lon, lat], i) => {
    const {x, y} = projectionCarte(lon, lat);
    return (i ? "L" : "M") + x.toFixed(3) + " " + y.toFixed(3);
  }).join(" ");
}

let dernierDepartTrace;
function placerDepartCarte(depart, troncons) {
  if (depart === dernierDepartTrace) return;
  dernierDepartTrace = depart;
  const ville = donneesRoutesCarte.points[depart];
  const {x, y} = projectionCarte(ville.lon, ville.lat);
  const repere = carte.querySelector('[data-lieu="usine"]');
  repere.querySelector("title").textContent = "Départ du lot à " + ville.nom + ", RDC";
  repere.querySelector(".ville").textContent = ville.nom;
  repere.querySelector(".etiquette-depart").setAttribute("transform", "translate(" + (x - 556.2) + " " + (y - 280.6) + ")");
  for (const marque of repere.querySelectorAll("circle")) {
    marque.setAttribute("cx", x);
    marque.setAttribute("cy", y);
  }
  document.getElementById("sortie-rdc").setAttribute("d", cheminDesTroncons(troncons.filter(s => s.axe === 3)));
  document.getElementById("contrat-doc").setAttribute("d", "M" + x + " " + (y - 8) + " q-6 -16 -21 -23");
  const liaisonLobito = document.getElementById("documentaire-lobito");
  const tronconsLobito = tronconsDepuisDepart(donneesRoutesCarte, "Lobito", depart);
  liaisonLobito.setAttribute("d", cheminDesTroncons(tronconsLobito));
  const passages = new Set(tronconsLobito.flatMap(s => s.points));
  liaisonLobito.querySelector("title").textContent = [...passages].map(cle => donneesRoutesCarte.points[cle].nom).join(" → ");
  document.querySelector("#corridors-documentaires desc").textContent =
    "Depuis " + ville.nom + ", la liaison occidentale rejoint Lobito via le réseau ferroviaire. " +
    "Le trajet vers Beira suit le corridor de Durban jusqu’à Harare puis bifurque vers Mutare et Machipanda. " +
    "Les deux prolongements maritimes indicatifs rejoignent Abidjan par le canal de Vridi.";
  document.getElementById("titre-carte").textContent = "Corridors commerciaux de " + ville.nom + " à Abidjan";
  document.querySelector("figure.atlas").setAttribute("aria-label", "Carte des corridors de " + ville.nom + " à Abidjan");
  document.querySelector('#atlas-cadrage option[value="point-depart"]').textContent = "Départ · " + ville.nom;
}

const arriveeCarte = pointCarte("point-abidjan");

function geometrie(id) {
  const chemin = document.getElementById(id);
  return {chemin, longueur: chemin.getTotalLength(), trace: document.getElementById("trace-" + id)};
}

// Même projection que le SVG pour synchroniser le tracé d’ensemble et le point du plan local.
function distanceLecture(a, b) {
  return Math.hypot(13 * (b[0] - a[0]), 10 * (b[1] - a[1]));
}

function mesurerTroncon(troncon, points) {
  const coordonnees = cle => [points[cle].lon, points[cle].lat];
  const coords = troncon.geometrie?.length ? troncon.geometrie : troncon.points.map(coordonnees);
  const cumul = [0];
  for (let i = 1; i < coords.length; i++) {
    cumul.push(cumul[i - 1] + distanceLecture(coords[i - 1], coords[i]));
  }
  let precedent = 0;
  const indicesPassage = troncon.points.map((cle, i) => {
    if (i === 0) return 0;
    if (i === troncon.points.length - 1) return coords.length - 1;
    const lieu = coordonnees(cle);
    let meilleur = Infinity;
    for (let j = precedent; j < coords.length; j++) {
      const ecart = distanceLecture(lieu, coords[j]);
      if (ecart < meilleur) { meilleur = ecart; precedent = j; }
    }
    return precedent;
  });
  return {coords, cumul, indicesPassage, passages: indicesPassage.map(i => cumul[i]), longueur: cumul.at(-1)};
}

function chronologieTroncons(troncons, points) {
  let duree = 0, longueur = 0;
  const passages = [{fin: 0, distance: 0}];
  for (const troncon of troncons) {
    const mesures = troncon.passages ? troncon : mesurerTroncon(troncon, points);
    for (let i = 1; i < mesures.passages.length; i++) {
      const distance = mesures.passages[i] - mesures.passages[i - 1];
      if (distance <= 0) continue;
      // Une approche portuaire reste visible même après une longue traversée en mer.
      duree += Math.max(2400, Math.min(10000, 800 * Math.sqrt(distance)));
      longueur += distance;
      passages.push({fin: duree, distance: longueur});
    }
  }
  return {duree, longueur, passages};
}

function fractionParcourue(chronologie, temps) {
  if (temps <= 0) return 0;
  if (temps >= chronologie.duree) return 1;
  const i = chronologie.passages.findIndex(passage => passage.fin >= temps);
  const depart = chronologie.passages[i - 1], arrivee = chronologie.passages[i];
  const avance = (temps - depart.fin) / (arrivee.fin - depart.fin);
  return (depart.distance + avance * (arrivee.distance - depart.distance)) / chronologie.longueur;
}

function tracerCorridor(port) {
  const depart = departSelectionne();
  const ville = donneesRoutesCarte.points[depart].nom;
  const troncons = tronconsDepuisDepart(donneesRoutesCarte, port, depart);
  placerDepartCarte(depart, troncons);
  dossiersCarte.usine.nom = ville + ", départ en RDC";
  const corridor = port === "Durban" ? "durban" : "dar";
  for (const groupe of carte.querySelectorAll(".atlas-routes [data-corridor]")) {
    const actif = groupe.dataset.corridor === corridor;
    groupe.classList.toggle("selectionne", actif);
    // La section commune en Zambie prend le style de l’itinéraire sélectionné.
    if (actif) groupe.parentNode.append(groupe);
  }
  for (const trait of carte.querySelectorAll(".effectue")) trait.style.visibility = "hidden";
  document.getElementById("desc-carte").textContent =
    "Départ à " + ville + " en RDC et arrivée commune à Abidjan en Côte d’Ivoire. " +
    "Le corridor Sud traverse la Zambie, le Zimbabwe et l’Afrique du Sud jusqu’à Durban. " +
    "Le corridor Est traverse la Zambie et la Tanzanie jusqu’à Dar es Salaam. " +
    "Corridor sélectionné via " + port + ". Les lieux ouvrent le dossier de leur étape.";
  const etapes = [
    {lieu: ville + " · Départ du lot en RDC", reperes: ["usine"], vehicule: "crate", duree: 3400},
    {lieu: ville + " · Contrat de l’exportateur", reperes: ["usine"], vehicule: "crate",
      document: geometrie("contrat-doc"), duree: 3600},
    {lieu: ville + " → Kasumbalesa · Frontière RDC–Zambie", reperes: ["kasumbalesa"], vehicule: "truck",
      piste: geometrie("sortie-rdc")},
    {lieu: "Kasumbalesa → " + port, reperes: [corridor], vehicule: "truck",
      piste: geometrie("terre-" + corridor)},
    {lieu: port + " → Port d’Abidjan", reperes: [corridor, "abidjan"], vehicule: "ship",
      piste: geometrie("mer-" + corridor)},
    {lieu: "Port d’Abidjan · Douane ivoirienne", reperes: ["abidjan"], vehicule: "crate",
      position: arriveeCarte, duree: 3600},
    {lieu: "Abidjan · Règlement de l’acheteur", reperes: ["abidjan"], vehicule: "crate",
      position: arriveeCarte, document: geometrie("paiement-doc"), duree: 3600}
  ];
  for (const [i, etape] of etapes.entries()) {
    etape.axe = i + 1;
    if (etape.piste) {
      etape.piste.trace.style.strokeDasharray = String(etape.piste.longueur);
      etape.chronologie = chronologieTroncons(troncons.filter(s => s.axe === etape.axe), donneesRoutesCarte.points);
      etape.duree = etape.chronologie.duree;
    }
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
    fraction = fractionParcourue(etape.chronologie, fraction * etape.duree);
    const position = piste.longueur * fraction;
    const point = piste.chemin.getPointAtLength(position);
    const avant = piste.chemin.getPointAtLength(Math.max(0, position - 1));
    const apres = piste.chemin.getPointAtLength(Math.min(piste.longueur, position + 1));
    placer(cargo, point, apres.x >= avant.x ? 1 : -1);
    piste.trace.style.strokeDashoffset = String(piste.longueur - position);
    piste.trace.style.visibility = fraction > 0 ? "visible" : "hidden";
  } else {
    placer(cargo, etape.position || pointCarte("point-depart"));
  }
  if (etape.document) {
    const {chemin, longueur} = etape.document;
    placer(courrier, chemin.getPointAtLength(longueur * fraction));
  }
  window.positionAtlasDetail?.(etape.axe, fraction);
}
