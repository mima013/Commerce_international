// Le réseau maritime fournit des itinéraires de scénario, les déclarations WITS
// identifient les partenaires. Un repère de scénario ne décrit pas une livraison observée.
(() => {
  const escales = JSON.parse(parId("escales-monde").textContent);
  const reseau = JSON.parse(parId("liaisons-maritimes").textContent);
  const sourceReseau = {nom:"Eurostat · SeaRoute, réseau maritime (EUPL 1.2)", url:reseau.source};
  const coord = p => [p.lon, p.lat];
  const memePoint = (a,b) => Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]) < 0.00001;
  const continus = coords => coords.filter((p,i) => i===0 || !memePoint(coords[i-1],p));
  const sources = (...cles) => [...new Set(cles)].map(k=>escales.sources[k]).filter(Boolean);
  const mer = "Exemple de parcours calculé sur le réseau maritime SeaRoute. La déclaration commerciale ne précise ni le navire ni ses escales.";
  const approche = "Approche indicative reliant des repères du port proposé pour ce scénario. Le terminal de réception du lot reste inconnu.";
  const terre = "Liaison terrestre indicative entre les lieux du scénario. Le destinataire et le tracé précis du transporteur restent inconnus.";

  window.prolongementLot = choix => {
    const routes = donneesRoutesCarte;
    const terreAvantPort = choix.port ? tronconsDepuisDepart(routes,choix.port,choix.origine).filter(t=>t.mode!=="mer") : [];
    const idDepart = terreAvantPort.at(-1)?.points.at(-1) || choix.origine;
    const depart = routes.points[idDepart];
    if (choix.portSeulement) return {sections:[],points:{},geometrie:[coord(depart)],destination:depart};
    if (choix.iso3 === "CIV" && routes.prolongements[choix.port]) {
      const sections = routes.prolongements[choix.port].map(s=>({...s,axe:5,prolongement:true}));
      return {sections,points:{},geometrie:continus(sections.flatMap(s=>s.geometrie)),destination:routes.points.abidjan};
    }

    const d = escales.destinations[choix.iso3];
    const points = {}, sections = [];
    const point = id => points[id] || routes.points[id];
    function inscrire(lieu, type, detail) {
      points[lieu.id]={...lieu,type:lieu.type || type,detail:lieu.detail || detail};
      return lieu.id;
    }
    function troncon(ids, geometrie, mode, axe, route, precision, refs) {
      const a=point(ids[0]), b=point(ids.at(-1));
      sections.push({id:"suite-"+choix.iso3+"-"+(sections.length+1), nom:ids.length>1?a.nom+" → "+b.nom:b.nom,
        mode,axe,route,points:ids,geometrie:continus(geometrie),precision,sources:refs,prolongement:true});
    }
    if (d.indisponible) {
      const lieu = d.lieu || {id:"heard",nom:"Île Heard",lon:73.51,lat:-53.10,pays:choix.nom};
      const reperes = [lieu,...(d.reperes || [])];
      for (const p of reperes) {
        const id=inscrire(p,"partenaire",d.motif);
        troncon([id],[coord(p)],"repere",5,"Repère géographique du territoire",d.motif,sources(d.source,p.source));
      }
      return {sections,points,geometrie:[],destination:point(lieu.id),indisponible:true,motif:d.motif};
    }

    if (d.parTerre) {
      // Les routes du Copperbelt sont déjà géoréférencées. Réutiliser leurs
      // sommets jusqu’à la ville retenue, y compris pour le retour depuis un port.
      const cible = d.ville.id;
      const refs = sources(d.source, d.ville.source);
      function suivreJusquaVille(sectionsRoute, retour) {
        for (const section of sectionsRoute) {
          let ids = [...section.points];
          let geo = [...section.geometrie];
          if (retour) { ids.reverse(); geo.reverse(); }
          const rang = ids.indexOf(cible);
          if (rang >= 0) {
            ids = ids.slice(0, rang + 1);
            const position = geo.findIndex(p => memePoint(p, coord(routes.points[cible])));
            geo = geo.slice(0, position + 1);
          }
          if (ids.length > 1) troncon(ids, geo, section.mode, 5, section.route, terre, refs);
          if (rang >= 0) return true;
        }
        return false;
      }
      const retourPort = choix.port ? routes.corridors[choix.port].filter(s => s.mode !== "mer").slice().reverse() : [];
      if (!suivreJusquaVille(retourPort, true)) {
        const origine = choix.port ? "lubumbashi" : choix.origine;
        suivreJusquaVille(tronconsDepuisDepart(routes, "Durban", origine), false);
      }
      return {sections,points,geometrie:continus(sections.flatMap(s=>s.geometrie)),destination:routes.points[cible]};
    }

    let precedent=idDepart;
    const port = d.port;
    const arrivee = d.ville || port;
    if (port) {
      const terminal=inscrire(port,"port",approche);
      const local=choix.port && Math.hypot(port.lon-depart.lon,port.lat-depart.lat)<.10;
      const pointsApproche=(local ? [] : d.intermediaires || []).map(p=>inscrire(p,"mer",approche));
      const entree=pointsApproche[0] || terminal;
      const trajet=reseau.trajets[choix.port]?.[choix.iso3];
      if (trajet && !local) {
        const chemin=trajet.trace.map(i=>reseau.points[i]);
        let debut=0;
        for (const [i,nom] of trajet.jalons) {
          const [lon,lat]=chemin[i];
          const id=inscrire({id:"large-"+choix.iso3+"-"+i,lon,lat,pays:"",nom:nom==="Approche maritime" ? "Au large de "+port.nom : nom},"mer",mer);
          troncon([precedent,id],[coord(point(precedent)),...chemin.slice(debut,i+1)],"mer",5,"Passage maritime de scénario",mer,[sourceReseau]);
          precedent=id; debut=i;
        }
        troncon([precedent,entree],[coord(point(precedent)),...chemin.slice(debut),coord(point(entree))],
          "mer",5,"Approche du port de scénario",mer+" Le dernier raccord au port est indicatif.",[sourceReseau,...sources(point(entree).source)]);
        precedent=entree;
      } else {
        const precis=local?approche:"Aucun port de transit choisi. Cette liaison commerciale ne précise pas le parcours jusqu’au port de scénario.";
        troncon([precedent,entree],[coord(depart),coord(point(entree))],local?"mer":"commerce",5,
          local?"Desserte portuaire locale":"Transit non précisé",precis,sources(point(entree).source));
        precedent=entree;
      }
      // Conserver assez de points par vue pour lire un chenal, et permettre
      // d'avancer d'un secteur à l'autre jusqu'au terminal.
      const suite=pointsApproche.length ? [...pointsApproche.slice(1),terminal] : [];
      for(let i=0;i<suite.length;i+=2) {
        const ids=[precedent,...suite.slice(i,i+2)];
        const geometrie=[coord(point(precedent))];
        let precision=approche;
        for (let j=1;j<ids.length;j++) {
          const arrivee=point(ids[j]);
          if (arrivee.approche?.depuis===ids[j-1]) {
            geometrie.push(...arrivee.approche.via);
            precision=arrivee.approche.precision;
          }
          geometrie.push(coord(arrivee));
        }
        troncon(ids,geometrie,"mer",5,"Approche et entrée au port",precision,sources(d.source,...ids.map(id=>point(id).source)));
        precedent=ids.at(-1);
      }
    }
    if (d.ville) {
      const ids = (d.pointsTerrestres || []).map(p=>inscrire(p,p.type||"ville",terre));
      ids.push(inscrire(d.ville,"ville","Point d’arrivée proposé pour le parcours intérieur. "+terre));
      for(let i=0;i<ids.length;i+=2) {
        const lieux=[precedent,...ids.slice(i,i+2)];
        // A5 inclut l'acheminement jusqu’à la destination ; A6 et A7 y restent.
        troncon(lieux,lieux.map(id=>coord(point(id))),d.modeInterieur==="rail"?"rail":"terre",5,
          d.modeInterieur==="rail"?"Desserte ferroviaire indicative":"Desserte terrestre indicative",
          terre,sources(d.source,...lieux.map(id=>point(id).source)));
        precedent=lieux.at(-1);
      }
    }
    return {sections, points, geometrie:continus(sections.flatMap(s=>s.geometrie)),destination:point(arrivee.id)};
  };
})();
