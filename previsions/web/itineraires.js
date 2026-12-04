function estProlongementDocumentaire(trajet) {
  return trajet === "Lobito-Abidjan" || trajet === "Beira-Abidjan";
}

function portDocumentaire(trajet) {
  return estProlongementDocumentaire(trajet) ? trajet.split("-")[0] : trajet;
}

// L'approche en RDC dépend du port. Le prolongement commence au terminus de cette approche.
function tronconsDepuisDepart(routes, port, depart) {
  if (estProlongementDocumentaire(port)) {
    const embarquement = portDocumentaire(port);
    return [...tronconsDepuisDepart(routes, embarquement, depart), ...routes.prolongements[embarquement]];
  }
  const corridor = routes.corridors[port];
  if (depart === "lubumbashi") return corridor;
  const approche = routes.corridors.Lobito[0];
  const versLobito = port === "Lobito";
  const rang = approche.points.indexOf(depart);
  if (rang < 0) throw new Error("Ville de départ absente de la route d’approche.");
  if (versLobito && rang === approche.points.length - 1) return corridor.slice(1);

  const lieu = routes.points[depart];
  const coords = approche.geometrie;
  // Les repères routiers sont alignés sur les sommets du tracé embarqué.
  const index = coords.findIndex(([lon,lat]) => lon === lieu.lon && lat === lieu.lat);
  if (index < 0) throw new Error("Le point de départ est absent du tracé routier.");
  const points = versLobito ? approche.points.slice(rang) : approche.points.slice(0, rang + 1).reverse();
  const geometrie = versLobito ? coords.slice(index) : coords.slice(0, index + 1).reverse();

  function longueur(positions) {
    let total = 0;
    for (let i = 1; i < positions.length; i++) {
      const [x, y] = positions[i], [x0, y0] = positions[i - 1];
      total += Math.hypot((x - x0) * Math.cos((y0 + y) * Math.PI / 360), y - y0);
    }
    return total;
  }
  const suite = versLobito ? corridor.slice(1) : corridor;
  const destination = points[points.length - 1];
  return [{
    ...approche, id: depart + "-" + destination, nom: lieu.nom + " → " + routes.points[destination].nom,
    axe: versLobito ? 4 : 3, points, geometrie,
    precision: versLobito ? approche.precision :
      "Approche indicative. Le tracé routier Lubumbashi–Likasi–Kolwezi est repris en sens inverse jusqu’à Lubumbashi.",
    distance_km: Math.round(approche.distance_km * longueur(geometrie) / longueur(coords))
  }, ...suite];
}
