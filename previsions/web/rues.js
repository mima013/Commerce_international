// Tuiles OSM standard, projetées en Web Mercator comme le tracé routier superposé.
(() => {
  const id = nom => document.getElementById(nom);
  const section = id("plan-rues"), bouton = id("rues-ouvrir"), lien = id("rues-lien");
  const panneau = id("rues-panneau"), fenetre = id("rues-fenetre"), tuiles = id("rues-tuiles");
  const marque = id("rues-marque"), trace = id("rues-trace"), etat = id("rues-etat");
  const moins = id("rues-moins"), plus = id("rues-plus");
  const images = new Map(), doigts = new Map();
  const minZoom = 8, maxZoom = 19;
  let repere = null, centre = null, zoom = 15, dessin = null, pincement = null;

  function projeter(lon, lat) {
    const angle = lat * Math.PI / 180;
    return {x: (lon + 180) / 360, y: (1 - Math.asinh(Math.tan(angle)) / Math.PI) / 2};
  }
  function actualiserEtat() {
    if (panneau.hidden) return;
    const erreur = [...images.values()].some(img => img.dataset.erreur);
    etat.textContent = erreur ? "Une partie du fond de rues est indisponible. Le lien « Ouvrir dans OpenStreetMap » donne accès au même repère." : "";
  }
  function afficher() {
    dessin = null;
    if (panneau.hidden || !repere) return;
    const largeur = fenetre.clientWidth, hauteur = fenetre.clientHeight;
    if (!largeur || !hauteur) return;
    const monde = 256 * 2 ** zoom;
    centre.x = Math.min(1 - largeur / (2 * monde), Math.max(largeur / (2 * monde), centre.x));
    centre.y = Math.min(1 - hauteur / (2 * monde), Math.max(hauteur / (2 * monde), centre.y));
    const gauche = centre.x * monde - largeur / 2, haut = centre.y * monde - hauteur / 2;
    const actives = new Set();
    for (let y = Math.floor(haut / 256); y <= Math.floor((haut + hauteur - 1) / 256); y++) {
      for (let x = Math.floor(gauche / 256); x <= Math.floor((gauche + largeur - 1) / 256); x++) {
        const cle = zoom + "/" + x + "/" + y;
        actives.add(cle);
        let img = images.get(cle);
        if (!img) {
          img = new Image();
          img.alt = "";
          img.draggable = false;
          img.referrerPolicy = "strict-origin-when-cross-origin";
          img.onerror = () => {
            img.dataset.erreur = "1";
            img.style.visibility = "hidden";
            if (images.get(cle) === img) actualiserEtat();
          };
          images.set(cle, img);
          tuiles.append(img);
          img.src = "https://tile.openstreetmap.org/" + cle + ".png";
        }
        img.style.transform = "translate(" + Math.round(x * 256 - gauche) + "px," + Math.round(y * 256 - haut) + "px)";
      }
    }
    for (const [cle, img] of images) {
      if (!actives.has(cle)) { img.remove(); images.delete(cle); }
    }
    const point = projeter(repere.lon, repere.lat);
    marque.style.transform = "translate(" + (point.x * monde - gauche) + "px," + (point.y * monde - haut) + "px)";
    trace.setAttribute("viewBox", [gauche / monde, haut / monde, largeur / monde, hauteur / monde].join(" "));
    moins.disabled = zoom <= minZoom;
    plus.disabled = zoom >= maxZoom;
    actualiserEtat();
  }
  function programmer() {
    if (!panneau.hidden && dessin === null) dessin = requestAnimationFrame(afficher);
  }
  function changerZoom(sens) {
    zoom = Math.max(minZoom, Math.min(maxZoom, zoom + sens));
    programmer();
  }
  function recentrer() {
    centre = projeter(repere.lon, repere.lat);
    zoom = 15;
    programmer();
  }
  function fermer() {
    panneau.hidden = true;
    if (dessin !== null) cancelAnimationFrame(dessin);
    dessin = null;
    doigts.clear();
    pincement = null;
    images.clear();
    tuiles.replaceChildren();
    etat.textContent = "";
    bouton.setAttribute("aria-expanded", "false");
    if (repere) bouton.textContent = "Voir les rues · " + repere.nom;
  }
  function montrerRepere(point) {
    const valable = point && point.type !== "mer" && point.nom &&
      Number.isFinite(point.lat) && Math.abs(point.lat) < 85 &&
      Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
    if (valable && repere && point.nom === repere.nom && point.lat === repere.lat && point.lon === repere.lon &&
        point.traceLocale === repere.traceLocale && point.couleurTrace === repere.couleurTrace) return;
    repere = valable ? point : null;
    fermer();
    section.hidden = !repere;
    if (!repere) { lien.removeAttribute("href"); return; }
    const carte = new URL("https://www.openstreetmap.org/");
    carte.search = new URLSearchParams({mlat: point.lat, mlon: point.lon});
    carte.hash = "map=15/" + point.lat + "/" + point.lon;
    lien.href = carte.href;
    lien.setAttribute("aria-label", "Ouvrir " + point.nom + " dans OpenStreetMap, nouvel onglet");
    const route = Array.isArray(point.traceLocale) ? point.traceLocale : [];
    const d = route.map(([lon, lat], i) => {
      const p = projeter(lon, lat);
      return (i ? "L" : "M") + p.x.toFixed(9) + "," + p.y.toFixed(9);
    }).join(" ");
    id("rues-halo").setAttribute("d", d);
    id("rues-trajet").setAttribute("d", d);
    id("rues-trajet").setAttribute("stroke", point.couleurTrace || "#9d4824");
    id("rues-repere").textContent = "Le point situe « " + point.nom + " ». " +
      (route.length ? "Le trait coloré indique le tronçon routier de référence. " : "") +
      "Fais glisser le plan ou utilise les flèches du clavier.";
  }
  bouton.addEventListener("click", () => {
    if (!panneau.hidden || !repere) { fermer(); return; }
    panneau.hidden = false;
    bouton.setAttribute("aria-expanded", "true");
    bouton.textContent = "Fermer le plan des rues · " + repere.nom;
    recentrer();
  });
  moins.addEventListener("click", () => changerZoom(-1));
  plus.addEventListener("click", () => changerZoom(1));
  id("rues-centrer").addEventListener("click", recentrer);
  fenetre.addEventListener("keydown", e => {
    if (e.target !== fenetre) return;
    const pas = 64 / (256 * 2 ** zoom);
    const directions = {ArrowLeft: [-pas,0], ArrowRight: [pas,0], ArrowUp: [0,-pas], ArrowDown:[0,pas]};
    if (directions[e.key]) {
      const [x,y] = directions[e.key];
      centre.x += x; centre.y += y;
      programmer();
    } else if (e.key === "+" || e.key === "=") changerZoom(1);
    else if (e.key === "-") changerZoom(-1);
    else return;
    e.preventDefault();
  });
  function deuxDoigts() {
    const [a,b] = [...doigts.values()];
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance:Math.hypot(a.x-b.x, a.y-b.y)};
  }
  function coordonnees(e) {
    const cadre = fenetre.getBoundingClientRect();
    return {x:e.clientX-cadre.left-fenetre.clientWidth/2, y:e.clientY-cadre.top-fenetre.clientHeight/2};
  }
  fenetre.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("a") || doigts.size >= 2) return;
    fenetre.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, coordonnees(e));
    if (doigts.size === 2) {
      const milieu = deuxDoigts(), monde = 256 * 2 ** zoom;
      pincement = {x:centre.x+milieu.x/monde, y:centre.y+milieu.y/monde, zoom, distance:Math.max(1,milieu.distance)};
    }
  });
  fenetre.addEventListener("pointermove", e => {
    const precedent = doigts.get(e.pointerId);
    if (!precedent) return;
    const point = coordonnees(e);
    doigts.set(e.pointerId, point);
    if (pincement && doigts.size === 2) {
      const milieu = deuxDoigts();
      zoom = Math.max(minZoom, Math.min(maxZoom, pincement.zoom + Math.round(Math.log2(Math.max(1,milieu.distance) / pincement.distance))));
      const monde = 256 * 2 ** zoom;
      centre = {x:pincement.x-milieu.x/monde, y:pincement.y-milieu.y/monde};
    } else {
      const monde = 256 * 2 ** zoom;
      centre.x -= (point.x - precedent.x) / monde;
      centre.y -= (point.y - precedent.y) / monde;
    }
    programmer();
  });
  function relacher(e) { doigts.delete(e.pointerId); pincement = null; }
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) fenetre.addEventListener(type, relacher);
  new ResizeObserver(programmer).observe(fenetre);
  document.addEventListener("atlas-repere", e => montrerRepere(e.detail));
})();
