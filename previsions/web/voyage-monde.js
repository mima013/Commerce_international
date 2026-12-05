(() => {
  const panneau = parId("voyage-monde");
  const carte = parId("voyage-carte");
  const monde = JSON.parse(parId("monde-exportations").textContent);
  const paysParCode = new Map(monde.countries.map(pays => [pays.iso3, pays]));
  const formes = new Map();
  const mobile = matchMedia("(max-width:760px)");
  const dureeTroncon = 6500;
  let choix = null;
  let etapes = [];
  let troncons = [];
  let index = 0;
  let fraction = 0;
  let mode = "pret";
  let image = null;
  let instant = null;
  let mondeEntier = false;
  let cadre = monde.viewBox;
  let marqueur = null;

  function svg(tag, attributs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [cle, valeur] of Object.entries(attributs)) node.setAttribute(cle, valeur);
    return node;
  }

  function projeter(lon, lat) {
    // Même projection équirectangulaire que le fond Natural Earth embarqué.
    return {x: (lon + 180) * 2.5, y: (85 - lat) * 2.5};
  }

  function construireFond() {
    for (const pays of monde.countries) {
      if (!pays.d) continue;
      const forme = svg("path", {d: pays.d, class: "voyage-terre"});
      parId("voyage-terres").append(forme);
      formes.set(pays.iso3, forme);
    }
    formes.get("COD").classList.add("voyage-origine");
  }

  function liaisonSchema(debut, fin) {
    const levee = Math.min(45, Math.hypot(fin.x - debut.x, fin.y - debut.y) * .2);
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      points.push({x: debut.x + t * (fin.x - debut.x), y: debut.y + t * (fin.y - debut.y) - 4 * t * (1 - t) * levee});
    }
    return points;
  }

  function definirParcours() {
    const destination = paysParCode.get(choix.iso3);
    const origine = donneesRoutesCarte.points[choix.origine];
    etapes = [{
      ...projeter(origine.lon, origine.lat), nom: choix.nomOrigine, role: "Départ du lot",
      detail: "Ville de départ choisie pour le lot en République démocratique du Congo."
    }];
    troncons = [];
    if (choix.port) {
      const terre = tronconsDepuisDepart(donneesRoutesCarte, choix.port, choix.origine).filter(t => t.mode !== "mer");
      const dernier = terre.at(-1).points.at(-1);
      const escale = donneesRoutesCarte.points[dernier];
      etapes.push({...projeter(escale.lon, escale.lat), nom: choix.port, role: "Port de transit choisi",
        detail: "Le corridor terrestre sélectionné rejoint " + choix.port + " (" + escale.pays + "). Le passage de ce lot par ce port relève du scénario."});
      troncons.push(terre.flatMap(t => t.geometrie.map(([lon,lat]) => projeter(lon,lat))));
    }
    const fin = {x: destination.x, y: destination.y, nom: choix.nom, role: "Destination commerciale",
      detail: "La RDC déclare des exportations vers ce partenaire. Les valeurs par produit et par année figurent sous la carte."};
    troncons.push(liaisonSchema(etapes.at(-1), fin));
    etapes.push(fin);
    const traces = parId("voyage-traces");
    traces.replaceChildren();
    troncons = troncons.map((points, i) => {
      const longueurs = [0];
      for (let j = 1; j < points.length; j++) longueurs.push(longueurs[j - 1] + Math.hypot(points[j].x - points[j - 1].x, points[j].y - points[j - 1].y));
      const classe = i === troncons.length - 1 ? "voyage-flux" : "voyage-route";
      traces.append(svg("path", {d: "M" + points.map(p => p.x.toFixed(2) + "," + p.y.toFixed(2)).join(" "), class: classe}));
      return {points, longueurs};
    });
    parId("voyage-legende-terre").hidden = !choix.port;
    parId("voyage-source-route").hidden = !choix.port;
    parId("voyage-carte-titre").textContent = etapes.map(e => e.nom).join(" → ");
    parId("voyage-carte-description").textContent = choix.port
      ? "Le trait plein suit le corridor terrestre choisi jusqu’au port. Les pointillés situent le partenaire commercial déclaré."
      : "Les pointillés relient la ville de départ choisie au pays ou territoire déclaré par la RDC.";
  }

  function cadrer() {
    if (!choix) return;
    const points = troncons.flatMap(t => t.points);
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const gauche = Math.min(...xs), droite = Math.max(...xs), haut = Math.min(...ys), bas = Math.max(...ys);
    const ratio = mobile.matches ? 1.45 : 1.95;
    const largeur = Math.max(115, (droite - gauche) * 1.42, (bas - haut) * 1.5 * ratio);
    const hauteur = largeur / ratio;
    const x = (gauche + droite - largeur) / 2;
    const y = (haut + bas - hauteur) / 2;
    cadre = mondeEntier ? monde.viewBox : [x, y, largeur, hauteur];
    carte.setAttribute("viewBox", cadre.join(" "));
    parId("voyage-cadrage").textContent = mondeEntier ? "Cadrer sur le parcours" : "Voir le monde entier";
    parId("voyage-cadrage").setAttribute("aria-pressed", String(mondeEntier));
    dessinerReperes();
  }

  function positionCourante() {
    if (fraction === 0 || index >= troncons.length || mouvementReduit.matches) return etapes[index];
    const {points, longueurs} = troncons[index];
    const distance = longueurs.at(-1) * fraction;
    const droite = longueurs.findIndex(l => l >= distance);
    if (droite <= 0) return points[0];
    const a = points[droite - 1], b = points[droite];
    const part = (distance - longueurs[droite - 1]) / (longueurs[droite] - longueurs[droite - 1]);
    return {x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part};
  }

  function deplacer() {
    const p = positionCourante();
    marqueur.setAttribute("transform", "translate(" + p.x + " " + p.y + ")");
  }

  function dessinerReperes() {
    const groupe = parId("voyage-points");
    groupe.replaceChildren();
    const rayon = cadre[2] * (mobile.matches ? .011 : .007);
    const taille = rayon * 2.5;
    const encres = ["#115140", "#245c75", "#81451e"];
    const actifs = etapes[index];
    etapes.forEach((e, i) => {
      const couleur = i === etapes.length - 1 ? encres[2] : encres[i];
      const point = svg("circle", {cx: e.x, cy: e.y, r: rayon, fill: couleur, stroke: "#fff", "stroke-width": rayon * .35});
      const titre = svg("title", {});
      titre.textContent = e.role + " · " + e.nom;
      point.append(titre);
      groupe.append(point);
      if (i !== index && Math.hypot(actifs.x - e.x, actifs.y - e.y) < taille * 11) return;
      if (i !== index && i !== etapes.length - 1 && i !== 0) return;
      const demi = Math.min(e.nom.length * taille * .31 + rayon, cadre[2] * .46);
      const x = Math.max(cadre[0] + demi, Math.min(cadre[0] + cadre[2] - demi, e.x));
      const y = e.y - rayon * 2.5 < cadre[1] + taille ? e.y + rayon * 4.4 : e.y - rayon * 2.6;
      const label = svg("text", {x, y, fill: couleur, "text-anchor": "middle", "font-size": taille,
        "font-weight": "750", stroke: "#fbfcf8", "stroke-width": rayon * .53, "stroke-linejoin": "round", "paint-order": "stroke"});
      label.textContent = e.nom;
      groupe.append(label);
    });
    marqueur = svg("g", {});
    marqueur.append(svg("circle", {r: rayon * 1.6, fill: "none", stroke: "#183f34", "stroke-width": rayon * .35}),
      svg("circle", {r: rayon * .54, fill: "#dbef72", stroke: "#1b473a", "stroke-width": rayon * .24}));
    parId("voyage-position").replaceChildren(marqueur);
    deplacer();
  }

  function actualiser() {
    const e = etapes[index];
    parId("voyage-rang").textContent = "Étape " + (index + 1) + " / " + etapes.length + " · " + e.role;
    parId("voyage-lieu").textContent = e.nom;
    parId("voyage-detail").textContent = e.detail;
    Array.from(parId("voyage-reperes").children).forEach((li, i) => {
      if (i === index) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    dessinerReperes();
    document.dispatchEvent(new CustomEvent("voyage-monde-etat", {detail: {etat: mode, derniere: index === etapes.length - 1}}));
  }

  function arreter() {
    if (image !== null) cancelAnimationFrame(image);
    image = null;
    instant = null;
  }

  function allerA(i, nouvelEtat) {
    arreter();
    index = i;
    fraction = 0;
    mode = index === etapes.length - 1 ? "termine" : nouvelEtat;
    actualiser();
  }

  function animer(maintenant) {
    if (mode !== "lecture") return;
    const delta = instant === null ? 0 : Math.min(maintenant - instant, 200);
    instant = maintenant;
    fraction = Math.min(1, fraction + delta * Number(parId("atlas-vitesse").value) / dureeTroncon);
    deplacer();
    if (fraction >= 1) allerA(index + 1, "lecture");
    if (mode === "lecture") image = requestAnimationFrame(animer);
  }

  window.lectureVoyageMonde = action => {
    if (!choix) return;
    if (action === "depart") return allerA(0, "pret");
    if (action === "suivante") return allerA(Math.min(index + 1, etapes.length - 1), "pause");
    if (action === "pause" || (action === "lecture" && mode === "lecture")) {
      if (mode === "lecture") {
        arreter();
        mode = "pause";
        actualiser();
      }
      return;
    }
    if (action === "lecture") {
      if (mode === "termine") allerA(0, "pret");
      mode = "lecture";
      actualiser();
      image = requestAnimationFrame(animer);
    }
  };

  function afficherDeclarations() {
    const lignes = choix.observations.slice().sort((a, b) => b.year - a.year || b.kusd - a.kusd);
    const liste = parId("voyage-produits");
    liste.replaceChildren();
    parId("voyage-intitule-commerce").textContent = "Exportations déclarées vers cette destination · " + choix.nom;
    for (const l of lignes) {
      const item = element("li");
      const valeur = l.kusd === 0 ? "0 USD après arrondi" : valeurLisible(l.kusd * 1000, "USD");
      const masse = Number.isFinite(l.kg) ? valeurLisible(l.kg / 1000, "t") + " de produit" : "Masse non renseignée";
      const source = element("a", "WITS · " + l.year + " · SH " + l.code);
      source.href = "https://wits.worldbank.org/trade/comtrade/en/country/ZAR/year/" + l.year + "/tradeflow/Exports/partner/ALL/product/" + l.code;
      source.target = "_blank";
      source.rel = "noopener";
      item.append(element("strong", choix.produits[l.code].label), element("span", valeur + " · " + masse), source);
      liste.append(item);
    }
  }

  window.afficherVoyageMonde = suivant => {
    arreter();
    if (choix) formes.get(choix.iso3)?.classList.remove("voyage-destination");
    choix = suivant;
    panneau.hidden = !choix;
    if (!choix) return;
    if (!formes.size) construireFond();
    formes.get(choix.iso3)?.classList.add("voyage-destination");
    definirParcours();
    const liste = parId("voyage-reperes");
    liste.replaceChildren(...etapes.map((e, i) => {
      const li = element("li"), bouton = element("button", e.nom);
      bouton.type = "button";
      bouton.append(element("small", e.role));
      bouton.addEventListener("click", () => allerA(i, i ? "pause" : "pret"));
      li.append(bouton);
      return li;
    }));
    index = 0;
    fraction = 0;
    mondeEntier = false;
    cadrer();
    afficherDeclarations();
    allerA(0, "pret");
  };

  parId("voyage-cadrage").addEventListener("click", () => {
    mondeEntier = !mondeEntier;
    cadrer();
  });
  mobile.addEventListener?.("change", cadrer);
})();
