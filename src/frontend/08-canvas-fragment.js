/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 08 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `entityIsSelected`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityIsSelected(entity) {
  return selectedEntityIds.has(entity.id);
}

/*
 * WHAT: Implements `linkedEntityIds`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function linkedEntityIds() {
  const selected = new Set(selectedEntityIds);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (selectedEntityId) selected.add(selectedEntityId);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!selected.size) return new Set();
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  return visibleRelationships().reduce((ids, relationship) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (selected.has(relationship.from) && !selected.has(relationship.to)) ids.add(relationship.to);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (selected.has(relationship.to) && !selected.has(relationship.from)) ids.add(relationship.from);
    return ids;
  }, new Set());
}

/*
 * WHAT: Implements `screenPointToDiagram`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function screenPointToDiagram(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - canvasTransform.x) / canvasTransform.scale,
    y: (event.clientY - rect.top - canvasTransform.y) / canvasTransform.scale,
  };
}

/*
 * WHAT: Implements `selectionRectFromPoints`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function selectionRectFromPoints(start, end) {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    right: Math.max(start.x, end.x),
    bottom: Math.max(start.y, end.y),
  };
}

/*
 * WHAT: Implements `rectsIntersect`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function rectsIntersect(first, second) {
  return first.left <= second.right && first.right >= second.left && first.top <= second.bottom && first.bottom >= second.top;
}

/*
 * WHAT: Implements `updateSelectionFromRect`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function updateSelectionFromRect(rect) {
  selectedEntityIds = new Set(
    visibleEntities()
      .filter((entity) => rectsIntersect(rect, entityRect(entity)))
      .map((entity) => entity.id),
  );
  selectedEntityId = selectedEntityIds.values().next().value || selectedEntityId;
  selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
  stateNotice = selectedEntityIds.size
    ? `${selectedEntityIds.size} selected`
    : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
}

/*
 * WHAT: Implements `sourceLayoutBounds`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function sourceLayoutBounds() {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!modelEntities.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const left = Math.min(...modelEntities.map((entity) => entity.x));
  const top = Math.min(...modelEntities.map((entity) => entity.y));
  const right = Math.max(...modelEntities.map((entity) => entity.x + entity.w));
  const bottom = Math.max(...modelEntities.map((entity) => entity.y + entityHeight(entity)));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/*
 * WHAT: Implements `visibleLayoutBounds`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function visibleLayoutBounds() {
  const entities = visibleEntities();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!entities.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const left = Math.min(...entities.map((entity) => entityPosition(entity).x));
  const top = Math.min(...entities.map((entity) => entityPosition(entity).y));
  const right = Math.max(...entities.map((entity) => entityPosition(entity).x + entity.w));
  const bottom = Math.max(...entities.map((entity) => entityPosition(entity).y + entityHeight(entity)));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/*
 * WHAT: Implements `renderModelViewer`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
