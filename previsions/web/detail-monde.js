// Le carnet réutilise les tronçons et les repères du parcours effectivement affiché.
(() => {
  const hote = parId("detail-monde");
  const carnet = window.carnetInternational;
  let fondMondial, fondsArrivees, contexte, cle;

  function fondDesPays() {
    if (fondMondial) return fondMondial;
    const monde = JSON.parse(parId("monde-exportations").textContent);
    const partenaires = JSON.parse(parId("donnees-exportations").textContent).partners;
    const noms = new Intl.DisplayNames(["fr"], {type:"region"});
    const coordonnees = (x,y) => [x / 2.5 - 180, 85 - y / 2.5];
    const pays = [];
    // Les chemins embarqués sont une suite d'anneaux M…Z, déjà projetés dans
    // la vue mondiale. Retourner aux longitudes et latitudes donne au carnet
    // le même placement des noms, des frontières et de l’échelle qu’en Afrique.
    for (const p of monde.countries) {
      if (!p.d) continue;
      const anneaux = [], bbox = [Infinity,Infinity,-Infinity,-Infinity];
      for (const match of p.d.matchAll(/M([^Z]+)Z/g)) {
        const contour = match[1].trim().split(/\s+/).map(paire => {
          const [x,y] = paire.split(",").map(Number);
          const [lon,lat] = coordonnees(x,y);
          bbox[0]=Math.min(bbox[0],lon); bbox[1]=Math.min(bbox[1],lat);
          bbox[2]=Math.max(bbox[2],lon); bbox[3]=Math.max(bbox[3],lat);
          return [lon,lat];
        });
        anneaux.push(contour);
      }
      if (!anneaux.length) continue;
      const nom = partenaires[p.iso3] || (/^[A-Z]{2}$/.test(p.iso2) ? noms.of(p.iso2) : p.name);
      pays.push({nom, code:p.iso3, bbox, label:coordonnees(p.x,p.y), geometry:{type:"Polygon",coordinates:anneaux}});
    }
    fondMondial={pays};
    return fondMondial;
  }

  function preparer(choix, prolongement) {
    const routes = donneesRoutesCarte;
    const terrestres = choix.port
      ? tronconsDepuisDepart(routes, choix.port, choix.origine).filter(t => t.mode !== "mer")
      : [];
    const origine = routes.points[choix.origine];
    const locaux = terrestres.length ? terrestres : [{
      id:"depart-" + choix.origine, nom:"Départ à " + origine.nom, mode:"depart", axe:1,
      points:[choix.origine], geometrie:[[origine.lon, origine.lat]], route:"Point de départ du lot",
      precision:"Choisis un port de transit pour suivre les tronçons terrestres avant la liaison internationale."
    }];
    // Le court transbordement de Beira ouvre la traversée après l’arrivée au
    // port du lot. Les autres tronçons conservent leur axe maritime ou terminal.
    const sectionsRegionales = [...(routes.prolongements?.[choix.port] || []),
      ...(routes.corridors[choix.port] || []).filter(s => s.mode === "mer")];
    const idsRegionaux = new Set(sectionsRegionales.map(s => s.id));
    const suite = prolongement.sections.map(s => ({...s, prolongement:true, axe:Math.max(5,s.axe),
      fondMondial:!idsRegionaux.has(s.id)}));
    fondsArrivees ??= JSON.parse(parId("fond-arrivees")?.textContent || "{}");
    const locauxArrivee = Object.entries(fondsArrivees)
      .sort(([a],[b]) => Number(b===choix.iso3) - Number(a===choix.iso3)).map(([,fond]) => fond);
    return {choix, sections:[...locaux,...suite], premierApresPort:locaux.length, indisponible:prolongement.indisponible,
      points:{...routes.points,...prolongement.points}, fond:fondDesPays(), locauxArrivee};
  }

  function synchroniser(e) {
    const {choix, prolongement, axe = 0, fraction = 0, auQuai = false} = e.detail;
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
    const signature = [choix.origine, choix.port, choix.iso3, choix.metal, Boolean(choix.portSeulement)].join("/");
    if (cle !== signature) {
      contexte = preparer(choix, prolongement || window.prolongementLot(choix));
      cle = signature;
    }
    carnet.ouvrir(hote, contexte);
    carnet.avancer(axe, mouvementReduit.matches ? 1 : fraction, auQuai);
  }
  document.addEventListener("voyage-monde-vue", synchroniser);
  document.addEventListener("voyage-monde-axe", synchroniser);
  document.addEventListener("voyage-monde-progression", e => {
    if (contexte && !hote.hidden) {
      carnet.avancer(e.detail.axe, mouvementReduit.matches ? 1 : e.detail.fraction, e.detail.auQuai);
    }
  });
})();
