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
  let index = 0; // repère géographique courant
  let axeCourant = 0;
  let resultats = [];
  let cleHypotheses = "";
  let delaisInitiaux = {};
  const nomsDelais = ["acheminement", "transit", "douane", "paiement"];
  const nomsAxes = ["Production et lot", "Contrat et prix", "Formalités RDC", "Transport terrestre",
    "Transit international", "Douane à destination", "Clôture financière"];
  const libelles = ["Métal contenu", "Valeur facturée", "Sortie autorisée de RDC", "Fin de l’acheminement terrestre",
    "Arrivée à destination", "Mainlevée estimée", "Paiement estimé"];
  const unites = ["t", "USD", "j", "j", "j", "j", "j"];
  let fraction = 0;
  let mode = "pret";
  let image = null;
  let instant = null;
  let detailActif = location.hash === "#details-trajet";
  let largeurZoom = 1;
  let prolongement = null;
  let paysArrivee = "";
  let auQuai = false;
  let transfert = null;
  let dernierAxe = 7;
  const titresCourts = ["Production", "Contrat", "Douane RDC", "Transport", "Transit", "Douane", "Paiement"];
  const etatsLecture = {pret: "Prêt", lecture: "En cours", pause: "En pause", termine: "Terminé"};
  let cadre = monde.viewBox;
  let coucheYangshan = null;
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
      forme.dataset.iso = pays.iso3;
      const titre = svg("title", {});
      titre.textContent = pays.name;
      forme.append(titre);
      parId("voyage-terres").append(forme);
      formes.set(pays.iso3, forme);
    }
    formes.get("COD").classList.add("voyage-origine");
    const paysVisibles = monde.countries.filter(p => formes.has(p.iso3)).sort((a,b) => a.name.localeCompare(b.name,"fr"));
    for (const pays of paysVisibles) parId("voyage-pays").add(new Option(pays.name, pays.iso3));
  }

  function definirParcours() {
    const routes = donneesRoutesCarte;
    const origine = routes.points[choix.origine];
    prolongement = prolongementLot(choix);
    etapes = [{...projeter(origine.lon, origine.lat), nom: choix.nomOrigine, role: "Départ", pays: "RDC", axe: 1}];
    troncons = [];
    const traces = parId("voyage-traces");
    traces.replaceChildren();

    function ajouterTroncon(axe, sections, lieu, role) {
      if (!sections.length) return;
      const points = [], longueurs = [], modes = [];
      let longueur = 0;
      const classe = axe === 4 ? "voyage-route" : "voyage-flux";
      for (const section of sections) {
        const coords = section.geometrie || [];
        if (section.mode === "repere" || coords.length < 2) continue;
        const trace = coords.map(([lon,lat]) => projeter(lon,lat));
        const chemin = trace.map(p => choix.iso3 === "CHN" ? p.x + "," + p.y : p.x.toFixed(2) + "," + p.y.toFixed(2)).join(" ");
        traces.append(svg("path", {d: "M" + chemin, class: classe}));
        for (let i = 0; i < trace.length; i++) {
          if (i) longueur += Math.hypot(trace[i].x - trace[i-1].x, trace[i].y - trace[i-1].y);
          longueurs.push(longueur);
          points.push(trace[i]);
        }
        modes.push({fin: longueur, mode: section.mode});
      }
      if (longueur > 0) troncons.push({axe, points, longueurs, modes});
      etapes.push({...projeter(lieu.lon, lieu.lat), nom: lieu.nom, pays: lieu.pays, role, axe});
    }

    if (choix.port) {
      const terres = tronconsDepuisDepart(routes, choix.port, choix.origine).filter(s => s.mode !== "mer");
      const port = routes.points[terres.at(-1).points.at(-1)];
      ajouterTroncon(4, terres, {...port, nom: choix.port}, choix.portSeulement ? "Arrivée au port" : "Embarquement");
    }
    for (const axe of [5,6]) {
      const sections = prolongement.sections.filter(s => Math.max(5, s.axe) === axe);
      if (!sections.length) continue;
      const identifiant = sections.at(-1).points.at(-1);
      const lieu = prolongement.indisponible ? prolongement.destination : (prolongement.points[identifiant] || routes.points[identifiant] || prolongement.destination);
      ajouterTroncon(axe, sections, lieu, prolongement.indisponible ? "Territoire déclaré" : axe === 5 && prolongement.sections.some(s => s.axe === 6) ? "Débarquement" : "Arrivée");
    }
    if (!choix.portSeulement && prolongement.indisponible && !etapes.some(e => e.axe >= 5)) {
      const repere = prolongement.destination;
      etapes.push({...projeter(repere.lon, repere.lat), nom: repere.nom, pays: repere.pays, role: "Territoire déclaré", axe: 5});
    }
    parId("voyage-legende-terre").hidden = !choix.port;
    if (choix.port) {
      const incomplet = paquet.international.corridors[choix.origine]?.[choix.port]?.distance_indicative;
      parId("voyage-type-corridor").textContent = incomplet ? "Corridor choisi · tracé en partie indicatif" : "Corridor choisi";
    }
    const fin = etapes.at(-1);
    const libelle = fin.nom + (fin.pays && fin.pays !== fin.nom ? " · " + fin.pays : "");
    const legende = parId("voyage-type-flux");
    const avecTrace = troncons.some(t => t.axe >= 5);
    parId("voyage-legende-flux").hidden = !avecTrace;
    legende.textContent = choix.port ? "Prolongement du scénario · tracé indicatif" : "Liaison commerciale de contexte";
    parId("voyage-source-route").hidden = !choix.port;
    parId("voyage-carte-titre").textContent = etapes.map(e => e.nom).join(" → ");
    const note = choix.portSeulement ? "Le lot rejoint le port de " + choix.port + ". Au quai, tu peux continuer vers Abidjan." :
      prolongement.indisponible ? [libelle, prolongement.motif || "Aucun trajet documenté vers ce territoire."].join(" · ") :
      !avecTrace ? "Le lot a déjà rejoint le lieu d’arrivée du scénario : " + libelle + "." :
      !choix.port ? "La liaison situe la relation commerciale entre la RDC et " + choix.nom + ". Le port de transit et l’acheminement du lot restent inconnus." :
      "Arrivée du scénario : " + libelle + ". Le tracé international et ses points de passage sont indicatifs.";
    parId("voyage-carte-note").textContent = note;
    parId("voyage-carte-description").textContent = note;
  }

  function cadrer() {
    if (!choix) return;
    const points = [...etapes, ...troncons.flatMap(t => t.points)];
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const gauche = Math.min(...xs), droite = Math.max(...xs), haut = Math.min(...ys), bas = Math.max(...ys);
    const cible = parId("voyage-cadrage").value;
    const ratio = 900 / 560;
    let largeur = Math.max(115, (droite - gauche) * 1.38, (bas - haut) * 1.45 * ratio);
    let centre = {x: (gauche + droite) / 2, y: (haut + bas) / 2};
    if (cible === "monde") {
      largeur = monde.viewBox[2];
      centre = {x: monde.viewBox[0] + largeur / 2, y: monde.viewBox[1] + monde.viewBox[3] / 2};
    } else if (cible.startsWith("repere-")) {
      centre = etapes[Number(cible.slice(7))];
      largeur = 125;
      if (choix.iso3 === "CHN" && centre === etapes.at(-1)) {
        const [o,s,e,n] = fondYangshan.bbox;
        const a=projeter(o,n), b=projeter(e,s);
        centre={x:(a.x+b.x)/2, y:(a.y+b.y)/2};
        largeur=Math.max(b.x-a.x,(b.y-a.y)*ratio)*1.15;
      }
    }
    const hauteur = largeur / ratio;
    cadre = [centre.x - largeur / 2, centre.y - hauteur / 2, largeur, hauteur];
    carte.setAttribute("viewBox", cadre.join(" "));
    dessinerReperes();
  }

  function positionCourante() {
    const troncon = troncons.find(s => s.axe === axeCourant);
    if (!troncon || mouvementReduit.matches || fraction >= 1) return etapes[index];
    const {points, longueurs} = troncon;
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
    const section = troncons.find(t => t.axe === axeCourant);
    const avance = mouvementReduit.matches ? 1 : fraction;
    const distance = section ? section.longueurs.at(-1) * avance : 0;
    const transport = section?.modes.find(s => s.fin >= distance)?.mode;
    const type = axeCourant === 7 ? "courrier" : transport === "mer" ? "ship" :
      ["terre", "route"].includes(transport) ? "truck" : "crate";
    if (marqueur.dataset.type !== type) {
      const dessin = type === "courrier" ? parId("courrier") : document.querySelector('#cargo [data-veh="' + type + '"]');
      marqueur.lastElementChild.replaceChildren(...[...dessin.children].map(noeud => noeud.cloneNode(true)));
      marqueur.dataset.type = type;
    }
  }

  function dessinerReperes() {
    const groupe = parId("voyage-points");
    groupe.replaceChildren();
    const rayon = cadre[2] * (mobile.matches ? .011 : .007);
    const taille = rayon * 2.5;
    const encres = ["#115140", "#245c75", "#81451e"];
    const actifs = etapes[index];
    etapes.forEach((e, i) => {
      const couleur = i === 0 ? encres[0] : (i === etapes.length - 1 ? encres[2] : encres[1]);
      const point = svg("circle", {cx: e.x, cy: e.y, r: rayon, fill: couleur, stroke: "#fff", "stroke-width": rayon * .35});
      const titre = svg("title", {});
      titre.textContent = e.role + " · " + e.nom;
      point.append(titre);
      groupe.append(point);
      if (choix.iso3 === "CHN" && (e.x < cadre[0] || e.x > cadre[0]+cadre[2] || e.y < cadre[1] || e.y > cadre[1]+cadre[3])) return;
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
    marqueur.append(svg("circle", {r: rayon * 1.8, fill: "#fff8e8", stroke: "#175849", "stroke-width": rayon * .32}));
    marqueur.append(svg("g", {transform: "scale(" + rayon * .17 + ")"}));
    const position = parId("voyage-position");
    position.setAttribute("visibility", prolongement.indisponible && axeCourant >= 5 ? "hidden" : "visible");
    position.replaceChildren(marqueur);
    deplacer();
  }

  function baseCalcul(axe) {
    if (axe <= 3) return "Modèle A" + axe + " · lots simulés";
    if (axe >= 5 && prolongement.indisponible) return "Acheminement indisponible";
    const cle = nomsDelais[axe - 4];
    const duree = parId("voyage-" + cle).valueAsNumber;
    if (!Number.isFinite(duree) || (duree < 0 && axe !== 7)) return "Hypothèse à renseigner";
    if (axe === 4 && choix.port && Number.isFinite(delaisInitiaux.acheminement) && duree === Number(delaisInitiaux.acheminement.toFixed(3))) return "Estimation selon la distance du corridor";
    return "Hypothèse du scénario";
  }

  function lireSortie(r) {
    if (r?.axe >= 5 && prolongement.indisponible) return "Indisponible";
    if (!r || !Number.isFinite(r.prevision)) return "À renseigner";
    return r.date_estimee ? dateLisible(r.date_estimee) : valeurLisible(r.prevision, r.unite);
  }

  function lireEntree(axe) {
    if (axe >= 6 && prolongement.indisponible) return "Indisponible";
    const r = resultats[axe - 1];
    if (!r || !Number.isFinite(r.entree_amont)) return "En attente";
    return axe <= 3 ? valeurLisible(r.entree_amont, axe === 1 ? "t" : unites[axe - 2]) : lireSortie(resultats[axe - 2]);
  }

  function remplirHypotheses() {
    const ref = paquet.international.delais_reference;
    const corridor = paquet.international.corridors[choix.origine]?.[choix.port];
    delaisInitiaux = {...ref, acheminement: corridor?.jours ?? null};
    for (const nom of nomsDelais) {
      const v = delaisInitiaux[nom];
      const champ = parId("voyage-" + nom);
      champ.disabled = Boolean(prolongement.indisponible && nom !== "acheminement");
      champ.value = !champ.disabled && Number.isFinite(v) ? Number(v.toFixed(3)) : "";
    }
    const calibre = Number.isFinite(corridor?.jours);
    parId("voyage-basis").textContent = calibre
      ? "A4 utilise la distance terrestre documentée du parcours (" + nombre(corridor.distance_km, 0) +
        " km) et un rythme calibré sur les lots simulés vers Durban et Dar es Salaam."
      : (choix.port ? "La distance complète jusqu’à " + choix.port + " est inconnue." : "Aucun port de transit n’est imposé.") +
        " Saisis le délai terrestre A4 ou utilise la médiane des lots simulés.";
    if (prolongement.indisponible) parId("voyage-basis").textContent += " A5 à A7 sont indisponibles. " + (prolongement.motif || "");
    parId("voyage-reference").hidden = calibre;
  }

  function calculer() {
    const delais = {};
    let erreurChamp = "";
    for (const nom of nomsDelais.slice(0, dernierAxe - 3)) {
      const input = parId("voyage-" + nom);
      const v = input.valueAsNumber;
      delais[nom] = !input.disabled && Number.isFinite(v) && input.validity.valid ? v : null;
      if (!input.validity.valid) erreurChamp = "Vérifie le délai dans le champ " + nom + ".";
      input.setAttribute("aria-invalid", String(!input.validity.valid));
    }
    const initial = delaisInitiaux.acheminement;
    if (Number.isFinite(initial) && delais.acheminement === Number(initial.toFixed(3))) delais.acheminement = initial;
    try {
      resultats = prevoirAxesMonde(paquet.modeles, lireFormulaire(), delais);
      parId("voyage-erreur").textContent = erreurChamp;
    } catch (e) {
      resultats = [];
      // Un paiement avant le début du lot ne rend pas invalides les six sorties amont.
      if (delais.paiement < 0) {
        try {
          resultats = prevoirAxesMonde(paquet.modeles, lireFormulaire(), {...delais, paiement: null});
          parId("voyage-paiement").setAttribute("aria-invalid", "true");
        } catch { /* Le formulaire du lot ou un autre jalon est aussi invalide. */ }
      }
      parId("voyage-erreur").textContent = e.message;
    }
    const corps = parId("voyage-resultats");
    corps.replaceChildren();
    resultats = resultats.slice(0, dernierAxe);
    const nb = resultats.filter(r => Number.isFinite(r.prevision)).length;
    parId("voyage-compteur").textContent = nb + " / " + dernierAxe;
    parId("voyage-resume-journal").textContent = choix.nomOrigine + " → " + choix.nom + " · " +
      nb + " / " + dernierAxe + " sorties calculées. Les dates sont affichées au jour civil le plus proche.";
    for (const [i, nom] of nomsAxes.slice(0, dernierAxe).entries()) {
      const a = i + 1, r = resultats[i], tr = corps.insertRow();
      const th = element("th", "A" + a + " · " + nom);
      th.scope = "row";
      tr.append(th);
      tr.insertCell().append(element("strong", lireEntree(a)), element("small", a === 1 ? "Masse nette du lot" : "Sortie de A" + i));
      const sortie = tr.insertCell();
      sortie.append(element("strong", lireSortie(r)));
      if (r?.date_estimee) sortie.append(element("small", valeurLisible(r.prevision, "j") + " depuis le lot"));
      const source = tr.insertCell();
      source.append(document.createTextNode(baseCalcul(a)));
      const duree = delais[nomsDelais[a - 4]];
      if (a >= 4 && Number.isFinite(duree)) {
        source.append(element("small", (duree >= 0 ? "+" : "") + nombre(duree, 3) + " j depuis A" + i));
      }
    }
  }

  function actualiser() {
    const e = etapes[index];
    const r = resultats[axeCourant - 1];
    const debut = axeCourant === 0;
    const rang = debut ? "Avant le départ" : (axeCourant <= 3 ? "Modèle A" : "Axe A") + axeCourant + " sur " + dernierAxe;
    parId("voyage-rang").textContent = rang;
    parId("voyage-etat").textContent = etatsLecture[mode];
    parId("voyage-lieu").textContent = debut ? "Lot prêt à " + choix.nomOrigine : nomsAxes[axeCourant - 1];
    parId("voyage-detail").textContent = debut || axeCourant <= 3 ? choix.nomOrigine + " · RDC" :
      axeCourant === 4 ? (choix.port ? choix.nomOrigine + " → " + choix.port : "Acheminement · port libre") :
      axeCourant === 5 ? (choix.port || choix.nomOrigine) + " → " + e.nom :
      [e.nom, e.pays].filter(Boolean).join(" · ");
    const masse = lireFormulaire().masse_nette_t;
    const mesure = axeCourant === 5 && etapes.some(p => p.axe === 6) ? "Arrivée au débarquement" : libelles[axeCourant - 1];
    parId("voyage-libelle").textContent = debut ? "Masse du lot" : mesure + " · " + (axeCourant <= 3 ? "prévision" : "scénario");
    parId("voyage-sortie").textContent = debut ? (Number.isFinite(masse) ? valeurLisible(masse, "t") : "–") : lireSortie(r);
    parId("voyage-precision-sortie").textContent = r?.date_estimee ? valeurLisible(r.prevision, "j") + " depuis la date du lot" : "";
    parId("voyage-entree").hidden = debut;
    parId("voyage-source-entree").textContent = axeCourant === 1 ? "Masse du lot" : "Entrée reçue de A" + (axeCourant - 1);
    parId("voyage-valeur-entree").textContent = debut ? "" : lireEntree(axeCourant);
    let explication;
    if (debut) explication = choix.portSeulement
      ? "Les quatre premiers axes suivent le lot jusqu’au port. Au quai, tu peux prolonger le trajet vers Abidjan."
      : "Lance le parcours pour suivre les sept axes en continu. « Étape suivante » permet de les déclencher un par un.";
    else if (axeCourant <= 3) explication = paquet.modeles[axeCourant - 1].definition;
    else if (axeCourant >= 5 && prolongement.indisponible) explication = prolongement.motif || "Aucun trajet documenté vers ce territoire.";
    else if (!Number.isFinite(r?.prevision)) explication = "Renseigne les délais manquants dans « Hypothèses de délai du scénario » pour calculer ce jalon et les suivants.";
    else explication = baseCalcul(axeCourant) + " · " + (axeCourant === 4 ? "Le délai terrestre s’ajoute à la date de sortie de RDC." :
      axeCourant === 5 ? "Le délai de transit s’ajoute à la date de fin d’acheminement." :
      axeCourant === 6 ? "Le délai de dédouanement s’ajoute à la date d’arrivée." : "Le règlement peut intervenir avant ou après la mainlevée.");
    parId("voyage-methode").textContent = explication;
    parId("voyage-transmission").textContent = debut ? "Premier modèle · A1 Production et lot" :
      prolongement.indisponible && axeCourant >= 4 ? "Acheminement international indisponible" :
      choix.portSeulement && axeCourant === 4 ? "Fin du trajet terrestre · " + choix.port :
      axeCourant === 7 ? "Fin de la chaîne · Paiement estimé" : "Prochaine entrée → A" + (axeCourant + 1) + " · " + nomsAxes[axeCourant];
    const lien = parId("voyage-lien-axe");
    lien.hidden = debut;
    lien.href = "index.html#axe-" + (axeCourant || 1);
    parId("voyage-annonce").textContent = [rang, parId("voyage-lieu").textContent, parId("voyage-sortie").textContent].join(" · ");
    for (const [i, item] of [...parId("voyage-reperes").children].entries()) {
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    for (const [i, li] of [...parId("voyage-axes").children].entries()) {
      li.hidden = i >= dernierAxe;
      if (li.hidden) continue;
      const ligne = parId("voyage-resultats").rows[i];
      const bouton = li.querySelector("button");
      const fait = i + 1 < axeCourant || mode === "termine";
      li.classList.toggle("fait", fait);
      li.classList.toggle("actif", i + 1 === axeCourant && !fait);
      bouton.firstChild.textContent = "A" + (i + 1) + (fait ? " ✓" : "");
      if (i + 1 === axeCourant) {
        bouton.setAttribute("aria-current", "step");
        ligne.setAttribute("aria-current", "step");
      } else {
        bouton.removeAttribute("aria-current");
        ligne.removeAttribute("aria-current");
      }
    }
    parId("voyage-axes").style.setProperty("--avance", fraction);
    dessinerReperes();
    document.dispatchEvent(new CustomEvent("voyage-monde-etat", {detail: {etat: mode,
      derniere: axeCourant === dernierAxe, peutContinuer: Boolean(choix.portSeulement && mode === "termine")}}));
    document.dispatchEvent(new CustomEvent("voyage-monde-axe", {detail: contexteCarte()}));
  }

  function arreter() {
    if (image !== null) cancelAnimationFrame(image);
    image = null;
    instant = null;
  }

  function allerA(axe, nouvelEtat, repriseQuai = false) {
    arreter();
    auQuai = repriseQuai;
    axeCourant = Math.max(0, Math.min(axe, dernierAxe));
    index = Math.max(0, etapes.findLastIndex(e => e.axe <= axeCourant));
    // Le dernier acheminement reste animé jusqu’au quai avant d’offrir la continuation.
    const terreEnLecture = choix.portSeulement && nouvelEtat === "lecture";
    mode = axeCourant === dernierAxe && !terreEnLecture ? "termine" : nouvelEtat;
    fraction = mode === "lecture" ? 0 : 1;
    actualiser();
  }

  function animer(maintenant) {
    if (mode !== "lecture") return;
    const delta = instant === null ? 0 : Math.min(maintenant - instant, 200);
    instant = maintenant;
    fraction = Math.min(1, fraction + delta * Number(parId("atlas-vitesse").value) / dureeTroncon);
    deplacer();
    parId("voyage-axes").style.setProperty("--avance", fraction);
    if (detailActif) document.dispatchEvent(new CustomEvent("voyage-monde-progression", {detail: contexteCarte()}));
    if (fraction >= 1) {
      if (axeCourant === dernierAxe) allerA(dernierAxe, "termine");
      else allerA(axeCourant + 1, "lecture");
    }
    if (mode === "lecture") image = requestAnimationFrame(animer);
  }

  window.lectureVoyageMonde = action => {
    if (!choix) return;
    if (action === "depart") return allerA(0, "pret");
    if (action === "suivante") {
      if (choix.portSeulement && mode === "termine") {
        transfert = {port: choix.port, metal: choix.metal, origine: choix.origine, delai: parId("voyage-acheminement").value};
        document.dispatchEvent(new CustomEvent("voyage-continuer-abidjan", {detail: {port: choix.port, origine: choix.origine}}));
        transfert = null;
      } else allerA(axeCourant + 1, "pause");
      return;
    }
    if (action === "pause" || (action === "lecture" && mode === "lecture")) {
      if (mode === "lecture") {
        arreter();
        mode = "pause";
        actualiser();
      }
      return;
    }
    if (action === "lecture") {
      if (axeCourant === 0 || mode === "termine") allerA(1, "lecture");
      else if (fraction >= 1) allerA(axeCourant + 1, "lecture");
      else {mode = "lecture"; actualiser();}
      if (mode === "lecture") image = requestAnimationFrame(animer);
    }
  };

  window.reprendreVoyageAuPort = () => {
    if (!choix?.port || choix.portSeulement) return;
    if (transfert?.port === choix.port && transfert.origine === choix.origine && transfert.metal === choix.metal) {
      parId("voyage-acheminement").value = transfert.delai;
      calculer();
    }
    transfert = null;
    allerA(4, "pause", true);
  };

  function afficherDeclarations() {
    const lignes = choix.observations.slice().sort((a, b) => b.year - a.year || b.kusd - a.kusd);
    panneau.querySelector(".voyage-commerce").hidden = !lignes.length;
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
    formes.get(paysArrivee)?.classList.remove("voyage-destination");
    choix = suivant;
    panneau.hidden = !choix;
    if (!choix) {
      document.dispatchEvent(new CustomEvent("voyage-monde-axe", {detail: {axe: 0, choix: null}}));
      return;
    }
    dernierAxe = choix.portSeulement ? 4 : 7;
    parId("voyage-axes").dataset.total = dernierAxe;
    for (const nom of nomsDelais.slice(1)) parId("voyage-" + nom).closest("label").hidden = Boolean(choix.portSeulement);

    if (!formes.size) construireFond();
    const avecYangshan = choix.iso3 === "CHN";
    if (avecYangshan && !coucheYangshan) {
      coucheYangshan = fondYangshan.dessiner(parId("voyage-terres"), coord => {
        const p=projeter(...coord);
        return [p.x,p.y];
      }, "#deeff0", "#f1bd88");
    }
    if (coucheYangshan) coucheYangshan.style.display = avecYangshan ? "" : "none";
    fondYangshan.credit(parId("voyage-credit-yangshan"),avecYangshan);
    paysArrivee = choix.portSeulement ? monde.countries.find(p => p.name === choix.pointArrivee?.pays)?.iso3 : choix.iso3;
    formes.get(paysArrivee)?.classList.add("voyage-destination");
    definirParcours();
    parId("voyage-hypotheses-aide").hidden = Boolean(choix.portSeulement || prolongement.indisponible);
    const liste = parId("voyage-reperes");
    liste.replaceChildren(...etapes.map(e => {
      const groupe = element("div"), bouton = element("button");
      bouton.type = "button";
      const poste = element("span", e.role);
      poste.className = "atlas-label";
      bouton.append(poste, element("strong", e.nom), element("small", e.pays));
      bouton.addEventListener("click", () => allerA(e.axe, "pause"));
      groupe.append(bouton);
      return groupe;
    }));
    const selecteur = parId("voyage-cadrage");
    while (selecteur.options.length > 2) selecteur.remove(2);
    etapes.forEach((e, i) => selecteur.add(new Option(e.role + " · " + e.nom, "repere-" + i)));
    selecteur.value = "parcours";
    zoomer(1);
    identifier("");
    index = 0;
    axeCourant = 0;
    fraction = 1;
    const cle = [choix.iso3, choix.origine, choix.port, choix.metal].join("/");
    if (cle !== cleHypotheses) {
      cleHypotheses = cle;
      remplirHypotheses();
    }
    calculer();
    cadrer();
    afficherDeclarations();
    allerA(0, "pret");
    window.choisirVueVoyageMonde(detailActif);
  };

  for (const [i, nom] of nomsAxes.entries()) {
    const bouton = element("button");
    bouton.type = "button";
    const li = element("li");
    bouton.setAttribute("aria-label", "A" + (i + 1) + " · " + nom);
    bouton.append(element("span", "A" + (i + 1)), document.createTextNode(titresCourts[i]));
    li.append(bouton);
    bouton.addEventListener("click", () => allerA(i + 1, "pause"));
    parId("voyage-axes").append(li);
  }
  function recalculer() {
    if (!choix) return;
    calculer();
    allerA(axeCourant, axeCourant ? "pause" : "pret");
  }
  for (const nom of nomsDelais) parId("voyage-" + nom).addEventListener("input", recalculer);
  parId("voyage-reference").addEventListener("click", () => {
    parId("voyage-acheminement").value = paquet.international.delais_reference.acheminement;
    recalculer();
  });
  parId("voyage-reinitialiser-delais").addEventListener("click", () => {
    remplirHypotheses();
    recalculer();
  });
  function contexteCarte() {
    return {axe: axeCourant, choix, etat: mode, fraction, prolongement, auQuai};
  }
  window.choisirVueVoyageMonde = detail => {
    detailActif = Boolean(detail);
    const ensemble = parId("voyage-ensemble");
    const carnet = parId("detail-monde");
    if (ensemble.hidden === detailActif && carnet.hidden === !detailActif) return;
    ensemble.hidden = detailActif;
    carnet.hidden = !detailActif;
    parId("voyage-vue-ensemble").setAttribute("aria-pressed", String(!detailActif));
    parId("voyage-ouvrir-detail").setAttribute("aria-pressed", String(detailActif));
    document.dispatchEvent(new CustomEvent("voyage-monde-vue", {detail: {...contexteCarte(), detail: detailActif}}));
  };
  parId("voyage-vue-ensemble").addEventListener("click", () => window.choisirVueVoyageMonde(false));
  parId("voyage-ouvrir-detail").addEventListener("click", () => window.choisirVueVoyageMonde(true));

  function identifier(code) {
    parId("voyage-terres").querySelector("[data-selectionne]")?.removeAttribute("data-selectionne");
    formes.get(code)?.setAttribute("data-selectionne", "");
    if (coucheYangshan) coucheYangshan.setAttribute("fill",code==="CHN" ? "#ffe59e" : "#f1bd88");
    parId("voyage-pays").value = code;
    const pays = paysParCode.get(code);
    const role = code === "COD" ? "Départ du lot" : code === paysArrivee ? "Destination du lot" : "";
    parId("voyage-identification").textContent = pays ? [pays.name,role].filter(Boolean).join(" · ") : "Tu peux aussi toucher un pays sur la carte.";
  }
  parId("voyage-terres").addEventListener("click", e => {if (e.target.dataset.iso) identifier(e.target.dataset.iso);});
  parId("voyage-pays").addEventListener("change", e => identifier(e.target.value));
  function zoomer(facteur) {
    const fenetre = parId("voyage-fenetre");
    const x = (fenetre.scrollLeft + fenetre.clientWidth / 2) / largeurZoom;
    const y = (fenetre.scrollTop + fenetre.clientHeight / 2) / largeurZoom;
    largeurZoom = Math.min(3, Math.max(1,facteur));
    fenetre.style.setProperty("--largeur-atlas", largeurZoom * 100 + "%");
    parId("voyage-echelle").textContent = largeurZoom * 100 + " %";
    parId("voyage-moins").disabled = largeurZoom === 1;
    parId("voyage-plus").disabled = largeurZoom === 3;
    fenetre.scrollTo(x * largeurZoom - fenetre.clientWidth / 2, y * largeurZoom - fenetre.clientHeight / 2);
  }
  parId("voyage-cadrage").addEventListener("change", () => {zoomer(1); cadrer();});
  parId("voyage-moins").addEventListener("click", () => zoomer(largeurZoom - .5));
  parId("voyage-plus").addEventListener("click", () => zoomer(largeurZoom + .5));
  mobile.addEventListener?.("change", cadrer);
})();
