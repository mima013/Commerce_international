// Exécuter avec node --test previsions/test_itineraires.cjs.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");

const lire = chemin => readFileSync(join(__dirname, chemin), "utf8");
const page = lire("../carte.html");
const donneesAtlas = JSON.parse(page.match(/<script\b[^>]*\bid="routes-detail"[^>]*>([\s\S]*?)<\/script>/)[1]);
const fonctions = {};
runInNewContext(lire("web/itineraires.js"), fonctions);

test("chaque départ suit un trajet continu jusqu'à la destination du corridor choisi", () => {
  const arrivees = {Durban: "abidjan", "Dar es Salaam": "abidjan", Beira: "beira", Lobito: "lobito"};
  const avant = JSON.stringify(donneesAtlas);
  for (const depart of ["lubumbashi", "likasi", "kolwezi"]) {
    for (const [port, arrivee] of Object.entries(arrivees)) {
      const parcours = fonctions.tronconsDepuisDepart(donneesAtlas, port, depart);
      const nom = depart + " via " + port;
      assert.equal(parcours[0].points[0], depart, nom);
      assert.equal(parcours.at(-1).points.at(-1), arrivee, nom);
      const point = donneesAtlas.points[depart];
      const [lon, lat] = parcours[0].geometrie[0];
      assert.ok(Math.hypot(lon - point.lon, lat - point.lat) < .05, nom + " démarre près du repère");
      for (let i = 1; i < parcours.length; i++) {
        const precedent = parcours[i - 1], suivant = parcours[i];
        assert.equal(precedent.points.at(-1), suivant.points[0], nom + " · " + suivant.id);
        const [x, y] = precedent.geometrie.at(-1);
        const [u, v] = suivant.geometrie[0];
        assert.ok(Math.hypot(x - u, y - v) < .006, nom + " · raccord à " + suivant.id);
      }
      if (arrivee === "abidjan") {
        const mer = parcours.find(s => s.mode === "mer");
        assert.equal(mer.points[0], port === "Durban" ? "durban" : "dar", nom);
      }
    }
  }
  assert.equal(JSON.stringify(donneesAtlas), avant, "changer de trajet doit préserver les données communes");
});

test("vers Lobito, un départ de Likasi ou Kolwezi ne revient pas à Lubumbashi", () => {
  for (const depart of ["likasi", "kolwezi"]) {
    const parcours = fonctions.tronconsDepuisDepart(donneesAtlas, "Lobito", depart);
    const passages = parcours.flatMap(s => s.points);
    assert.ok(!passages.includes("lubumbashi"));
    assert.ok(passages.includes("kolwezi"));
    if (depart === "kolwezi") assert.ok(!passages.includes("likasi"));
  }
});

// Les deux vues consomment la même position. Seuls le dessin SVG et le rendu de l’atlas sont remplacés.
function ouvrirCarte() {
  const elements = new Map();
  function noeud(id) {
    if (!elements.has(id)) {
      const attributs = new Map();
      elements.set(id, {
        style: {}, getAttribute: k => attributs.get(k), setAttribute: (k, v) => attributs.set(k, String(v)),
        querySelector: noeud, querySelectorAll: selecteur => selecteur === "circle" ? [noeud("point-depart")] : [],
        getTotalLength: () => 1
      });
    }
    return elements.get(id);
  }
  noeud("routes-detail").textContent = JSON.stringify(donneesAtlas);
  noeud("atlas-depart").value = "lubumbashi";
  const carte = {
    window: {},
    document: {getElementById: noeud, querySelector: noeud}
  };
  runInNewContext(lire("web/itineraires.js"), carte);
  runInNewContext(lire("web/carte.js"), carte);
  return carte;
}

test("changer puis rétablir le départ déplace le lot et le premier tracé de la vue générale", () => {
  const carte = ouvrirCarte();
  const id = carte.document.getElementById;
  for (const [cle, port] of [["kolwezi", "Durban"], ["likasi", "Dar es Salaam"], ["lubumbashi", "Durban"]]) {
    id("atlas-depart").value = cle;
    const etapes = carte.tracerCorridor(port);
    const ville = donneesAtlas.points[cle];
    const x = 199 + 13 * ville.lon, y = 164 - 10 * ville.lat;
    carte.avancerSurCarte(etapes[0], 0);
    assert.ok(etapes[0].lieu.includes(ville.nom));
    assert.equal(id("cargo").getAttribute("transform"), `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(1 1)`);
    const trace = id("sortie-rdc").getAttribute("d").match(/^M\s*([\d.]+)[ ,]+([\d.]+)/);
    assert.ok(Math.hypot(Number(trace[1]) - x, Number(trace[2]) - y) < .1, ville.nom);
    assert.ok(etapes[3].lieu.includes(port));
  }
});

test("chaque passage terrestre ou maritime a un temps de lecture visible à vitesse normale", () => {
  const carte = ouvrirCarte();
  for (const [port, troncons] of Object.entries(donneesAtlas.corridors)) {
    const horloge = carte.chronologieTroncons(troncons, donneesAtlas.points);
    assert.ok(horloge.duree > 0 && horloge.longueur > 0, port);
    assert.equal(carte.fractionParcourue(horloge, -1), 0);
    assert.equal(carte.fractionParcourue(horloge, horloge.duree + 1), 1);
    for (let i = 1; i < horloge.passages.length; i++) {
      const avant = horloge.passages[i - 1], apres = horloge.passages[i];
      assert.ok(apres.fin - avant.fin >= 2000, port + " · passage " + i);
      const avance = carte.fractionParcourue(horloge, (avant.fin + apres.fin) / 2);
      assert.ok(avance > avant.distance / horloge.longueur && avance < apres.distance / horloge.longueur);
    }
  }
});

test("la vue générale et le détail du trajet montrent ensemble l'approche de Vridi", () => {
  const carte = ouvrirCarte();
  const mer = donneesAtlas.corridors["Dar es Salaam"].filter(t => t.mode === "mer");
  const horloge = carte.chronologieTroncons(mer, donneesAtlas.points);
  const dernier = horloge.passages.at(-2);
  const instant = (dernier.fin + horloge.duree) / 2;
  const fraction = carte.fractionParcourue(horloge, instant);
  let detail;
  carte.window.positionAtlasDetail = (axe, avance) => { detail = {axe, avance}; };
  const trace = {style: {}};
  const chemin = {getPointAtLength: distance => ({x: distance, y: 0})};
  carte.avancerSurCarte({
    axe: 5, duree: horloge.duree, chronologie: horloge,
    piste: {chemin, trace, longueur: horloge.longueur}
  }, instant / horloge.duree);
  assert.equal(detail.axe, 5);
  assert.ok(Math.abs(detail.avance - fraction) < 1e-10);
  assert.ok(Math.abs(1 - Number(trace.style.strokeDashoffset) / horloge.longueur - detail.avance) < 1e-10);
});
