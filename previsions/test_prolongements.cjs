// Exécuter avec node --test previsions/test_prolongements.cjs.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");

const lire = nom => readFileSync(join(__dirname, nom), "utf8");
const page = lire("../carte.html");
function bloc(id) {
  const balise = page.match(new RegExp('<script\\b[^>]*\\bid="' + id + '"[^>]*>([\\s\\S]*?)<\\/script>'));
  assert.ok(balise, "Données manquantes dans la page distribuée : " + id);
  return balise[1];
}

const routes = JSON.parse(bloc("routes-detail"));
const exportations = JSON.parse(bloc("donnees-exportations"));
const partenaires = Object.keys(exportations.partners);
const escales = JSON.parse(bloc("escales-monde")).destinations;
const contexte = {window:{}, donneesRoutesCarte:routes, parId:id => ({textContent:bloc(id)})};
runInNewContext(lire("web/itineraires.js"), contexte);
runInNewContext(lire("web/prolongements.js"), contexte);
const ports = Object.keys(routes.corridors);
const origines = ["lubumbashi", "likasi", "kolwezi"];

function suite(iso3, port, origine = "lubumbashi", portSeulement = false) {
  return contexte.window.prolongementLot({
    iso3, nom:exportations.partners[iso3] || iso3, port, origine, portSeulement
  });
}

function terminal(port, origine) {
  if (!port) return origine;
  return contexte.tronconsDepuisDepart(routes, port, origine)
    .filter(section => section.mode !== "mer").at(-1).points.at(-1);
}

function verifierCoordonnees(coord, point, message) {
  assert.ok(point, message + " · repère manquant");
  assert.ok(Number.isFinite(coord[0]) && Number.isFinite(coord[1]), message);
  assert.ok(Math.abs(coord[0] - point.lon) + Math.abs(coord[1] - point.lat) < 1e-5, message);
}

function nomsReperes(resultat) {
  return resultat.sections.flatMap(s => s.points.map(id => (resultat.points[id] || routes.points[id]).nom));
}

test("chaque destination déclarée et Abidjan offrent une suite cohérente pour les six ports et sans port", () => {
  assert.deepEqual(Object.keys(escales).sort(), [...partenaires,"CIV"].sort());
  assert.deepEqual([...ports].sort(), ["Beira","Dar es Salaam","Durban","Lobito","Nacala","Walvis Bay"]);
  for (const iso3 of Object.keys(escales)) {
    for (const port of [null, ...ports]) {
      for (const origine of origines) {
        const resultat = suite(iso3,port,origine);
        const cas = [iso3,port || "sans port",origine].join(" / ");
        assert.ok(resultat.destination?.nom, cas);
        assert.ok(resultat.sections.length > 0, cas);
        assert.equal(new Set(resultat.sections.map(s => s.id)).size, resultat.sections.length, cas);
        let precedent = terminal(port,origine);
        for (const s of resultat.sections) {
          assert.ok(s.nom && s.mode && s.points.length && s.geometrie.length, cas + " / " + s.id);
          for (const id of s.points) assert.ok(resultat.points[id] || routes.points[id], cas + " / " + id);
          if (!resultat.indisponible) assert.equal(s.points[0], precedent, cas + " / " + s.id);
          verifierCoordonnees(s.geometrie[0], resultat.points[s.points[0]] || routes.points[s.points[0]], cas);
          precedent = s.points.at(-1);
          verifierCoordonnees(s.geometrie.at(-1), resultat.points[precedent] || routes.points[precedent], cas);
        }
        if (!resultat.indisponible) {
          const fin = resultat.points[precedent] || routes.points[precedent];
          verifierCoordonnees(resultat.geometrie.at(-1), resultat.destination, cas);
          assert.equal(fin.nom, resultat.destination.nom, cas);
          verifierCoordonnees(resultat.geometrie[0], routes.points[terminal(port,origine)], cas);
        }
      }
    }
  }
});

test("la Chine via Dar es Salaam dessert Malacca puis le chenal du terminal de Yangshan", () => {
  const resultat = suite("CHN","Dar es Salaam");
  const reperes = nomsReperes(resultat);
  const malacca = reperes.indexOf("Détroit de Malacca");
  assert.ok(malacca > 0);
  const mer = reperes.indexOf("Mer de Chine méridionale");
  const chenal = reperes.findIndex(n => n.includes("secteur Y3"));
  assert.ok(malacca < mer && mer < chenal);
  assert.match(reperes.at(-1), /Shanghai.*Yangshan/);
  assert.ok(resultat.sections.some(s => s.geometrie.length > 5 && s.mode === "mer"));
});

