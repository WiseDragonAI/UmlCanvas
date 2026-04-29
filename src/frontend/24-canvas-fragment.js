/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 24 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderLifecycles`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderLifecycles() {
  const section = el("section", { className: "lifecycle-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "state ownership" }), el("h2", { text: "Lifecycle invariants" }));
  section.append(header);

  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  lifecycleFacts.forEach((fact) => {
    const row = el("article", { className: "lifecycle-row" });
    row.append(el("h3", { text: fact.label }));
    const states = el("div", { className: "state-strip" });
    fact.states.forEach((state) => states.append(el("span", { className: "state-chip", text: state })));
    row.append(states, el("p", { text: fact.invariant }));
    section.append(row);
  });
  return section;
}

/*
 * WHAT: Implements `renderEvidence`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderEvidence() {
  const section = el("section", { className: "evidence-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "source evidence" }), el("h2", { text: "Facts used by this view" }));
  const facts = el("ol", { className: "evidence-list" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  sourceEvidence.forEach((item) => {
    const row = el("li");
    row.innerHTML = `<strong>${item.file}</strong><span>${item.fact}</span>`;
    facts.append(row);
  });

  const gaps = el("div", { className: "gap-box" });
  gaps.append(el("h3", { text: "Open P2 operational gaps" }), renderPillList(openOperationalGaps, "gap-pill"));
  section.append(header, facts, gaps);
  return section;
}

/*
 * WHAT: Implements `renderModelTab`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderModelTab() {
  return renderModelViewer();
}

/*
 * WHAT: Implements `render`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function render() {
  root.replaceChildren();
  root.append(renderModelTab());
}

document.addEventListener("keydown", handleGlobalKeydown);
loadModelState({ resetView: true });
