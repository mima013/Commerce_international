// L’atlas et les modèles restent locaux. Le plan OSM se charge uniquement à son ouverture.
(() => {
  const section = document.getElementById("plan-rues");
  const bouton = document.getElementById("rues-ouvrir");
  const lien = document.getElementById("rues-lien");
  const panneau = document.getElementById("rues-panneau");
  const fenetre = document.getElementById("rues-fenetre");
  const legende = document.getElementById("rues-repere");
  let repere = null;

  function fermer() {
    fenetre.replaceChildren();
    panneau.hidden = true;
    bouton.setAttribute("aria-expanded", "false");
    if (repere) bouton.textContent = "Voir les rues · " + repere.nom;
  }

  function montrerRepere(point) {
    const valable = point && point.type !== "mer" && point.nom &&
      Number.isFinite(point.lat) && Math.abs(point.lat) < 85 &&
      Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
    if (valable && repere && point.nom === repere.nom && point.lat === repere.lat && point.lon === repere.lon) return;
    repere = valable ? point : null;
    fermer();
    section.hidden = !repere;
    if (!repere) {
      lien.removeAttribute("href");
      return;
    }
    const carte = new URL("https://www.openstreetmap.org/");
    carte.search = new URLSearchParams({mlat: point.lat, mlon: point.lon});
    carte.hash = "map=15/" + point.lat + "/" + point.lon;
    lien.href = carte.href;
    lien.setAttribute("aria-label", "Ouvrir " + point.nom + " dans OpenStreetMap, nouvel onglet");
    legende.textContent = "Ce plan en ligne situe « " + point.nom + " ». Déplace-le ou zoome pour explorer les voies autour du marqueur.";
  }

  bouton.addEventListener("click", () => {
    if (!panneau.hidden || !repere) {
      fermer();
      return;
    }
    const {lat, lon, nom} = repere;
    const demiHauteur = .009;
    const demiLargeur = .016 / Math.cos(lat * Math.PI / 180);
    const limites = [lon - demiLargeur, lat - demiHauteur, lon + demiLargeur, lat + demiHauteur];
    const carte = new URL("https://www.openstreetmap.org/export/embed.html");
    carte.search = new URLSearchParams({
      bbox: limites.map(n => n.toFixed(5)).join(","),
      layer: "mapnik",
      marker: lat + "," + lon
    });
    const cadre = document.createElement("iframe");
    cadre.title = "Plan interactif des rues autour de " + nom;
    cadre.src = carte.href;
    fenetre.replaceChildren(cadre);
    panneau.hidden = false;
    bouton.setAttribute("aria-expanded", "true");
    bouton.textContent = "Fermer le plan des rues · " + nom;
  });
  document.addEventListener("atlas-repere", e => montrerRepere(e.detail));
})();
