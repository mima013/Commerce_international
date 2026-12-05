(() => {
  const detail = parId("detail-monde");
  const menu = parId("dm-troncon");
  const routes = donneesRoutesCarte;
  let fond;
  let choix;
  let sections = [];
  let pointActif;

  function svg(tag, attrs, parent, texte) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
    if (texte) n.textContent = texte;
    parent.append(n);
    return n;
  }

  function dessiner(section) {
    const carte = parId("dm-carte");
    carte.replaceChildren();
    const coords = section.geometrie;
    const lon = coords.map(p => p[0]), lat = coords.map(p => p[1]);
    const x0 = (Math.min(...lon) + Math.max(...lon)) / 2, y0 = (Math.min(...lat) + Math.max(...lat)) / 2;
    const cos = Math.cos(y0 * Math.PI / 180);
    const scale = Math.min(490 / Math.max(.12, (Math.max(...lon) - Math.min(...lon)) * cos),
                          170 / Math.max(.12, Math.max(...lat) - Math.min(...lat)));
    const xy = ([x,y]) => [345 + (x - x0) * cos * scale, 130 - (y - y0) * scale];
    const chemin = points => "M" + points.map(p => xy(p).map(v => v.toFixed(1)).join(",")).join("L");
    const va = [x0 - 345 / (scale*cos), y0 - 130 / scale, x0 + 345 / (scale*cos), y0 + 130 / scale];
    const lande = (f, couleur, bord) => {
      if (!f.bbox || f.bbox[2] < va[0] || f.bbox[0] > va[2] || f.bbox[3] < va[1] || f.bbox[1] > va[3]) return;
      const geo = f.geometry;
      const rings = geo.type === "Polygon" ? geo.coordinates : geo.type === "MultiPolygon" ? geo.coordinates.flat() : [];
      if (rings.length) svg("path", {d:rings.map(p => chemin(p)+"Z").join(" "), fill:couleur, stroke:bord, "stroke-width":1, "fill-rule":"evenodd"}, carte);
    };
    fond ??= JSON.parse(parId("fond-detail").textContent);
    for (const p of fond.pays) lande(p, p.code === "COD" ? "#d4e4c4" : "#e6e8d6", "#91a59a");
    for (const p of fond.provinces) lande(p, "none", "#b5c2b4");
    if (coords.length > 1) svg("path", {d:chemin(coords), fill:"none", stroke:"#096652", "stroke-width":3, "stroke-linecap":"round"}, carte);
    for (const id of section.points) {
      const p = routes.points[id], [x,y] = xy([p.lon,p.lat]), actif = id === pointActif;
      svg("circle", {cx:x,cy:y,r:actif?6:4,fill:actif?"#a34923":"#125e4b",stroke:"white","stroke-width":1.7},carte);
    }
    // À chaque échelle, les points intermédiaires restent identifiables depuis la liste.
    for (const id of new Set([section.points[0], section.points.at(-1), pointActif])) {
      const p = routes.points[id], [x,y] = xy([p.lon,p.lat]);
      const active = id === pointActif;
      if (!active) {
        const selection = routes.points[pointActif], [ax,ay] = xy([selection.lon,selection.lat]);
        if (Math.abs(ax-x)<85 && Math.abs(ay-y)<18) continue;
      }
      svg("text", {x:Math.max(65,Math.min(625,x)),y:y+(active?-11:18),"text-anchor":"middle",fill:"#193d31",
        stroke:"#f8fbf3","stroke-width":3,"paint-order":"stroke","font-size":14,"font-weight":700},carte,p.nom);
    }
  }

  function choisirPoint(id, section) {
    pointActif = id;
    const p = routes.points[id];
    parId("dm-repere").textContent = p.nom + " · " + p.pays + ". " + (p.detail || "");
    for (const b of parId("dm-points").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === id));
    dessiner(section);
  }

  function afficher() {
    if (!choix || !detail.open) return;
    const section = sections[menu.selectedIndex];
    const commerce = !section;
    parId("dm-carte").toggleAttribute("hidden", commerce);
    parId("dm-points").replaceChildren();
    parId("dm-repere").textContent = "";
    parId("dm-titre").textContent = section ? section.nom : "Liaison vers " + choix.nom;
    if (commerce) {
      parId("dm-infos").textContent = [choix.port || choix.nomOrigine, choix.nom].join(" → ");
      parId("dm-maillage").textContent = "Le segment international est schématique. Le port commercial d’arrivée, les escales et le transporteur ne sont pas documentés pour ce lot.";
    } else {
      parId("dm-infos").textContent = [section.route, Number.isFinite(section.distance_km) ? nombre(section.distance_km,0) + " km" : "Distance non renseignée"].filter(Boolean).join(" · ");
      parId("dm-maillage").textContent = section.precision || "Le tracé situe les points de passage du corridor dans leur ordre de parcours.";
      for (const id of section.points) {
        const li = element("li"), b = element("button", routes.points[id].nom);
        b.type = "button"; b.value = id; b.addEventListener("click", () => choisirPoint(id, section));
        li.append(b); parId("dm-points").append(li);
      }
      choisirPoint(section.points[0], section);
    }
    const liens = commerce ? (choix.observations.length ? [{nom:"WITS · exportations par pays et par produit",url:"https://wits.worldbank.org/trade/comtrade/en/country/ZAR/year/"+choix.observations[0].year+"/tradeflow/Exports/partner/ALL/product/"+choix.observations[0].code}] : []) :
      routes.sources.filter(s => !s.port || s.port === choix.port);
    parId("dm-sources").closest("details").hidden = !liens.length;
    parId("dm-sources").replaceChildren(...liens.map(s => {
      const li = element("li"), lien = element("a", s.nom); lien.href = s.url; lien.target = "_blank"; lien.rel = "noopener";
      li.append(lien); return li;
    }));
  }

  document.addEventListener("voyage-monde-axe", e => {
    const suivant = e.detail.choix;
    if (!suivant) return;
    if (choix && choix.iso3 === suivant.iso3 && choix.port === suivant.port && choix.origine === suivant.origine && choix.metal === suivant.metal) return;
    choix = suivant;
    const origine = routes.points[choix.origine];
    sections = choix.port ? tronconsDepuisDepart(routes, choix.port, choix.origine).filter(t => t.mode !== "mer") :
      [{nom:"Départ à " + origine.nom, route:"Départ en RDC", points:[choix.origine], geometrie:[[origine.lon,origine.lat]],
        precision:"Choisis un port de transit pour examiner les tronçons terrestres d’un corridor."}];
    menu.replaceChildren(...[...sections.map(t => t.nom), "Liaison vers " + choix.nom].map((nom,i) => new Option((i+1) + " · " + nom, String(i))));
    parId("detail-monde-resume").textContent = (choix.port || choix.nomOrigine) + " → " + choix.nom;
    afficher();
  });
  menu.addEventListener("change", afficher);
  detail.addEventListener("toggle", afficher);
  parId("voyage-ouvrir-detail").addEventListener("click", () => {
    detail.open = true; afficher(); detail.scrollIntoView({block:"start"}); menu.focus({preventScroll:true});
  });
})();
