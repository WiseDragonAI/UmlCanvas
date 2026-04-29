/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 12 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderUmlCanvas`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderUmlCanvas() {
  const canvas = el("div", { className: "uml-canvas", attrs: { role: "img", "aria-label": "Entity relationship diagram" } });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!visibleEntities().length) {
    const empty = el("div", { className: "canvas-empty", text: stateNotice });
    canvas.append(empty, renderModelToolbar());
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (isConversationDrawerOpen) canvas.append(renderConversationDrawer());
    return canvas;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!hasInitializedCanvasView) {
    const bounds = visibleLayoutBounds();
    canvasTransform = savedCanvasViewport || { x: initialViewportInset - bounds.left, y: initialViewportInset - bounds.top, scale: 1 };
    hasInitializedCanvasView = true;
  }
  expandDiagramBoundsForVisibleEntities();
  const stage = el("div", {
    className: "uml-stage",
    attrs: { style: `width:${diagramBounds.width}px; height:${diagramBounds.height}px;` },
  });
  const edgeSvg = createRelationshipSvg("uml-edges");
  const edgeOverlaySvg = createRelationshipSvg("uml-edge-overlay");
  resizeRelationshipSvg(edgeSvg);
  resizeRelationshipSvg(edgeOverlaySvg);
  renderRelationshipEdges(edgeSvg, edgeOverlaySvg);

  renderCanvasAnnotations(stage);
  stage.append(edgeSvg, edgeOverlaySvg);
  const linkedIds = linkedEntityIds();
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  visibleEntities().forEach((entity) => {
    const domain = domainForEntity(entity);
    const position = entityPosition(entity);
    const node = el("article", {
      className: `uml-node accent-${domain.accent} ${entity.id === selectedEntityId ? "is-selected" : ""} ${entityIsSelected(entity) ? "is-zone-selected" : ""} ${linkedIds.has(entity.id) ? "is-linked" : ""}`,
      attrs: {
        role: "button",
        tabindex: "0",
        style: `left:${position.x}px; top:${position.y}px; width:${entity.w}px; min-height:${entityHeight(entity)}px;`,
        "data-entity-id": entity.id,
      },
    });
    node.append(renderCardHeader(entity, domain));
    node.append(renderCardTabs(entity), renderCardFieldList(entity));
    node.addEventListener("pointerdown", (event) => startNodeDrag(event, canvas, stage, node, entity));
    stage.append(node);
  });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (selectedAnnotationId) stage.append(renderZoneEditor());
  canvas.append(stage);
  canvas.append(renderModelToolbar());
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (isConversationDrawerOpen) canvas.append(renderConversationDrawer());
  applyCanvasTransform(stage, canvas);
  canvas.addEventListener("wheel", (event) => handleCanvasWheel(event, canvas, stage), { passive: false });
  canvas.addEventListener("pointerdown", (event) => startCanvasPan(event, canvas, stage));
  return canvas;
}

/*
 * WHAT: Implements `renderCardHeader`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCardHeader(entity, domain) {
  const header = el("div", { className: "card-header" });
  const copy = el("div", { className: "card-title-block" });
  copy.append(el("span", { className: "uml-node-domain", text: domain.title }), el("strong", { text: entity.title }));
  header.append(copy);
  return header;
}

/*
 * WHAT: Implements `renderCardTabs`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCardTabs(entity) {
  const tabs = el("div", { className: "card-tabs", attrs: { role: "tablist", "aria-label": `${entity.title} fields` } });
  [
    ["spec", "Spec"],
    ["fields", "Fields"],
    ["keys", "Keys"],
    ["notes", "Notes"],
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  ].forEach(([id, label]) => {
    const active = activeEntityCardTab(entity) === id;
    const isNotesTab = id === "notes";
    const tooltip = isNotesTab ? noteTooltipText(entity) : null;
    const button = el("button", {
      className: `card-tab ${active ? "is-active" : ""}`,
      attrs: {
        type: "button",
        role: "tab",
        "aria-selected": active ? "true" : "false",
        ...(tooltip
          ? {
              "aria-label": `Notes, ${tooltip}`,
              "data-tooltip": tooltip,
              title: tooltip,
            }
          : {}),
      },
    });
    button.append(el("span", { text: label }));
    const noteCount = isNotesTab ? notesForEntity(entity).length : 0;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (noteCount > 0) {
      button.append(el("span", { className: "card-tab-badge", text: String(noteCount) }));
    }
    button.addEventListener("pointerdown", (event) => event.stopPropagation());
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      entityCardTabs = { ...entityCardTabs, [entity.id]: id };
      selectedEntityId = entity.id;
      selectedDomainId = entity.domainId;
      render();
    });
    tabs.append(button);
  });
  return tabs;
}

/*
 * WHAT: Implements `renderCardFieldList`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
