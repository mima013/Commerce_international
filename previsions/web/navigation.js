// Un lien direct et les boutons précédent/suivant du navigateur restituent l’outil actif.
(() => {
  const nav = document.querySelector(".outils-navigation");
  const liens = [...nav.querySelectorAll("a")];
  const vues = liens.map(lien => lien.hash.slice(1));
  const parametres = parId("parametres");
  const editeur = parId("parametres-outil");
  const destination = {parametres: "trajet", journal: "trajet", evaluation: "ecarts", "details-trajet": "trajet"};
  let active = null;

  function afficher(id, defiler) {
    const vue = vues.includes(id) ? id : (destination[id] || "trajet");
    const exportations = vue === "exportations";
    parId("entete-exportations").hidden = !exportations;
    parId("entete-lot").hidden = exportations;
    parId("exemples-lot").hidden = exportations;
    document.querySelector(".entete-parcours").setAttribute("aria-labelledby", exportations ? "titre-exportations" : "titre-parcours");
    document.title = exportations ? "Exportations mondiales de la RDC | Cuivre & cobalt" : "Le trajet du conteneur | Cuivre & cobalt";
    if (active === "trajet" && vue !== active) {
      if (etat === "lecture") mettreEnPause();
      window.suspendreLectureDocumentaire?.();
      window.lectureVoyageMonde("pause");
    }
    for (const cle of vues) {
      const volet = parId(cle);
      volet.hidden = cle !== vue;
      if (volet.tagName === "DETAILS") volet.open = cle === vue;
    }
    parId("evaluation").hidden = vue !== "ecarts";
    if (id === "evaluation") parId("evaluation").open = true;
    const edition = ["comparateur", "incident", "registre"].includes(vue);
    if (active !== vue) {
      parametres.open = false;
      if (edition) editeur.append(parametres);
      else parId("trajet").insertBefore(parametres, parId("journal"));
    }
    editeur.hidden = !edition;
    formulaire.querySelector('[type="submit"]').textContent = edition ? "Appliquer ces paramètres" : "Lancer avec ces paramètres";
    const journal = window.destinationMondeActive() ? parId("voyage-journal") : parId("journal");
    if (id === "parametres") parametres.open = true;
    if (id === "journal") journal.open = true;
    if (id === "details-trajet") {
      if (window.destinationMondeActive()) window.choisirVueVoyageMonde(true);
      else if (!window.corridorDocumentaireActif()) window.ouvrirAtlasDetail();
    }
    for (const lien of liens) {
      if (lien.hash === "#" + vue) lien.setAttribute("aria-current", "location");
      else lien.removeAttribute("aria-current");
    }
    active = vue;
    if (defiler) {
      const cible = id === "journal" ? journal : Object.hasOwn(destination, id) ? parId(id) : nav;
      cible.scrollIntoView({block: "start", behavior: "instant"});
    }
  }

  window.ouvrirOutilCarte = id => {
    if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
    afficher(id, true);
  };
  nav.addEventListener("click", e => {
    const lien = e.target.closest("a");
    if (!lien || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    window.ouvrirOutilCarte(lien.hash.slice(1));
  });
  window.addEventListener("hashchange", () => afficher(location.hash.slice(1), true));
  afficher(location.hash.slice(1), Boolean(location.hash && location.hash !== "#previsions"));
  const embarquement = new URLSearchParams(location.search).get("embarquement");
  if (active === "trajet" && !window.destinationMondeActive() && ["Lobito", "Beira"].includes(embarquement)) {
    const ouvrirAuPort = () => window.ouvrirEmbarquementDocumentaire(embarquement);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ouvrirAuPort, {once: true});
    else ouvrirAuPort();
  }
})();
