// Le sélecteur clavier et un clic sur le territoire identifient le même polygone.
(() => {
  const territoires = document.getElementById("geo-territoires");
  const choix = document.getElementById("atlas-pays");
  const statut = document.getElementById("atlas-identification");
  const aide = statut.textContent;
  const roles = {
    COD: "Départ à Lubumbashi.",
    ZMB: "Transit commun aux deux corridors prédictifs après Kasumbalesa.",
    ZWE: "Transit vers Durban. Le corridor documentaire de Beira bifurque à Harare.",
    ZAF: "Embarquement à Durban pour le corridor sud.",
    TZA: "Embarquement à Dar es Salaam pour le corridor est.",
    CIV: "Arrivée des deux trajets maritimes à Abidjan.",
    AGO: "Port de Lobito sur le corridor documentaire.",
    MOZ: "Port de Beira sur le corridor documentaire."
  };
  const pays = [...territoires.querySelectorAll("path[id]")].map(tracé => ({
    trace: tracé, nom: tracé.querySelector("title").textContent, code: tracé.id.slice(4)
  })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const parCode = new Map(pays.map(p => [p.code, p]));
  for (const p of pays) choix.add(new Option(p.nom, p.code));
  let selection;

  function identifier(code) {
    if (selection) selection.trace.removeAttribute("data-selectionne");
    selection = parCode.get(code);
    choix.value = selection ? code : "";
    statut.textContent = selection ? [selection.nom, roles[code]].filter(Boolean).join(" · ") : aide;
    if (selection) selection.trace.setAttribute("data-selectionne", "");
  }

  territoires.addEventListener("click", e => {
    const trace = e.target.closest("path[id]");
    if (trace) identifier(trace.id.slice(4));
  });
  choix.addEventListener("change", () => identifier(choix.value));
})();
