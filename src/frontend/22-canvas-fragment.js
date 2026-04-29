/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 22 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `rectCenter`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function rectCenter(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/*
 * WHAT: Implements `borderPointToward`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function borderPointToward(rect, target) {
  const center = rectCenter(rect);
  const dx = target.x - center.x;
  const dy = target.y - center.y;
  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (Math.abs(dx) * halfHeight > Math.abs(dy) * halfWidth) {
    const x = dx >= 0 ? rect.right : rect.left;
    return { x, y: clamp(center.y + (dy / Math.max(Math.abs(dx), 1)) * halfWidth, rect.top + 16, rect.bottom - 16) };
  }
  const y = dy >= 0 ? rect.bottom : rect.top;
  return { x: clamp(center.x + (dx / Math.max(Math.abs(dy), 1)) * halfHeight, rect.left + 16, rect.right - 16), y };
}

/*
 * WHAT: Implements `orthogonalControlPoints`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function orthogonalControlPoints(fromPoint, toPoint) {
  const dx = toPoint.x - fromPoint.x;
  const dy = toPoint.y - fromPoint.y;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (Math.abs(dx) >= Math.abs(dy)) {
    const midX = fromPoint.x + dx / 2;
    return { c1: { x: midX, y: fromPoint.y }, c2: { x: midX, y: toPoint.y } };
  }
  const midY = fromPoint.y + dy / 2;
  return { c1: { x: fromPoint.x, y: midY }, c2: { x: toPoint.x, y: midY } };
}

/*
 * WHAT: Implements `labelPoint`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function labelPoint(fromPoint, toPoint, control, t) {
  const mt = 1 - t;
  const x =
    mt * mt * mt * fromPoint.x +
    3 * mt * mt * t * control.c1.x +
    3 * mt * t * t * control.c2.x +
    t * t * t * toPoint.x;
  const y =
    mt * mt * mt * fromPoint.y +
    3 * mt * mt * t * control.c1.y +
    3 * mt * t * t * control.c2.y +
    t * t * t * toPoint.y;
  return { x, y: y - 8 };
}

/*
 * WHAT: Implements `renderEntityInspector`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderEntityInspector() {
  const entity = entityById(selectedEntityId) || visibleEntities()[0];
  const domain = domainForEntity(entity);
  const inbound = visibleRelationships().filter((relationship) => relationship.to === entity.id);
  const outbound = visibleRelationships().filter((relationship) => relationship.from === entity.id);
  const panel = el("aside", { className: `uml-inspector accent-${domain.accent}` });
  panel.append(
    el("p", { className: "eyebrow", text: "selected model" }),
    el("h2", { text: entity.title }),
    el("p", { className: "detail-strapline", text: `${domain.title}: ${domain.strapline}` }),
  );

  const fieldBlock = el("div", { className: "detail-block" });
  fieldBlock.append(el("h3", { text: "Fields shown" }), renderPillList(entity.fields.map(fieldDefinition), "table-pill"));

  const outboundBlock = renderRelationshipList("Outgoing FKs", outbound, "to");
  const inboundBlock = renderRelationshipList("Incoming FKs", inbound, "from");
  panel.append(fieldBlock, outboundBlock, inboundBlock);
  return panel;
}

/*
 * WHAT: Implements `renderRelationshipList`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderRelationshipList(title, relationships, otherSideKey) {
  const block = el("div", { className: "detail-block" });
  block.append(el("h3", { text: title }));
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!relationships.length) {
    block.append(el("p", { className: "empty-note", text: "No visible relationships in this model view." }));
    return block;
  }
  const list = el("ol", { className: "relationship-list" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  relationships.forEach((relationship) => {
    const other = entityById(relationship[otherSideKey]);
    const item = el("li");
    const button = el("button", {
      className: "relationship-jump",
      attrs: { type: "button" },
      text: `${relationship.label} -> ${other.title}`,
    });
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    button.addEventListener("click", () => {
      selectedEntityId = other.id;
      selectedDomainId = other.domainId;
      render();
    });
    item.append(button);
    list.append(item);
  });
  block.append(list);
  return block;
}
