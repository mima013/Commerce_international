// Vue de secteur hors ligne, reprojetée à chaque cadrage pour garder des libellés lisibles.
(() => {
  const id = nom => document.getElementById(nom);
  const panneau = id("atlas-local");
  const atlas = panneau.closest("figure");
  const carte = id("atlas-local-carte");
  const fond = id("atlas-local-fond"), ligne = id("atlas-local-trace"), lieux = id("atlas-local-lieux");
  const repereCargo = id("atlas-local-position");
  const menu = id("atlas-local-section"), suivi = id("atlas-local-suivre");
  const types = {ville:"Ville", frontiere:"Poste-frontière", port:"Port", jonction:"Bifurcation", mer:"Repère maritime", partenaire:"Destination commerciale"};
  const couleurs = {COD:"#d6e5ba", ZMB:"#f1dfb6", ZWE:"#ecd4c9", TZA:"#dedcec", ZAF:"#cde0d3", CIV:"#f0d4a9"};
  const mer = "#d5e9e8";
  let donnees, fondGeo, parcours, section, index = 0, pointActif, zoomPoint = false, projection;
  let depart = departSelectionne();
  let port = formulaire.elements.port_transit.value, actif = false, axeCourant = 1, fractionCourante = 0;
  let position = null, dernierLieuAnnonce, documentaire = null;
  let international = null, memoireLocale = null, auQuaiPrecedent=false;
  let etatDoc = "pret", tempsDoc = 0, profilDoc = null, imageDoc = null, dernierInstantDoc = null;
  const lireJSON = nom => JSON.parse(id(nom).textContent);
  const svg = (parent, nom, attrs, libelle) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", nom);
    Object.entries(attrs).forEach(([k,v]) => n.setAttribute(k,v));
    if (libelle !== undefined) n.textContent = libelle;
    parent.append(n);
    return n;
  };
  const xy = p => [p.lon,p.lat];
  function charger() {
    if (donnees) return;
    donnees = donneesRoutesCarte;
    fondGeo = lireJSON("fond-detail");
    const sources = new Map();
    for (const s of [...(donnees.sources || []),...(fondGeo.sources || [])]) {
      if (/^https?:\/\//.test(s.url)) sources.set(s.url,s.nom);
    }
    for (const [url,nom] of sources) {
      const a = document.createElement("a");
      a.href = url; a.textContent = nom; a.target = "_blank"; a.rel = "noopener";
      id("atlas-local-sources").append(a);
    }
  }
  function preparer(indexInitial = 0) {
    charger();
    const troncons = international?.sections || tronconsDepuisDepart(donnees, documentaire || port, depart);
    parcours = troncons.map(s => {
      const mesures = mesurerTroncon(s, donnees.points);
      const {coords, indicesPassage} = mesures;
      if (international) {
        // La vue mondiale est équirectangulaire. Utiliser sa mesure garantit
        // que les deux vues situent le même conteneur à la même fraction.
        const cumul = [0];
        for (let i = 1; i < coords.length; i++) {
          cumul.push(cumul[i-1] + Math.hypot(coords[i][0]-coords[i-1][0], coords[i][1]-coords[i-1][1]));
        }
        Object.assign(mesures, {cumul, longueur:cumul.at(-1), passages:indicesPassage.map(i => cumul[i])});
      }
      let distancesReperes;
      if(Number.isFinite(s.distance_km)) {
        const distances=[0];
        for(let i=1;i<coords.length;i++) {
          const a=coords[i-1],b=coords[i], cos=Math.cos((a[1]+b[1])*Math.PI/360);
          distances.push(distances[i-1]+Math.hypot((b[0]-a[0])*cos,b[1]-a[1]));
        }
        distancesReperes=indicesPassage.map(i=>Math.round(distances[i]/(distances.at(-1)||1)*s.distance_km));
      }
      return {...s,...mesures,distancesReperes};
    });
    menu.replaceChildren();
    parcours.forEach((s,i) => menu.add(new Option((i+1)+" · "+s.nom,s.id)));
    changerSection(indexInitial);
  }
  function zone(geom) {
    const rings = geom.type === "Polygon" || geom.type === "MultiLineString" ? geom.coordinates :
      geom.type === "MultiPolygon" ? geom.coordinates.flat() :
      geom.type === "LineString" ? [geom.coordinates] : [];
    return rings;
  }
  function faireProjection(largeur,hauteur) {
    const coords = section.coords;
    const lon = coords.map(p=>p[0]), lat=coords.map(p=>p[1]);
    let minLon=Math.min(...lon), maxLon=Math.max(...lon), minLat=Math.min(...lat), maxLat=Math.max(...lat);
    let centreX=(minLon+maxLon)/2, centreY=(minLat+maxLat)/2;
    const meritime=section.mode==="mer" || section.mode==="commerce";
    let cos=Math.max(.25,Math.cos(centreY*Math.PI/180));
    const aYangshan = international?.choix.iso3 === "CHN" && coords.every(p => fondYangshan.contient(...p));
    const minimum = section.mode === "repere" ? 10 : section.fondMondial && !aYangshan ? .35 : .075;
    const echelleNormale=Math.min((largeur-86)/Math.max(minimum,(maxLon-minLon)*cos),(hauteur-73)/Math.max(minimum,maxLat-minLat));
    let echelle=echelleNormale;
    if (zoomPoint && pointActif) {
      const point=donnees.points[pointActif];
      centreX=point.lon; centreY=point.lat;
      cos=Math.max(.25,Math.cos(centreY*Math.PI/180));
      echelle=Math.max(echelleNormale*2, Math.min(meritime?70:360, echelleNormale*8));
      if (aYangshan && point.type === "port") {
        echelle=Math.max(echelle, Math.min((largeur-86)/(.12*cos),(hauteur-73)/.075));
      }
    }
    const proj=([x,y])=>[(x-centreX)*cos*echelle+largeur/2,(centreY-y)*echelle+hauteur/2];
    const inverse=(x,y)=>[(x-largeur/2)/echelle/cos+centreX,centreY-(y-hauteur/2)/echelle];
    const a=inverse(0,hauteur), b=inverse(largeur,0);
    return {proj, inv:inverse, bornes:[...a,...b],echelle};
  }
  const croise=(b,v)=>!b || (b[0]<=v[2]&&b[2]>=v[0]&&b[1]<=v[3]&&b[3]>=v[1]);
  function chemin(coords, ferme=false) {
    let chaine="",lastX,lastY;
    for (let i=0;i<coords.length;i++) {
      const [x,y]=projection.proj(coords[i]);
      if(i>0 && i<coords.length-1 && Math.abs(x-lastX)<.55 && Math.abs(y-lastY)<.55) continue;
      chaine+=(i?"L":"M")+x.toFixed(1)+","+y.toFixed(1);
      lastX=x; lastY=y;
    }
    return chaine+(ferme?"Z":"");
  }
  function dansPolygone(p, geom) {
    const poly=geom.type==="MultiPolygon"?geom.coordinates:[geom.coordinates];
    for(const partie of poly) {
      let dedans=false;
      for(const ring of partie) {
        for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
          const a=ring[j],b=ring[i];
          if ((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) dedans=!dedans;
        }
      }
      if (dedans) return true;
    }
    return false;
  }
  function placerTexte(parent,texte,x,y,{taille=12,couleur="#243e32",gras=650,ancre="start",italic=false}={}) {
    return svg(parent,"text",{x,y,"font-family":"var(--sans, sans-serif)","font-size":taille,"font-weight":gras,"text-anchor":ancre,
      "font-style":italic?"italic":"normal",fill:couleur,stroke:"#f9fbf2","stroke-width":3.1,"stroke-linejoin":"round","paint-order":"stroke"},texte);
  }
  function dessiner() {
    if (!actif || !section) return;
    const rect=carte.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const w=Math.round(rect.width),h=Math.round(rect.height);
    carte.setAttribute("viewBox","0 0 "+w+" "+h);
    projection=faireProjection(w,h);
    fond.replaceChildren(); ligne.replaceChildren(); lieux.replaceChildren();
    const fen=projection.bornes, occupe=[[w-34,0,w,39],[0,h-29,110,h]];
    if (zoomPoint) occupe.push([w-142,h-40,w,h]);
    function libre(x,y,l,haut) {
      return x>=4&&y>=2&&x+l<=w-3&&y+haut<=h-2&&occupe.every(r=>x+l<r[0]||x>r[2]||y+haut<r[1]||y>r[3]);
    }
    function reserver(x,y,l,haut) {occupe.push([x-2,y-2,x+l+2,y+haut+2]);}
    function couche(obj,attrs) {
      if(!obj.geometry || !croise(obj.bbox||obj.geometry.bbox,fen)) return false;
      const geom=obj.geometry;
      const ferme=geom.type.includes("Polygon");
      const d=zone(geom).map(c=>chemin(c,ferme)).join("");
      if (d) svg(fond,"path",{d,"fill-rule":"evenodd","stroke-linejoin":"round",...attrs});
      return Boolean(d);
    }
    svg(fond,"rect",{width:w,height:h,fill:mer});
    const paysVisibles=[];
    const commerce=section.mode==="commerce";
    let geo = fondGeo;
    if (section.fondMondial) {
      // Utiliser un jeu local seulement s’il couvre tout l’écran. Le bord d’un
      // extrait géographique ne doit jamais être confondu avec une côte.
      const local = international.locauxArrivee.find(({bbox}) => bbox && bbox[0]<=fen[0] && bbox[1]<=fen[1] && bbox[2]>=fen[2] && bbox[3]>=fen[3]);
      geo = local || international.fond;
      id("dm-fond-nom").textContent = local ? "Fond local de la zone d’arrivée à 1 : 10 000 000" : "Fond mondial généralisé";
    }
    for (const p of geo.pays || []) {
      const teinte = section.fondMondial && p.code === international.choix.iso3 ? "#f2d6a3" : couleurs[p.code];
      if(couche(p,{fill:teinte || "#e5e7d7",stroke:"#7b8579","stroke-width":1.3})) paysVisibles.push(p);
    }
    for(const p of geo.provinces||[]) couche(p,{fill:"none",stroke:"#aaa990","stroke-width":.85,"stroke-dasharray":"3 3"});
    const vuePortuaire=fen[2]-fen[0]<2;
    if(vuePortuaire) for(const terre of geo.terres||[]) couche(terre,{fill:"#d6dfca",stroke:"none"});
    for(const eau of geo.eaux||[]) {
      if(eau.port&&!vuePortuaire) continue;
      const surface=eau.geometry?.type.includes("Polygon");
      const ocean=eau.type==="mer";
      couche(eau,{fill:ocean?mer:surface?"#b8d6db":"none",stroke:ocean?"none":surface?"#9bbdc4":"#90b9bf","stroke-width":surface?.7:1});
    }
    for(const r of geo.routes||[]) couche(r,{fill:"none",stroke:"#c0ac8d","stroke-width":1.2});
    const avecYangshan = section.fondMondial && international.choix.iso3 === "CHN" && croise(fondYangshan.bbox,fen);
    if (avecYangshan) fondYangshan.dessiner(fond, projection.proj, mer, "#f2d6a3");
    if (international) fondYangshan.credit(id("dm-credit-yangshan"),Boolean(avecYangshan));
    const c = couleurTroncon();
    const trace=chemin(section.coords);
    if (section.coords.length>1) {
      svg(ligne,"path",{d:trace,fill:"none",stroke:"#fffaf0","stroke-width":6.7,"stroke-linejoin":"round","stroke-linecap":"round"});
      svg(ligne,"path",{d:trace,fill:"none",stroke:c,"stroke-width":3.5,"stroke-linejoin":"round","stroke-linecap":"round","stroke-dasharray":commerce?"3 5":section.mode==="mer"?"6 4":section.mode==="rail"?"8 2":"none"});
    }
    function afficherPoint(cle,prioritaire) {
      const p=donnees.points[cle], [x,y]=projection.proj(xy(p));
      if(x<-5||x>w+5||y<-5||y>h+5) return;
      const g=svg(lieux,"g",{"data-repere":cle,style:"cursor:pointer"});
      const choisi=cle===pointActif, rayon=choisi?5.4:4, attrs={fill:p.type==="port"?"#286583":p.type==="partenaire"?"#f3cd85":"#fff",stroke:choisi?"#124431":"#435c4c","stroke-width":choisi?2.7:1.9};
      svg(g,"title",{},p.nom);
      if(choisi) g.setAttribute("data-actuel","");
      svg(g,"circle",{class:"atlas-local-halo",cx:x,cy:y,r:10,fill:"#fff8",stroke:"#507359","stroke-width":1});
      if(p.type==="frontiere") svg(g,"path",{d:"M"+x+" "+(y-6)+"l6 6 -6 6 -6 -6Z",...attrs});
      else if(p.type==="port") svg(g,"rect",{x:x-rayon,y:y-rayon,width:2*rayon,height:2*rayon,rx:1,...attrs});
      else svg(g,"circle",{cx:x,cy:y,r:rayon,...attrs});
      const taille=choisi?13:12, largeur=p.nom.length*taille*.56;
      const candidats=[[x+8,y-5],[x+8,y+16],[x-largeur-8,y-5],[x-largeur-8,y+16],[x-largeur/2,y-14],[x-largeur/2,y+26]];
      const pos=candidats.find(([a,b])=>libre(a,b-taille,largeur,taille+2));
      if(pos) {
        placerTexte(g,p.nom,pos[0],pos[1],{taille,gras:choisi||prioritaire?750:600});
        reserver(pos[0],pos[1]-taille,largeur,taille+2);
      }
      reserver(x-3,y-3,6,6);
    }
    const initial=section.points[0], final=section.points[section.points.length-1];
    const ordre=[...new Set([pointActif,initial,final,...section.points.filter(k=>donnees.points[k].type==="frontiere"),...section.points].filter(Boolean))];
    for (const cle of ordre) afficherPoint(cle,cle===initial||cle===final);
    const nomsTrace=new Set(section.points.map(k=>donnees.points[k].nom.toLocaleLowerCase("fr")));
    for(const ville of geo.villes||[]) {
      if(!ville.nom || nomsTrace.has(ville.nom.toLocaleLowerCase("fr"))) continue;
      const [x,y]=projection.proj(xy(ville)), l=ville.nom.length*5.4;
      if(!libre(x-2,y-12,l+8,15))continue;
      svg(fond,"circle",{cx:x,cy:y,r:1.7,fill:"#7a8576"});
      placerTexte(fond,ville.nom,x+4,y-1,{taille:10,gras:510,couleur:"#657466"});
      reserver(x-2,y-12,l+8,15);
    }
    // Les subdivisions et cours d’eau s’affichent lorsque la vue est suffisamment rapprochée.
    if(fen[2]-fen[0]<15) {
      const contextes=[...(geo.provinces||[]),...(geo.eaux||[])];
      for(const objet of contextes) {
        if(!objet.nom||!croise(objet.bbox,fen)) continue;
        let point;
        if(Number.isFinite(objet.lon)&&Number.isFinite(objet.lat)) point=xy(objet);
        else if(objet.geometry?.type.includes("Polygon")) {
          const b=objet.bbox;
          point=[(b[0]+b[2])/2,(b[1]+b[3])/2];
          if(!dansPolygone(point,objet.geometry)) continue;
        }
        if(!point) continue;
        const [x,y]=projection.proj(point), l=objet.nom.length*5.7;
        if(!libre(x-l/2,y-10,l,14)) continue;
        placerTexte(fond,objet.nom,x,y,{taille:10.5,gras:550,italic:true,ancre:"middle",couleur:objet.type==="lac"||objet.type==="riviere"?"#376a77":"#77775f"});
        reserver(x-l/2,y-10,l,14);
      }
    }
    // Les noms des pays restent sur leur territoire, même près d'une frontière décentrée.
    if (section.fondMondial) paysVisibles.sort((a,b) => Number(b.code===international.choix.iso3)-Number(a.code===international.choix.iso3));
    for(const p of paysVisibles) {
      const nom=p.nom==="République démocratique du Congo"?"RDC":p.nom;
      const largeur=nom.length*7.1;
      const label=p.label||p.centre;
      const candidats=Array.isArray(label)?[projection.proj(label)]:[];
      for(const v of [.24,.73,.48,.12,.89]) for(const u of [.23,.72,.48,.13,.9]) candidats.push([u*w,v*h]);
      const positionNom=candidats.find(([x,y])=>libre(x-largeur/2,y-12,largeur,15)
        && !(avecYangshan && fondYangshan.contient(...projection.inv(x,y)))
        && dansPolygone(projection.inv(x,y),p.geometry));
      if(positionNom) {
        const [x,y]=positionNom;
        placerTexte(fond,nom,x,y,{taille:12,gras:700,couleur:"#62725b",ancre:"middle"});
        reserver(x-largeur/2,y-12,largeur,15);
      }
    }
    const echelle=id("atlas-local-echelle"); echelle.replaceChildren();
    const max=75/projection.echelle*111.2;
    const puissance=10**Math.floor(Math.log10(max));
    const km=[5,2,1].map(i=>i*puissance).find(v=>v<=max)||puissance;
    const pixels=km*projection.echelle/111.2;
    svg(echelle,"path",{d:"M12 "+(h-13)+"v5h"+pixels.toFixed(1)+"v-5",stroke:"#334c42","stroke-width":1.7,fill:"none"});
    placerTexte(echelle,km.toLocaleString("fr-FR")+" km",13,h-16,{taille:10,gras:650});
    placerTexte(echelle,"N",w-18,15,{taille:11,ancre:"middle"});
    svg(echelle,"path",{d:"M"+(w-18)+" 20l-3.8 10 3.8-2.2 3.8 2.2z",fill:"#365248"});
    id("atlas-local-tout").hidden=!zoomPoint;
    id("atlas-local-titre-svg").textContent=section.nom;
    id("atlas-local-desc-svg").textContent=section.points.map(k=>donnees.points[k].nom).join(" → ");
    dessinerCargo();
  }
  function couleurTroncon() {
    if (section.mode==="commerce") return "#87552b";
    if (documentaire || (international && !["Durban","Dar es Salaam"].includes(port))) return "#76467b";
    return port==="Durban" ? "#9d4824" : "#16668b";
  }
  function voiciSource(s) {
    if(s.precision) return s.precision;
    if(s.mode==="mer") return "Le tracé maritime illustre un passage au large. Les escales et la position du navire ne sont pas observées.";
    if(s.mode==="rail") return "Le tracé ferroviaire illustre les liaisons documentées entre les gares.";
    return donnees.provenance?.route || "Tracé routier de référence entre les villes et les postes-frontières.";
  }
  function mettreFiche() {
    const cle=pointActif||section.points[0], p=donnees.points[cle];
    const description=id("atlas-local-description");
    description.replaceChildren();
    const nom=document.createElement("strong");
    nom.textContent=[p.nom,p.pays].filter(Boolean).join(" · ");
    let detail = p.detail;
    if (cle === depart) detail = "Ville de départ du parcours sélectionné.";
    else if (documentaire && estProlongementDocumentaire(documentaire) &&
             cle === portDocumentaire(documentaire).toLowerCase()) detail = "Port d’embarquement pour la traversée vers Abidjan.";
    else if (cle === "lubumbashi") detail = "Passage par Lubumbashi avant de rejoindre la RN1 vers Kasumbalesa.";
    else if (cle === "kolwezi" && !documentaire) detail = "Point routier de référence à Kolwezi.";
    description.append(nom, document.createTextNode([types[p.type]||"Repère",detail].filter(Boolean).join(" · ")));
    const deg=v=>Math.abs(v).toLocaleString("fr-FR",{maximumFractionDigits:4})+"°";
    const coordonnees=deg(p.lat)+(p.lat<0?" S":" N")+" · "+deg(p.lon)+(p.lon<0?" O":" E");
    const meta=document.createElement("small");
    const km=section.distancesReperes?.[section.points.indexOf(cle)];
    meta.textContent=[coordonnees,Number.isFinite(km)?"≈ "+km.toLocaleString("fr-FR")+" km depuis le début du tronçon":""].filter(Boolean).join(" · ");
    if (p.type !== "partenaire") description.append(meta);
    for(const b of id("atlas-local-points").querySelectorAll("button")) b.setAttribute("aria-pressed",String(b.dataset.point===pointActif));
    for(const g of lieux.querySelectorAll("[data-repere]")) g.toggleAttribute("data-actuel",g.dataset.repere===pointActif);
    const signature=(documentaire||port)+"/"+section.id+"/"+cle;
    if(signature!==dernierLieuAnnonce) {
      dernierLieuAnnonce=signature;
      const traceLocale = section.mode === "route" ? section.coords : null;
      const repere = p.type === "partenaire" ? null : {...p,traceLocale,couleurTrace:couleurTroncon()};
      document.dispatchEvent(new CustomEvent("atlas-repere",{detail:repere}));
    }
  }
  function changerSection(i) {
    index=i; section=parcours[i]; pointActif=section.points[0]; zoomPoint=false;
    if (documentaire) {
      suspendreLectureDoc();
      profilDoc = chronologieTroncons([section], donnees.points);
      tempsDoc = 0;
      etatDoc = "pret";
      position = pointDuTroncon(section, 0);
      commandesDoc();
    }
    menu.value=section.id;
    id("atlas-local-precedent").disabled=i===0;
    id("atlas-local-suivant").disabled=i===parcours.length-1;
    const numero=i+1;
    const modeLegende={mer:"Par mer",route:"Par route",rail:"Par rail",terre:"Par voie terrestre",commerce:"Liaison commerciale",depart:"En RDC",repere:"Repère de destination"};
    const modeTexte=section.mode==="mer"?"Tracé maritime indicatif":modeLegende[section.mode]||section.mode;
    const kilometrage=Number.isFinite(section.distance_km)?"≈ "+section.distance_km.toLocaleString("fr-FR")+" km":"";
    const voie=(section.route||"").replace(/^Passage maritime indicatif · /i,"");
    id("atlas-local-route").textContent=[modeTexte,voie,kilometrage].filter(Boolean).join(" · ");
    id("atlas-local-nombre").textContent="Tronçon "+numero+" / "+parcours.length;
    id("atlas-local-precision").textContent=voiciSource(section);
    if (international) actualiserLegendeInternationale();
    const liste=id("atlas-local-points");
    liste.replaceChildren();
    section.points.forEach((cle,j)=>{
      const li=document.createElement("li"), bouton=document.createElement("button"), num=document.createElement("span");
      num.textContent=String(j+1);
      bouton.type="button"; bouton.dataset.point=cle;
      bouton.setAttribute("aria-label","Cadrer sur "+donnees.points[cle].nom);
      bouton.append(num,document.createTextNode(donnees.points[cle].nom)); li.append(bouton); liste.append(li);
    });
    mettreFiche();
    dessiner();
  }
  function choisirPoint(cle) {
    if(!section?.points.includes(cle)) return;
    if (documentaire) suspendreLectureDoc();
    suivi.checked=false; pointActif=cle; zoomPoint=true;
    mettreFiche(); dessiner();
  }
  function dessinerCargo() {
    if (!actif || !position || !projection || position.index!==index || section?.mode==="repere") {
      repereCargo.style.display="none";
      return;
    }
    const [x,y]=projection.proj(position.coords);
    repereCargo.style.display="";
    repereCargo.setAttribute("transform","translate("+x.toFixed(2)+" "+y.toFixed(2)+")");
  }
  svg(repereCargo,"circle",{r:8,fill:"#fff6d8",stroke:"#573b24","stroke-width":1.4});
  svg(repereCargo,"rect",{x:-4.8,y:-3.7,width:9.6,height:7.4,rx:.8,fill:"#e6a649",stroke:"#664526","stroke-width":1});
  svg(repereCargo,"path",{d:"M-2.3 -2.5v5 M.3 -2.5v5 M2.8 -2.5v5",stroke:"#774b24","stroke-width":.8});
  function localiser(axe,fraction) {
    if(axe<=2) return {index:0,repere:parcours[0].points[0],coords:xy(donnees.points[parcours[0].points[0]])};
    if (axe>=5 && international?.indisponible) {
      return pointDuTroncon(parcours[international.premierApresPort],0);
    }
    if(axe>=7 || (axe===6 && (!international || !parcours.some(s=>s.axe===6))) || (international?.choix.portSeulement && axe>=5)) {
      const i=parcours.length-1, points=parcours[i].points;
      return {index:i,repere:points[points.length-1], coords:xy(donnees.points[points[points.length-1]])};
    }
    const segments = international && axe === 4 ? parcours.slice(0,international.premierApresPort) : parcours.filter(s=>s.axe===axe);
    if(!segments.length) {
      if (international && axe===5) {
        const dernier = parcours[international.premierApresPort-1];
        return pointDuTroncon(dernier,dernier.longueur);
      }
      return null;
    }
    // Le dernier segment peut être un quai ou deux repères au même endroit.
    // À la fin d’un axe on sélectionne toujours sa destination explicite.
    if (fraction>=1) return pointDuTroncon(segments.at(-1),segments.at(-1).longueur);
    let reste=segments.reduce((s,troncon)=>s+troncon.longueur,0)*Math.min(1,Math.max(0,fraction));
    let actuel=segments[segments.length-1];
    for (const s of segments) {
      if(reste<=s.longueur || s===actuel) {actuel=s; break;}
      reste-=s.longueur;
    }
    return pointDuTroncon(actuel, reste);
  }
  function pointDuTroncon(actuel, reste) {
    const valeurs=actuel.cumul, coords=actuel.coords;
    let debut=0,fin=valeurs.length-1;
    while(fin-debut>1) {
      const m=(debut+fin)>>1;
      if (valeurs[m]<=reste) debut=m; else fin=m;
    }
    const t=Math.max(0,Math.min(1,(reste-valeurs[debut])/(valeurs[fin]-valeurs[debut]||1)));
    let rang=0;
    for(let k=1;k<actuel.passages.length && reste+.001>=actuel.passages[k];k++) rang=k;
    return {index:parcours.indexOf(actuel),repere:actuel.points[rang],coords:[coords[debut][0]+t*(coords[fin][0]-coords[debut][0]),coords[debut][1]+t*(coords[fin][1]-coords[debut][1])]};
  }
  function commandesDoc() {
    const libelles = {pret:"Lire le trajet", lecture:"Pause", pause:"Reprendre", termine:"Rejouer le trajet"};
    const destination = estProlongementDocumentaire(documentaire) ? "Abidjan" : documentaire;
    const etats = {pret:"Prêt", lecture:"En cours", pause:"En pause", termine:"Arrivée à " + destination};
    id("atlas-doc-lecture").textContent = libelles[etatDoc];
    id("atlas-doc-etat").textContent = etats[etatDoc];
    id("atlas-doc-depart").disabled = index === 0 && etatDoc === "pret";
  }
  function suspendreLectureDoc() {
    if (imageDoc !== null) cancelAnimationFrame(imageDoc);
    imageDoc = null;
    dernierInstantDoc = null;
    if (etatDoc === "lecture") {
      etatDoc = "pause";
      commandesDoc();
    }
  }
  window.suspendreLectureDocumentaire = suspendreLectureDoc;
  function avancerDoc() {
    const fraction = fractionParcourue(profilDoc, tempsDoc);
    position = pointDuTroncon(section, section.longueur * fraction);
    if (mouvementReduit.matches) position.coords = xy(donnees.points[position.repere]);
    if (pointActif !== position.repere) {
      pointActif = position.repere;
      mettreFiche();
    }
    dessinerCargo();
  }
  function animerDoc(instant) {
    imageDoc = null;
    if (!documentaire || !actif || etatDoc !== "lecture") return;
    if (dernierInstantDoc !== null) {
      const vitesse = Number(id("atlas-vitesse").value);
      const delta = Math.min(250, Math.max(0, instant - dernierInstantDoc));
      tempsDoc = Math.min(profilDoc.duree, tempsDoc + delta * vitesse);
    }
    dernierInstantDoc = instant;
    avancerDoc();
    if (tempsDoc >= profilDoc.duree) {
      if (index === parcours.length - 1) {
        etatDoc = "termine";
        commandesDoc();
        return;
      }
      changerSection(index + 1);
      etatDoc = "lecture";
      commandesDoc();
    }
    imageDoc = requestAnimationFrame(animerDoc);
  }
  function lancerLectureDoc() {
    if (etatDoc === "termine") changerSection(0);
    if (zoomPoint) {zoomPoint = false; dessiner();}
    etatDoc = "lecture";
    dernierInstantDoc = null;
    commandesDoc();
    imageDoc = requestAnimationFrame(animerDoc);
  }
  id("atlas-doc-lecture").addEventListener("click", () => {
    if (!documentaire || !actif) return;
    if (etatDoc === "lecture") suspendreLectureDoc();
    else lancerLectureDoc();
  });
  window.ouvrirEmbarquementDocumentaire = (portDepart, lancer = false) => {
    charger();
    const suite = donnees.prolongements?.[portDepart];
    if (!Array.isArray(suite) || !suite.length) return;
    // L’embarquement reprend exactement au dernier point du parcours terrestre.
    const indexEmbarquement = tronconsDepuisDepart(donnees, portDepart, depart).length;
    mode(true, null, portDepart + "-Abidjan", indexEmbarquement);
    if (lancer) lancerLectureDoc();
  };
  id("atlas-doc-continuer").addEventListener("click", () => {
    if (!actif || !donnees.prolongements?.[documentaire]?.length) return;
    window.ouvrirEmbarquementDocumentaire(documentaire, true);
    id("atlas-doc-lecture").focus({preventScroll:true});
  });
  id("atlas-doc-depart").addEventListener("click", () => {
    if (documentaire) changerSection(0);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspendreLectureDoc();
  });
  function suivrePosition(axe,fraction) {
    axeCourant=Number(axe)||1; fractionCourante=fraction||0;
    if (!actif || documentaire) return;
    position=localiser(axeCourant,fractionCourante);
    if(position && suivi.checked) {
      if(index!==position.index) changerSection(position.index);
      if(pointActif!==position.repere) {pointActif=position.repere; mettreFiche();}
    }
    dessinerCargo();
  }
  window.positionAtlasDetail=(axe,fraction) => {
    if (!international) suivrePosition(axe,fraction);
  };

  // Le panneau est déplacé sans clonage. Les identifiants, les commandes du SVG
  // et le plan des rues restent ainsi ceux du carnet régional d’origine.
  const emplacementLocal=document.createComment("Carnet de route");
  panneau.before(emplacementLocal);
  function ouvrirInternational(hote, contexte) {
    if (international===contexte) {
      if (!actif) {actif=true; dessiner();}
      return;
    }
    charger();
    if (!international) {
      suspendreLectureDoc();
      memoireLocale={actif,documentaire,depart,port,index,pointActif,zoomPoint,position,axeCourant,fractionCourante,
        suivi:suivi.checked,etatDoc,tempsDoc};
      hote.prepend(panneau);
      panneau.querySelector(".atlas-local-legende").append(id("dm-legende-partenaire"),id("dm-legende-liaison"));
    }
    international=contexte;
    auQuaiPrecedent=false;
    documentaire=null;
    donnees={...donneesRoutesCarte,points:contexte.points};
    depart=contexte.choix.origine; port=contexte.choix.port;
    actif=true; panneau.hidden=false; position=null; dernierLieuAnnonce=undefined;
    suivi.checked=true; suivi.disabled=false; suivi.closest("label").hidden=false;
    id("atlas-doc-commandes").hidden=true;
    id("atlas-local-statut").hidden=true;
    preparer();
  }
  function avancerInternational(axe,fraction,auQuai=false) {
    if (!international || !actif) return;
    // Dans la vue mondiale les formalités A3 se déroulent au départ et A4
    // parcourt le corridor entier. Sans port imposé, A4 reste au départ.
    if (auQuai && !auQuaiPrecedent) {suivi.checked=true; zoomPoint=false;}
    auQuaiPrecedent=auQuai;
    if (auQuai && international.premierApresPort < parcours.length) {
      const poste=parcours[international.premierApresPort];
      suivrePosition(poste.axe,0);
      return;
    }
    const geographique=axe<=3 || (axe===4 && !port) ? 1 : axe;
    suivrePosition(geographique,fraction);
  }
  function actualiserLegendeInternationale() {
    const hote=panneau.parentElement;
    const suite=section.prolongement===true, commerce=section.mode==="commerce" && section.coords.length>1;
    hote.classList.toggle("fond-mondial",Boolean(section.fondMondial));
    hote.classList.toggle("repere-isole",section.mode==="repere");
    id("dm-commerce").hidden=!suite;
    id("dm-credit-mondial").hidden=!section.fondMondial;
    id("dm-legende-liaison").hidden=!commerce;
    id("dm-legende-partenaire").hidden=!section.points.some(k=>donnees.points[k].type==="partenaire");
    if (!suite) return;
    id("dm-precision").textContent=voiciSource(section);
    const sources=id("dm-wits"), ligne=international.choix.observations?.[0];
    sources.replaceChildren();
    const liens=[...(section.sources || [])];
    if (ligne) {
      liens.push({nom:"WITS · déclaration commerciale",url:"https://wits.worldbank.org/trade/comtrade/en/country/ZAR/year/"+ligne.year+"/tradeflow/Exports/partner/ALL/product/"+ligne.code});
    }
    for (const s of liens) {
      const a=document.createElement("a");
      a.href=s.url; a.target="_blank"; a.rel="noopener"; a.textContent=s.nom;
      if (sources.childNodes.length) sources.append(" · ");
      sources.append(a);
    }
  }
  function fermerInternational() {
    if (!international) return;
    const local=memoireLocale;
    international=null; memoireLocale=null;
    for (const nom of ["dm-legende-partenaire","dm-legende-liaison"]) {
      const item=id(nom); item.hidden=true; panneau.parentElement.append(item);
    }
    emplacementLocal.after(panneau);
    donnees=donneesRoutesCarte;
    actif=local.actif; documentaire=local.documentaire;
    depart=departSelectionne(); port=formulaire.elements.port_transit.value;
    const memeTrajet=depart===local.depart && port===local.port;
    parcours=null; section=null; position=null; dernierLieuAnnonce=undefined;
    suivi.checked=memeTrajet?local.suivi:!documentaire;
    suivi.disabled=Boolean(documentaire); suivi.closest("label").hidden=Boolean(documentaire);
    id("atlas-doc-commandes").hidden=!documentaire;
    id("atlas-local-statut").hidden=!documentaire;
    panneau.hidden=!actif;
    axeCourant=memeTrajet?local.axeCourant:1;
    fractionCourante=memeTrajet?local.fractionCourante:0;
    if (actif) {
      preparer(memeTrajet?local.index:0);
      if (memeTrajet) {
        pointActif=local.pointActif; zoomPoint=local.zoomPoint;
        position=local.position; etatDoc=local.etatDoc; tempsDoc=local.tempsDoc;
        if (documentaire) commandesDoc();
        mettreFiche(); dessiner();
      }
    } else {
      document.dispatchEvent(new CustomEvent("atlas-repere",{detail:null}));
    }
  }
  window.carnetInternational={ouvrir:ouvrirInternational,avancer:avancerInternational,fermer:fermerInternational,
    suspendre() {if (international) actif=false;}};
  function mode(detail,cle,routeDocumentaire=null,indexInitial=null) {
    window.carnetInternational?.fermer();
    actif=detail;
    if (!detail || documentaire !== routeDocumentaire) suspendreLectureDoc();
    if(documentaire!==routeDocumentaire) {
      documentaire=routeDocumentaire; parcours=null; section=null; position=null;
      suivi.checked=!documentaire;
    }
    suivi.disabled=Boolean(documentaire);
    suivi.closest("label").hidden=Boolean(documentaire);
    id("atlas-doc-commandes").hidden=!documentaire;
    id("atlas-doc-continuer").hidden = !donnees?.prolongements?.[documentaire]?.length;
    const statut=id("atlas-local-statut");
    statut.hidden=!documentaire;
    const libelle = documentaire && estProlongementDocumentaire(documentaire) ?
      portDocumentaire(documentaire) + " → Abidjan" : documentaire;
    statut.textContent=documentaire ? "Corridor documentaire · "+libelle+" · sans prévision" : "";
    document.dispatchEvent(new CustomEvent("atlas-mode-local",{detail:{documentaire,mode:detail?"detail":"ensemble"}}));
    atlas.classList.toggle("mode-detail",detail);
    panneau.hidden=!detail;
    id("atlas-mode-detail").setAttribute("aria-pressed",String(detail));
    id("atlas-mode-ensemble").setAttribute("aria-pressed",String(!detail));
    if(!detail) {
      document.dispatchEvent(new CustomEvent("atlas-repere",{detail:null})); dernierLieuAnnonce=undefined; return;
    }
    if(!parcours) preparer(indexInitial ?? 0);
    else if (indexInitial !== null) changerSection(indexInitial);
    if(cle) {
      const i=parcours.findIndex(s=>s.points.includes(cle));
      if(i>=0) { suivi.checked=false; if(i!==index) changerSection(i); choisirPoint(cle); }
    }
    window.positionAtlasDetail(axeCourant,fractionCourante);
    mettreFiche(); dessiner();
  }
  window.ouvrirAtlasDetail=cle=>mode(true,cle);
  window.ouvrirAtlasDocumentaire=nom=>{
    charger();
    const base = portDocumentaire(nom);
    if (["Lobito", "Beira"].includes(base) &&
        (nom === base || donnees.prolongements?.[base]?.length)) mode(true,null,nom);
  };
  id("atlas-mode-detail").addEventListener("click",()=>mode(true));
  id("atlas-mode-ensemble").addEventListener("click",()=>mode(false));
  menu.addEventListener("change",()=>{suivi.checked=false; changerSection(menu.selectedIndex);});
  id("atlas-local-precedent").addEventListener("click",()=>{suivi.checked=false; changerSection(index-1);});
  id("atlas-local-suivant").addEventListener("click",()=>{suivi.checked=false; changerSection(index+1);});
  suivi.addEventListener("change",()=>{
    if(suivi.checked) {
      zoomPoint=false; suivrePosition(axeCourant,fractionCourante);
      mettreFiche(); dessiner();
    }
  });
  id("atlas-local-tout").addEventListener("click",()=>{zoomPoint=false; dessiner();});
  id("atlas-local-points").addEventListener("click",e=>{
    const b=e.target.closest("button[data-point]");
    if(b) choisirPoint(b.dataset.point);
  });
  lieux.addEventListener("click",e=>{
    const g=e.target.closest("[data-repere]");
    if(g) choisirPoint(g.dataset.repere);
  });
  document.addEventListener("lot-modifie",e=>{
    if (international) return;
    const prochain = e.detail.scenario.port_transit;
    const departChange = depart !== departSelectionne();
    depart = departSelectionne();
    if (documentaire && prochain !== port) {
      port = prochain; mode(true); return;
    }
    if (documentaire && !departChange) return;
    position = null; axeCourant = 1; fractionCourante = 0;
    if (departChange || prochain !== port) {
      port = prochain; parcours = null; section = null;
      if (!documentaire) suivi.checked = true;
      if (actif) preparer();
    } else if (suivi.checked && actif) changerSection(0);
    if (actif && !documentaire) window.positionAtlasDetail(1,0);
  });
  new ResizeObserver(()=>{if(actif) dessiner();}).observe(carte);
  if(location.hash==="#details-trajet") {
    const ouvrirDetailLocal = () => {
      if (!window.destinationMondeActive?.()) mode(true);
    };
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",ouvrirDetailLocal,{once:true});
    else ouvrirDetailLocal();
  }
})();
