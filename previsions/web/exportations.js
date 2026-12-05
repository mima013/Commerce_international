(() => {
  const donnees = JSON.parse(parId("donnees-exportations").textContent);
  const monde = JSON.parse(parId("monde-exportations").textContent);
  const annees = donnees.years.slice().sort((a, b) => b - a);
  const periode = parId("exp-periode");
  const metal = parId("exp-metal");
  const partenaire = parId("exp-partenaire");
  const carte = parId("exp-carte");
  const fiche = parId("exp-fiche-contenu");
  const corps = parId("exp-classement-lignes");
  const formatCompact = new Intl.NumberFormat("fr-FR", {notation: "compact", maximumFractionDigits: 2});
  const formes = new Map();
  const reperesPays = new Map(monde.countries.map(pays => [pays.iso3, pays]));
  let classement = [];
  let parPays = new Map();
  let total = 0;

  function part(montant) {
    if (!total) return "—";
    const fraction = 100 * montant / total;
    return fraction > 0 && fraction < .01 ? "< 0,01 %" : nombre(fraction, 2) + " %";
  }

  function valeur(kusd) {
    return kusd === 0 ? "0 USD après arrondi" : nombre(kusd * 1000, 0) + " USD";
  }

  function svg(nom, attributs) {
    const noeud = document.createElementNS("http://www.w3.org/2000/svg", nom);
    for (const [cle, valeur] of Object.entries(attributs)) noeud.setAttribute(cle, valeur);
    return noeud;
  }

  function construireCarte() {
    carte.setAttribute("viewBox", monde.viewBox.join(" "));
    const terres = svg("g", {});
    const reperes = svg("g", {});
    carte.append(terres, reperes);
    for (const pays of monde.countries) {
      const origine = pays.iso3 === "COD";
      const forme = pays.d ? svg("path", {d: pays.d}) : svg("circle", {cx: pays.x, cy: pays.y, r: 3.8});
      forme.setAttribute("class", "exp-pays" + (pays.d ? "" : " exp-micro"));
      (pays.d ? terres : reperes).append(forme);
      if (origine) {
        forme.classList.add("exp-rdc");
        const titre = svg("title", {});
        titre.textContent = "République démocratique du Congo · origine";
        forme.append(titre);
        const etiquette = svg("text", {x: pays.x, y: pays.y, "class": "exp-etiquette", "aria-hidden": "true"});
        etiquette.textContent = "RDC";
        carte.append(etiquette);
      } else {
        formes.set(pays.iso3, {forme, micro: !pays.d});
      }
    }
  }

  function placerEtiquette() {
    const punaise = parId("exp-punaise");
    const pays = reperesPays.get(partenaire.value);
    punaise.hidden = !pays;
    if (!pays) return;
    const [x, y, largeur, hauteur] = monde.viewBox;
    punaise.style.setProperty("--exp-x", 100 * (pays.x - x) / largeur + "%");
    punaise.style.setProperty("--exp-y", 100 * (pays.y - y) / hauteur + "%");
    punaise.firstElementChild.textContent = donnees.partners[pays.iso3];
  }

  function colorerCarte() {
    placerEtiquette();
    for (const [iso, {forme, micro}] of formes) {
      const pays = parPays.get(iso);
      forme.classList.toggle("exp-actif", Boolean(pays));
      forme.classList.toggle("exp-choisi", Boolean(pays && iso === partenaire.value));
      forme.setAttribute("display", !pays && micro ? "none" : "inline");
      if (pays) {
        const texte = donnees.partners[iso] + " · " + valeur(pays.montant);
        forme.dataset.partenaire = iso;
        forme.setAttribute("role", "button");
        forme.setAttribute("tabindex", "0");
        forme.setAttribute("aria-label", texte);
        forme.setAttribute("aria-pressed", String(iso === partenaire.value));
        const titre = svg("title", {});
        titre.textContent = texte;
        forme.replaceChildren(titre);
      } else {
        delete forme.dataset.partenaire;
        for (const a of ["role", "tabindex", "aria-label", "aria-pressed"]) forme.removeAttribute(a);
        forme.replaceChildren();
      }
    }
  }

  function remplirClassement() {
    corps.replaceChildren();
    for (const [index, pays] of classement.entries()) {
      const ligne = corps.insertRow();
      ligne.dataset.iso = pays.iso;
      ligne.insertCell().textContent = String(index + 1);
      const titre = element("th");
      titre.scope = "row";
      const bouton = element("button", donnees.partners[pays.iso]);
      bouton.type = "button";
      bouton.dataset.partenaire = pays.iso;
      titre.append(bouton);
      ligne.append(titre);
      const metaux = new Set(pays.lignes.map(ligne => donnees.products[ligne.code].metal));
      ligne.insertCell().textContent = metaux.size > 1 ? "Cuivre et cobalt" : (metaux.has("cuivre") ? "Cuivre" : "Cobalt");
      ligne.insertCell().textContent = nombre(pays.montant * 1000, 0);
      ligne.insertCell().textContent = part(pays.montant);
    }
  }

  function afficherApercu() {
    const liste = element("ol", undefined, "exp-apercu");
    for (const pays of classement.slice(0, 3)) {
      const item = element("li");
      const bouton = element("button");
      bouton.type = "button";
      bouton.dataset.partenaire = pays.iso;
      const enTete = element("span");
      enTete.append(element("b", donnees.partners[pays.iso]), element("small", part(pays.montant)));
      const jauge = element("div", undefined, "exp-jauge");
      jauge.setAttribute("aria-hidden", "true");
      const barre = element("i");
      barre.style.width = (total ? 100 * pays.montant / total : 0) + "%";
      jauge.append(barre);
      bouton.append(enTete, jauge);
      item.append(bouton);
      liste.append(item);
    }
    fiche.append(liste);
  }

  function afficherProduits(pays) {
    fiche.append(element("p", valeur(pays.montant), "exp-montant"), element("p", part(pays.montant) + " des exportations vers les destinations affichées", "exp-part"));
    const liste = element("ul", undefined, "exp-produits");
    const lignes = pays.lignes.slice().sort((a, b) => b.year - a.year || b.kusd - a.kusd || a.code.localeCompare(b.code));
    for (const ligne of lignes) {
      const item = element("li");
      const masse = Number.isFinite(ligne.kg) ? nombre(ligne.kg / 1000, 3) + " t de produit" : "Masse non renseignée";
      const lien = element("a", "WITS · " + ligne.year + " · SH " + ligne.code);
      lien.href = "https://wits.worldbank.org/trade/comtrade/en/country/ZAR/year/" + ligne.year + "/tradeflow/Exports/partner/ALL/product/" + ligne.code;
      lien.target = "_blank";
      lien.rel = "noopener";
      item.append(element("b", donnees.products[ligne.code].label), element("span", valeur(ligne.kusd) + " · " + masse), lien);
      liste.append(item);
    }
    fiche.append(liste);
  }

  function choisir(iso, allerFiche = false) {
    partenaire.value = parPays.has(iso) ? iso : "";
    const pays = parPays.get(partenaire.value);
    const titre = parId("exp-fiche-titre");
    parId("exp-retour").hidden = !pays;
    const periodeLisible = periode.value === "cumul" ? annees.at(-1) + "–" + annees[0] : periode.value;
    const libelleMetal = metal.selectedOptions[0].textContent;
    parId("exp-fiche-type").textContent = [pays ? "Fiche destination" : "Vue d’ensemble", libelleMetal, periodeLisible].join(" · ");
    titre.textContent = pays ? donnees.partners[pays.iso] : "Principales destinations";
    fiche.replaceChildren();
    if (pays) afficherProduits(pays);
    else afficherApercu();
    colorerCarte();
    for (const ligne of corps.rows) {
      const choisie = ligne.dataset.iso === partenaire.value;
      ligne.classList.toggle("exp-ligne-choisie", choisie);
      ligne.querySelector("button").setAttribute("aria-pressed", String(choisie));
    }
    if (allerFiche) titre.focus();
  }

  function actualiser() {
    const precedent = partenaire.value;
    parPays = new Map();
    total = 0;
    for (const obs of donnees.observations) {
      if (periode.value !== "cumul" && obs.year !== Number(periode.value)) continue;
      if (metal.value && donnees.products[obs.code].metal !== metal.value) continue;
      if (!parPays.has(obs.iso3)) parPays.set(obs.iso3, {iso: obs.iso3, montant: 0, lignes: []});
      const pays = parPays.get(obs.iso3);
      pays.montant += obs.kusd;
      pays.lignes.push(obs);
      total += obs.kusd;
    }
    classement = [...parPays.values()].sort((a, b) => b.montant - a.montant || donnees.partners[a.iso].localeCompare(donnees.partners[b.iso], "fr"));
    const alphab = [...parPays.keys()].sort((a, b) => donnees.partners[a].localeCompare(donnees.partners[b], "fr"));
    partenaire.replaceChildren(new Option("Toutes les destinations", ""), ...alphab.map(iso => new Option(donnees.partners[iso], iso)));
    parId("exp-nombre").textContent = nombre(classement.length, 0);
    const montant = parId("exp-valeur");
    montant.textContent = formatCompact.format(total * 1000) + " USD";
    montant.title = valeur(total);
    remplirClassement();
    choisir(precedent);
  }

  periode.replaceChildren(...annees.map(an => new Option(String(an), String(an))));
  if (annees.length > 1) {
    periode.prepend(new Option(annees.at(-1) + "–" + annees[0] + " cumulés", "cumul"));
    periode.value = "cumul";
  }
  construireCarte();
  periode.addEventListener("change", actualiser);
  metal.addEventListener("change", actualiser);
  partenaire.addEventListener("change", () => choisir(partenaire.value));
  parId("exp-retour").addEventListener("click", () => choisir("", true));
  parId("exportations").addEventListener("click", e => {
    const cible = e.target.closest("[data-partenaire]");
    if (cible) choisir(cible.dataset.partenaire, true);
  });
  carte.addEventListener("keydown", e => {
    if (e.target.dataset.partenaire && ["Enter", " "].includes(e.key)) {
      e.preventDefault();
      choisir(e.target.dataset.partenaire, true);
    }
  });
  actualiser();
})();
