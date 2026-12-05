// La vue internationale utilise le même carnet, les mêmes fonds locaux et le même
// plan des rues que le dossier vers Abidjan. La dernière liaison vient de la carte mondiale.
(() => {
  const hote = parId("detail-monde");
  const carnet = window.carnetInternational;
  const fond = JSON.parse(parId("monde-exportations").textContent);
  let contexte = null;
  let cle = null;

  function preparer(choix, liaison) {
    const routes = donneesRoutesCarte;
    const terrestres = choix.port
      ? tronconsDepuisDepart(routes, choix.port, choix.origine).filter(t => t.mode !== "mer")
      : [];
    const depart = terrestres.at(-1)?.points.at(-1) || choix.origine;
    const fin = choix.pointArrivee ? "abidjan" : "partenaire-" + choix.iso3;
    const [lon, lat] = liaison.at(-1);
    const precision = choix.pointArrivee
      ? "La liaison schématique relie le transit au port d’Abidjan choisi pour ce scénario. Les escales et la route du navire restent inconnues."
      : "Cette liaison schématique relie le départ au pays partenaire déclaré. Le lieu de livraison, les escales et le parcours international précis restent inconnus.";
    const origine = routes.points[choix.origine];
    const locaux = terrestres.length ? terrestres : [{
      id:"depart-" + choix.origine, nom:"Départ à " + origine.nom, mode:"depart", axe:1,
      points:[choix.origine], geometrie:[[origine.lon, origine.lat]], route:"Point de départ du lot",
      precision:"Choisis un port de transit pour suivre les tronçons terrestres avant la liaison internationale."
    }];
    const sections = [...locaux, {
      id:"destination-" + choix.iso3, nom:routes.points[depart].nom + " → " + choix.nom,
      mode:"commerce", route:"Liaison schématique", axe:5, points:[depart, fin], geometrie:liaison, precision
    }];
    const points = choix.pointArrivee ? routes.points : {...routes.points, [fin]:{
      nom:choix.nom, pays:"", lon, lat, type:"partenaire",
      detail:"Le repère situe le pays ou territoire partenaire. Son emplacement est indicatif."
    }};
    return {choix, sections, points, fond};
  }

  function synchroniser(e) {
    const {choix, liaison, axe = 0, fraction = 0} = e.detail;
    if (!choix) {
      contexte = null;
      cle = null;
      carnet.fermer();
      return;
    }
    if (hote.hidden) {
      carnet.suspendre();
      return;
    }
    const signature = [choix.origine, choix.port, choix.iso3, choix.metal].join("/");
    if (cle !== signature) {
      if (!liaison?.length) return;
      contexte = preparer(choix, liaison);
      cle = signature;
    }
    carnet.ouvrir(hote, contexte);
    carnet.avancer(axe, mouvementReduit.matches ? 1 : fraction);
  }
  document.addEventListener("voyage-monde-vue", synchroniser);
  document.addEventListener("voyage-monde-axe", synchroniser);
  document.addEventListener("voyage-monde-progression", e => {
    if (contexte && !hote.hidden) carnet.avancer(e.detail.axe, mouvementReduit.matches ? 1 : e.detail.fraction);
  });
})();