test("à Yangshan, la dernière approche rejoint la façade du quai depuis la mer", () => {
  const derniere = suite("CHN","Dar es Salaam").sections.at(-1);
  const arrivee = derniere.geometrie.at(-1);
  const fond = JSON.parse(bloc("yangshan-geographie"));
  const anneaux = fond.terres.flatMap(t => t.geometry.coordinates);
  const auQuai = ([lon,lat]) => lon === arrivee[0] && lat === arrivee[1];
  assert.ok(anneaux.some(anneau => anneau.some(auQuai)), "Le quai doit toucher le littoral embarqué");
  assert.ok(derniere.geometrie.length > 2, "L’approche doit contourner les îles");
  const orientation = (a,b,p) => (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]);
  for (let i = 1; i < derniere.geometrie.length; i++) {
    const a = derniere.geometrie[i-1], b = derniere.geometrie[i];
    for (const anneau of anneaux) {
      for (let j = 1; j < anneau.length; j++) {
        const c = anneau[j-1], d = anneau[j];
        const traverse = orientation(a,b,c)*orientation(a,b,d) < 0 && orientation(c,d,a)*orientation(c,d,b) < 0;
        assert.ok(!traverse, "Le navire traverse une côte avant d’arriver à Yangshan");
      }
    }
  }
});

test("l’arrivée américaine suit Ambrose, les Narrows, Kill Van Kull et Newark jusqu’à Port Elizabeth", () => {
  const resultat = suite("USA","Lobito");
  const reperes = nomsReperes(resultat);
  let precedent = -1;
  for (const lieu of ["Chenal Ambrose","Détroit des Narrows","Kill Van Kull","Baie de Newark","Port Elizabeth"]) {
    const index = reperes.findIndex((n, rang) => rang > precedent && n.includes(lieu));
    assert.ok(index > precedent, lieu);
    precedent = index;
  }
  assert.match(resultat.destination.nom,/Port Elizabeth/);
});

test("le scénario suisse poursuit le trajet après Rotterdam par rail jusqu’à Bâle", () => {
  const resultat = suite("CHE","Beira");
  const premiere = resultat.sections.findIndex(s => s.mode === "rail");
  assert.ok(premiere > 0);
  const rail = resultat.sections.slice(premiere);
  assert.ok(rail.every(s => s.mode === "rail"));
  assert.match(resultat.points[rail[0].points[0]].nom,/Rotterdam/);
  assert.ok(nomsReperes(resultat).some(n => n.includes("Duisburg") || n.includes("Duisbourg")));
  assert.equal(resultat.destination.nom,"Bâle");
});

test("Beira et Lobito prolongent les véritables tronçons du dossier d’Abidjan", () => {
  for (const [port,premier] of [["Beira","beira-transbordement"],["Lobito","lobito-sortie-baie"]]) {
    const resultat = suite("CIV",port,"kolwezi");
    const natifs = routes.prolongements[port];
    assert.equal(resultat.sections[0].id,premier);
    assert.deepEqual(Array.from(resultat.sections,s => s.id), natifs.map(s => s.id));
    for (let i=0; i<natifs.length; i++) {
      assert.deepEqual(resultat.sections[i].geometrie,natifs[i].geometrie);
    }
    assert.equal(resultat.sections.at(-1).id,"vridi-abidjan");
    assert.equal(resultat.sections.at(-1).points.at(-1),"abidjan");
  }
});

test("l’île Heard affiche ses repères sans simuler une traversée commerciale", () => {
  for (const port of [null,...ports]) {
    const resultat = suite("HMD",port);
    assert.equal(resultat.indisponible,true);
    assert.equal(resultat.geometrie.length,0);
    assert.ok(resultat.sections.every(s => s.mode === "repere" && s.geometrie.length === 1));
    assert.ok(nomsReperes(resultat).some(n => n.includes("Atlas Cove")));
    assert.match(resultat.motif,/portuaire|acheminement/);
  }
});

test("la Zambie rejoint Ndola par terre sans créer une dernière section Ndola–Ndola", () => {
  for (const port of [null,...ports]) {
    for (const origine of origines) {
      const resultat = suite("ZMB",port,origine);
      const cas = origine + " / " + (port || "sans port");
      assert.equal(resultat.sections.at(-1).points.at(-1),"ndola",cas);
      assert.equal(resultat.destination.nom,"Ndola",cas);
      for (const s of resultat.sections) {
        assert.ok(["route","terre","rail"].includes(s.mode),cas);
        assert.notEqual(s.points[0],s.points.at(-1),cas + " / " + s.id);
        assert.ok(s.geometrie.length >= 2,cas + " / " + s.id);
      }
    }
  }
});

test("l’arrêt au port conserve le terminal sélectionné sans construire de prolongement", () => {
  for (const port of ports) {
    const resultat = suite("PORT",port,"likasi",true);
    assert.equal(resultat.sections.length,0);
    assert.equal(resultat.geometrie.length,1);
    assert.equal(resultat.destination,routes.points[terminal(port,"likasi")]);
  }
});
