/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 23 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderDomainGrid`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderDomainGrid() {
  const grid = el("section", { className: "domain-grid", attrs: { "aria-label": "Data model domains" } });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  domains.forEach((domain) => {
    const card = el("button", {
      className: `domain-card accent-${domain.accent} ${domain.id === selectedDomainId ? "is-selected" : ""}`,
      attrs: { type: "button", "data-domain-id": domain.id },
    });
    card.append(
      el("span", { className: "domain-role", text: domain.role }),
      el("strong", { text: domain.title }),
      el("span", { className: "domain-strapline", text: domain.strapline }),
      el("span", { className: "domain-count", text: `${domain.tables.length} tables` }),
    );
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    card.addEventListener("click", () => {
      selectedDomainId = domain.id;
      render();
    });
    grid.append(card);
  });
  return grid;
}

/*
 * WHAT: Implements `renderRelationshipMap`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderRelationshipMap() {
  const selected = byId(selectedDomainId);
  const section = el("section", { className: "map-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "relationship map" }), el("h2", { text: "Canonical hubs and joins" }));

  const map = el("div", { className: "relationship-map" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  relationshipEdges.forEach(([from, to, label]) => {
    const fromDomain = byId(from);
    const toDomain = byId(to);
    const isHot = from === selectedDomainId || to === selectedDomainId;
    const edge = el("button", {
      className: `edge-row ${isHot ? "is-hot" : ""}`,
      attrs: { type: "button" },
    });
    edge.innerHTML = `
      <span class="edge-node accent-${fromDomain.accent}">${fromDomain.title}</span>
      <span class="edge-line">${label}</span>
      <span class="edge-node accent-${toDomain.accent}">${toDomain.title}</span>
    `;
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    edge.addEventListener("click", () => {
      selectedDomainId = to;
      render();
    });
    map.append(edge);
  });

  const detail = renderDomainDetail(selected);
  section.append(header, map, detail);
  return section;
}

/*
 * WHAT: Implements `renderDomainDetail`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderDomainDetail(domain) {
  const detail = el("aside", { className: `detail-panel accent-${domain.accent}` });
  detail.append(
    el("p", { className: "eyebrow", text: "selected domain" }),
    el("h2", { text: domain.title }),
    el("p", { className: "detail-strapline", text: domain.strapline }),
  );

  const tableBlock = el("div", { className: "detail-block" });
  tableBlock.append(el("h3", { text: "Tables" }), renderPillList(domain.tables, "table-pill"));

  const rules = el("ol", { className: "rule-list" });
  domain.rules.forEach((rule) => rules.append(el("li", { text: rule })));
  const rulesBlock = el("div", { className: "detail-block" });
  rulesBlock.append(el("h3", { text: "Rules" }), rules);

  const io = el("div", { className: "io-grid" });
  const inputs = el("div", { className: "io-box" });
  inputs.append(el("h3", { text: "Inputs" }), renderPillList(domain.inputs, "io-pill"));
  const outputs = el("div", { className: "io-box" });
  outputs.append(el("h3", { text: "Outputs" }), renderPillList(domain.outputs, "io-pill"));
  io.append(inputs, outputs);

  detail.append(tableBlock, rulesBlock, io);
  return detail;
}

/*
 * WHAT: Implements `renderFlows`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderFlows() {
  const section = el("section", { className: "flow-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "operational flows" }), el("h2", { text: "How records move" }));

  const switcher = el("div", { className: "flow-switcher" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  flows.forEach((flow) => {
    const button = el("button", {
      className: `flow-button ${flow.id === activeFlowId ? "is-active" : ""}`,
      text: flow.label,
      attrs: { type: "button" },
    });
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    button.addEventListener("click", () => {
      activeFlowId = flow.id;
      render();
    });
    switcher.append(button);
  });

  const flow = flows.find((item) => item.id === activeFlowId) || flows[0];
  const rail = el("div", { className: "flow-rail" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  flow.steps.forEach((step, index) => {
    rail.append(el("span", { className: "flow-step-index", text: String(index + 1).padStart(2, "0") }));
    rail.append(el("span", { className: "flow-step", text: step }));
  });

  const outcome = el("p", { className: "flow-outcome", text: flow.outcome });
  section.append(header, switcher, rail, outcome);
  return section;
}
