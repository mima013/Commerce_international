// Exécuter depuis la racine avec node --test previsions/test_scenarios.cjs.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");

const lire = chemin => readFileSync(join(__dirname, chemin), "utf8");
const modeles = JSON.parse(lire("modeles/manifeste.json")).fichiers.map(f => JSON.parse(lire("modeles/" + f)));
const lot = Object.freeze(JSON.parse(lire("exemples/cobalt.json")));
const moteur = {};
runInNewContext(lire("web/moteur.js"), moteur);
const {comparerCorridors, predireCascade, predireParEtapes, reviserJalons, ecartJoursCalendaires} = moteur;

function modelesSuivis(visites) {
  return modeles.map(m => ({...m, get interception() {
    visites.push(m.axe);
    return m.interception;
  }}));
}

function decaler(iso, jours) {
  const date = new Date(iso + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + jours);
  return date.toISOString().slice(0, 10);
}

test("les trajets documentaires de Lobito et de Beira restent hors des ports de prévision", () => {
  for (const port_transit of ["Lobito", "Lobito-Abidjan", "Beira", "Beira-Abidjan"]) {
    assert.throws(() => predireCascade(modeles, {...lot, port_transit}), /port/);
  }
});

test("chaque pas exécute un modèle et transmet la valeur révisée sans arrondi", () => {
  const visites = [];
  const intervention = {axe: 4, type: "retard", jours: 3};
  const parcours = predireParEtapes(modelesSuivis(visites), lot, intervention);
  let precedent = null;
  assert.equal(visites.length, 0);
  for (let axe = 1; axe <= 7; axe++) {
    const etape = parcours.next().value;
    assert.deepEqual(visites, Array.from({length: axe}, (_, i) => i + 1));
    assert.equal(etape.entree_amont, precedent);
    if (axe === 4) {
      assert.equal(etape.statut_jalon, "simule");
      assert.equal(etape.prevision, etape.prevision_initiale + 3);
    }
    precedent = etape.prevision;
  }
  assert.equal(parcours.next().done, true);
});

test("le comparateur modifie seulement le port du même lot", () => {
  const {durban, dar} = comparerCorridors(modeles, lot);
  assert.deepEqual(dar, predireCascade(modeles, {...lot, port_transit: "Dar es Salaam"}));
  assert.deepEqual(durban, predireCascade(modeles, {...lot, port_transit: "Durban"}));
  assert.deepEqual(dar.slice(0, 3), durban.slice(0, 3));
  assert.equal(ecartJoursCalendaires("2028-02-28", "2028-03-01"), 2);
  assert.equal(ecartJoursCalendaires("2027-01-01", "2026-12-31"), -1);
});

test("un incident conserve l’initial et recalcule seulement les axes en aval", () => {
  const initial = predireCascade(modeles, lot);
  initial.forEach(Object.freeze);
  Object.freeze(initial);
  for (const axe of [3, 4, 5, 6]) {
    const date = initial[axe - 1].date_estimee;
    for (const intervention of [{axe, type: "retard", jours: 3}, {axe, type: "constat", date: decaler(date, 3)}]) {
      const visites = [];
      const revise = reviserJalons(modelesSuivis(visites), lot, initial, intervention);
      assert.deepEqual(visites, Array.from({length: 7 - axe}, (_, i) => axe + i + 1));
      for (let i = 0; i < axe - 1; i++) assert.strictEqual(revise[i], initial[i]);
      assert.equal(revise[axe - 1].date_initiale, date);
      assert.equal(revise[axe - 1].date_estimee, decaler(date, 3));
      assert.equal(revise[axe - 1].statut_jalon, intervention.type === "constat" ? "constate" : "simule");
      const lecture = Array.from(predireParEtapes(modeles, lot, intervention));
      lecture.forEach((etape, i) => assert.deepEqual(etape, revise[i]));
    }
  }
});

test("un constat respecte le calendrier et peut avancer une prévision", () => {
  const initial = predireCascade(modeles, lot);
  const mini = initial[3].date_estimee;
  const t = {axe: 5, type: "constat", date: mini};
  const revise = reviserJalons(modeles, lot, initial, t);
  assert.equal(revise[4].date_estimee, mini);
  assert.ok(revise[4].prevision >= revise[3].prevision);
  for (const date of [decaler(mini, -1), "2026-02-30", "", "0000-01-01"]) {
    assert.throws(() => reviserJalons(modeles, lot, initial, {...t, date}));
  }
  for (const jours of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => reviserJalons(modeles, lot, initial, {axe: 3, type: "retard", jours}));
  }
  assert.throws(() => reviserJalons(modeles, lot, initial, {axe: 7, type: "retard", jours: 3}));
});
