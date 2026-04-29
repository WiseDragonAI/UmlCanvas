/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 21 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderRelationshipEdges`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderRelationshipEdges(edgeSvg, edgeOverlaySvg) {
  edgeSvg.textContent = "";
  edgeOverlaySvg.textContent = "";
  appendRelationshipMarkers(edgeOverlaySvg);
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  visibleRelationships().forEach((relationship) => {
    const isSelected = relationIsSelected(relationship);
    const geometry = relationshipGeometry(relationship);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", `uml-edge ${isSelected ? "is-selected" : ""}`);
    path.dataset.from = relationship.from;
    path.dataset.to = relationship.to;
    path.setAttribute("d", geometry.path);
    edgeSvg.append(path);

    const arrowTrack = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrowTrack.setAttribute("class", "uml-edge-arrow-track");
    arrowTrack.dataset.from = relationship.from;
    arrowTrack.dataset.to = relationship.to;
    arrowTrack.setAttribute("d", geometry.path);
    arrowTrack.setAttribute("marker-start", `url(#${isSelected ? "uml-arrow-start-selected" : "uml-arrow-start"})`);
    arrowTrack.setAttribute("marker-end", `url(#${isSelected ? "uml-arrow-end-selected" : "uml-arrow-end"})`);
    edgeOverlaySvg.append(arrowTrack);

    renderRelationshipLabel(edgeOverlaySvg, relationship, geometry.startLabel, relationshipTargetLabel(relationship), "target", isSelected);
    renderRelationshipLabel(edgeOverlaySvg, relationship, geometry.endLabel, relationshipSourceLabel(relationship), "source", isSelected);
  });
}

/*
 * WHAT: Implements `renderRelationshipLabel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderRelationshipLabel(svg, relationship, point, text, labelKind, isSelected) {
  const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
  label.setAttribute("class", `uml-edge-label is-${labelKind} ${isSelected ? "is-selected" : ""}`);
  label.dataset.from = relationship.from;
  label.dataset.to = relationship.to;
  label.setAttribute("x", String(point.x));
  label.setAttribute("y", String(point.y));
  label.textContent = text;
  svg.append(label);
}

/*
 * WHAT: Implements `relationshipTargetLabel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function relationshipTargetLabel(relationship) {
  return entityById(relationship.to)?.title || relationship.to;
}

/*
 * WHAT: Implements `relationshipSourceLabel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function relationshipSourceLabel(relationship) {
  return entityById(relationship.from)?.title || relationship.from;
}

/*
 * WHAT: Implements `relationshipGeometry`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function relationshipGeometry(relationship) {
  const from = entityById(relationship.from);
  const to = entityById(relationship.to);
  const fromRect = entityRect(from);
  const toRect = entityRect(to);
  const fromCenter = rectCenter(fromRect);
  const toCenter = rectCenter(toRect);
  const fromPoint = borderPointToward(fromRect, toCenter);
  const toPoint = borderPointToward(toRect, fromCenter);
  const control = orthogonalControlPoints(fromPoint, toPoint);
  const startLabel = labelPoint(fromPoint, toPoint, control, 0.1);
  const endLabel = labelPoint(fromPoint, toPoint, control, 0.9);
  return {
    path: `M ${fromPoint.x} ${fromPoint.y} C ${control.c1.x} ${control.c1.y}, ${control.c2.x} ${control.c2.y}, ${toPoint.x} ${toPoint.y}`,
    startLabel,
    endLabel,
  };
}

/*
 * WHAT: Implements `entityRect`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityRect(entity) {
  const position = entityPosition(entity);
  return {
    left: position.x,
    top: position.y,
    right: position.x + entity.w,
    bottom: position.y + entityHeight(entity),
    width: entity.w,
    height: entityHeight(entity),
  };
}

/*
 * WHAT: Implements `entityHeight`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityHeight(entity) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (activeEntityCardTab(entity) === "notes") {
    return Math.max(236, 166 + Math.min(3, Math.max(1, notesForEntity(entity).length)) * 54);
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (activeEntityCardTab(entity) === "spec") {
    const whatLength = entity.comment?.what?.length || 0;
    const whyLength = entity.comment?.why?.length || 0;
    return Math.max(224, 168 + Math.ceil((whatLength + whyLength) / 58) * 17);
  }
  return Math.max(172, 116 + cardFieldRows(entity).length * 27);
}
