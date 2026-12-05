// Scénario international. A1–A3 conservent les coefficients de la chaîne d'origine.
function prevoirAxesMonde(modeles, scenario, delais) {
  const x = preparerScenario(scenario);
  const sorties = [];
  let precedent = null;
  for (let axe = 1; axe <= 3; axe++) {
    const r = predireUnAxe(modeles[axe - 1], axe, x, precedent);
    sorties.push({...r, entree_amont: precedent ?? x.masse});
    precedent = r.prevision;
  }
  for (const [i, nom] of ["acheminement", "transit", "douane", "paiement"].entries()) {
    const delai = delais[nom];
    if (delai != null && (!Number.isFinite(delai) || (delai < 0 && nom !== "paiement"))) {
      throw new Error("Délai invalide pour " + nom + ".");
    }
    const valeur = precedent === null || delai == null ? null : precedent + delai;
    if (valeur !== null && (!Number.isFinite(valeur) || valeur < 0)) {
      throw new Error("Le jalon A" + (i + 4) + " précède la date du lot ou dépasse le calendrier.");
    }
    sorties.push({
      axe: i + 4, unite: "j", entree_amont: precedent, prevision: valeur,
      date_estimee: valeur === null ? null : dateDuJalon(x.origine, valeur)
    });
    precedent = valeur;
  }
  return sorties;
}
