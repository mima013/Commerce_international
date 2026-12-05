// Les deux cartes projettent le même extrait WGS84. Le rectangle de mer
// remplace uniquement l’emprise couverte par le trait de côte détaillé.
const fondYangshan = (() => {
  const ns = "http://www.w3.org/2000/svg";
  const donnees = JSON.parse(document.getElementById("yangshan-geographie").textContent);
  const [ouest,sud,est,nord] = donnees.bbox;
  const couche = document.createElementNS(ns,"svg");
  couche.setAttribute("viewBox", [ouest,-nord,est-ouest,nord-sud].join(" "));
  couche.setAttribute("preserveAspectRatio","none");
  couche.setAttribute("overflow","hidden");
  couche.setAttribute("aria-hidden","true");
  couche.setAttribute("data-fond","yangshan");

  function chemin(geometrie) {
    const ferme = geometrie.type.includes("Polygon");
    const lignes = geometrie.type === "Polygon" || geometrie.type === "MultiLineString" ? geometrie.coordinates :
      geometrie.type === "MultiPolygon" ? geometrie.coordinates.flat() : [geometrie.coordinates];
    return lignes.map(ligne => ligne.map(([lon,lat],i) =>
      (i ? "L" : "M") + lon + "," + (-lat)
    ).join("") + (ferme ? "Z" : "")).join("");
  }

  for (const [type, elements] of [["terre",donnees.terres],["quai",donnees.quais]]) {
    for (const objet of elements) {
      const forme = document.createElementNS(ns,"path");
      forme.setAttribute("d",chemin(objet.geometry));
      forme.setAttribute("data-couche",type);
      forme.setAttribute("fill-rule","evenodd");
      if (type === "quai") {
        const surface = objet.geometry.type.includes("Polygon");
        forme.setAttribute("fill",surface ? "#c6ad87" : "none");
        forme.setAttribute("stroke","#715d48");
        forme.setAttribute("stroke-width",".8");
        forme.setAttribute("vector-effect","non-scaling-stroke");
        if (objet.nom) {
          const titre=document.createElementNS(ns,"title");
          titre.textContent=objet.nom;
          forme.append(titre);
        }
      }
      forme.dataset.iso="CHN";
      couche.append(forme);
    }
  }

  function contient(lon,lat) {
    return lon>=ouest && lon<=est && lat>=sud && lat<=nord;
  }
  function dessiner(parent, projeter, ocean, terre) {
    const [x,y] = projeter([ouest,nord]), [u,v] = projeter([est,sud]);
    const calque = couche.cloneNode(true);
    calque.setAttribute("x",x); calque.setAttribute("y",y);
    calque.setAttribute("width",u-x); calque.setAttribute("height",v-y);
    calque.setAttribute("fill",terre);
    const eau = document.createElementNS(ns,"rect");
    eau.setAttribute("x",ouest); eau.setAttribute("y",-nord);
    eau.setAttribute("width",est-ouest); eau.setAttribute("height",nord-sud); eau.setAttribute("fill",ocean);
    calque.prepend(eau);
    parent.append(calque);
    return calque;
  }
  function credit(element, visible) {
    element.hidden=!visible;
    if (!visible || element.childElementCount) return;
    element.append(" · ");
    const temoin=document.createElement("i");
    temoin.className="legende-terre-plein"; temoin.setAttribute("aria-hidden","true");
    element.append(temoin," Terre-pleins de Yangshan · ");
    donnees.sources.forEach((s,i) => {
      if (i) element.append(" · ");
      const a=document.createElement("a");
      a.textContent=s.nom; a.href=s.url; a.target="_blank"; a.rel="noopener";
      element.append(a);
    });
  }
  return {bbox:donnees.bbox,contient,dessiner,credit};
})();
