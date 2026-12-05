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
    const point = choix.pointArrivee ? projeter(choix.pointArrivee.lon, choix.pointArrivee.lat) : destination;
    const fin = {x: point.x, y: point.y, nom: choix.nom, role: choix.pointArrivee ? "Arrivée du scénario" : "Destination commerciale",
      detail: choix.pointArrivee ? "Le point d’arrivée du dossier se trouve au port d’Abidjan." :
        "La RDC déclare des exportations vers ce partenaire. Les valeurs par produit et par année figurent sous la carte."};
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
    const legendeTerre = parId("voyage-legende-terre");
    legendeTerre.hidden = !choix.port;
    if (choix.port) {
      const incomplet = paquet.international.corridors[choix.origine]?.[choix.port]?.distance_indicative;
      parId("voyage-type-corridor").textContent = incomplet ? "Corridor choisi · tracé en partie indicatif" : "Corridor choisi";
    }
    parId("voyage-source-route").hidden = !choix.port;
    parId("voyage-carte-titre").textContent = etapes.map(e => e.nom).join(" → ");
    parId("voyage-type-flux").textContent = choix.pointArrivee ? "Liaison internationale schématique" : "Liaison commerciale schématique";
    parId("voyage-carte-note").textContent = choix.pointArrivee
      ? "Le repère final situe le port d’Abidjan, destination du dossier pédagogique. Les pointillés illustrent la liaison entre les deux ports."
      : "Le repère situe le pays ou territoire déclaré. Le lieu de livraison et le trajet international précis restent inconnus.";
    parId("voyage-carte-description").textContent = choix.pointArrivee ? "Corridor terrestre choisi et liaison indicative vers le port d’Abidjan." : choix.port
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
    const enMouvement = (axeCourant === 4 && choix.port) || axeCourant === 5;
    if (!enMouvement || mouvementReduit.matches || fraction >= 1) return etapes[index];
    const {points, longueurs} = troncons[index - 1];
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

  function baseCalcul(axe) {
    if (axe <= 3) return "Modèle A" + axe + " · lots simulés";
    const cle = nomsDelais[axe - 4];
    const duree = parId("voyage-" + cle).valueAsNumber;
    if (!Number.isFinite(duree) || (duree < 0 && axe !== 7)) return "Hypothèse à renseigner";
    if (axe === 4 && choix.port && Number.isFinite(delaisInitiaux.acheminement) && duree === Number(delaisInitiaux.acheminement.toFixed(3))) return "Estimation selon la distance du corridor";
    return "Hypothèse du scénario";
  }

  function lireSortie(r) {
    if (!r || !Number.isFinite(r.prevision)) return "À renseigner";
    return r.date_estimee ? dateLisible(r.date_estimee) : valeurLisible(r.prevision, r.unite);
  }

  function lireEntree(axe) {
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
      parId("voyage-" + nom).value = Number.isFinite(v) ? Number(v.toFixed(3)) : "";
    }
    const calibre = Number.isFinite(corridor?.jours);
    parId("voyage-basis").textContent = calibre
      ? "A4 utilise la distance terrestre documentée du parcours (" + nombre(corridor.distance_km, 0) +
        " km) et un rythme calibré sur les lots simulés vers Durban et Dar es Salaam."
      : (choix.port ? "La distance complète jusqu’à " + choix.port + " est inconnue." : "Aucun port de transit n’est imposé.") +
        " Saisis le délai terrestre A4 ou utilise la médiane des lots simulés.";
    parId("voyage-reference").hidden = calibre;
  }

  function calculer() {
    const delais = {};
    let erreurChamp = "";
    for (const nom of nomsDelais) {
      const input = parId("voyage-" + nom);
      const v = input.valueAsNumber;
      delais[nom] = Number.isFinite(v) && input.validity.valid ? v : null;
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
    const nb = resultats.filter(r => Number.isFinite(r.prevision)).length;
    parId("voyage-resume-journal").textContent = choix.nomOrigine + " → " + choix.nom + " · " +
      nb + " / 7 sorties calculées. Les dates sont affichées au jour civil le plus proche.";
    for (const [i, nom] of nomsAxes.entries()) {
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
    parId("voyage-rang").textContent = debut ? "Avant le départ" : "Axe A" + axeCourant + " / 7 · " + e.role;
    parId("voyage-lieu").textContent = debut ? "Lot prêt à " + choix.nomOrigine : nomsAxes[axeCourant - 1];
    parId("voyage-detail").textContent = debut ? "Choisis un axe ou lance la lecture. Le journal présente les sept sorties de ce lot." :
      axeCourant === 7 ? "Règlement du lot · " + choix.nom : e.nom;
    parId("voyage-mesure").hidden = debut;
    parId("voyage-entree").hidden = debut;
    if (!debut) {
      parId("voyage-libelle").textContent = libelles[axeCourant - 1];
      parId("voyage-sortie").textContent = lireSortie(r);
      parId("voyage-precision-sortie").textContent = r?.date_estimee ? valeurLisible(r.prevision, "j") + " depuis le lot" : "";
      parId("voyage-entree").textContent = (axeCourant === 1 ? "Masse nette du lot" : "Entrée de A" + (axeCourant - 1)) +
        " · " + lireEntree(axeCourant);
    }
    parId("voyage-methode").textContent = debut ? "A1 à A3 utilisent les modèles du lot. Les dates suivantes dépendent du corridor et des délais du scénario." : baseCalcul(axeCourant);
    for (const [i, item] of [...parId("voyage-reperes").children].entries()) {
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    for (const [i, bouton] of [...parId("voyage-axes").children].entries()) {
      const ligne = parId("voyage-resultats").rows[i];
      bouton.classList.toggle("fait", i + 1 < axeCourant);
      if (i + 1 === axeCourant) {
        bouton.setAttribute("aria-current", "step");
        ligne.setAttribute("aria-current", "step");
      } else {
        bouton.removeAttribute("aria-current");
        ligne.removeAttribute("aria-current");
      }
    }
    dessinerReperes();
    document.dispatchEvent(new CustomEvent("voyage-monde-etat", {detail: {etat: mode, derniere: axeCourant === 7}}));
    document.dispatchEvent(new CustomEvent("voyage-monde-axe", {detail: {axe: axeCourant, choix}}));
  }

  function arreter() {
    if (image !== null) cancelAnimationFrame(image);
    image = null;
    instant = null;
  }

  function allerA(axe, nouvelEtat) {
    arreter();
    axeCourant = axe;
    index = axe >= 5 ? etapes.length - 1 : (axe === 4 && choix.port ? 1 : 0);
    mode = axe === 7 ? "termine" : nouvelEtat;
    fraction = mode === "lecture" ? 0 : 1;
    actualiser();
  }

  function animer(maintenant) {
    if (mode !== "lecture") return;
    const delta = instant === null ? 0 : Math.min(maintenant - instant, 200);
    instant = maintenant;
    fraction = Math.min(1, fraction + delta * Number(parId("atlas-vitesse").value) / dureeTroncon);
    deplacer();
    if (fraction >= 1) allerA(axeCourant + 1, "lecture");
    if (mode === "lecture") image = requestAnimationFrame(animer);
  }

  window.lectureVoyageMonde = action => {
    if (!choix) return;
    if (action === "depart") return allerA(0, "pret");
    if (action === "suivante") return allerA(Math.min(axeCourant + 1, 7), "pause");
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
    if (choix) formes.get(choix.iso3)?.classList.remove("voyage-destination");
    choix = suivant;
    panneau.hidden = !choix;
    if (!choix) {
      document.dispatchEvent(new CustomEvent("voyage-monde-axe", {detail: {axe: 0, choix: null}}));
      return;
    }
    if (!formes.size) construireFond();
    formes.get(choix.iso3)?.classList.add("voyage-destination");
    definirParcours();
    const liste = parId("voyage-reperes");
    liste.replaceChildren(...etapes.map((e, i) => {
      const li = element("li"), bouton = element("button", e.nom);
      bouton.type = "button";
      bouton.append(element("small", e.role));
      const axe = i === 0 ? 1 : i === etapes.length - 1 ? 5 : 4;
      bouton.addEventListener("click", () => allerA(axe, "pause"));
      li.append(bouton);
      return li;
    }));
    index = 0;
    axeCourant = 0;
    fraction = 1;
    mondeEntier = false;
    const cle = [choix.iso3, choix.origine, choix.port, choix.metal].join("/");
    if (cle !== cleHypotheses) {
      cleHypotheses = cle;
      remplirHypotheses();
    }
    calculer();
    cadrer();
    afficherDeclarations();
    allerA(0, "pret");
  };

  for (const [i, nom] of nomsAxes.entries()) {
    const bouton = element("button");
    bouton.type = "button";
    bouton.append(element("b", "A" + (i + 1)), element("span", nom));
    bouton.addEventListener("click", () => allerA(i + 1, "pause"));
    parId("voyage-axes").append(bouton);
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
  parId("voyage-cadrage").addEventListener("click", () => {
    mondeEntier = !mondeEntier;
    cadrer();
  });
  mobile.addEventListener?.("change", cadrer);
})();
