/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 04 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `domainForEntity`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function domainForEntity(entity) {
  return byId(entity.domainId) || byId("platform");
}

/*
 * WHAT: Implements `visibleEntities`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function visibleEntities() {
  return modelEntities;
}

/*
 * WHAT: Implements `visibleRelationships`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function visibleRelationships() {
  const entityIds = new Set(visibleEntities().map((entity) => entity.id));
  return modelRelationships.filter(
    (relationship) => entityIds.has(relationship.from) && entityIds.has(relationship.to),
  );
}

/*
 * WHAT: Implements `entityById`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityById(id) {
  return modelEntities.find((entity) => entity.id === id);
}

/*
 * WHAT: Implements `activeEntityCardTab`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function activeEntityCardTab(entity) {
  return entityCardTabs[entity.id] || "spec";
}

/*
 * WHAT: Implements `activeElementEntityId`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function activeElementEntityId() {
  return document.activeElement?.closest?.(".uml-node")?.dataset.entityId || "";
}

/*
 * WHAT: Implements `captureActiveNoteDraft`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function captureActiveNoteDraft() {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!document.activeElement?.classList?.contains("card-note-input")) return;
  const entityId = activeElementEntityId();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!entityId) return;
  noteDrafts = { ...noteDrafts, [entityId]: document.activeElement.value };
}

/*
 * WHAT: Implements `captureActiveZoneDraft`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function captureActiveZoneDraft() {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!document.activeElement?.classList?.contains("zone-comment-input")) return;
  const annotationId = document.activeElement.closest?.(".zone-editor")?.dataset.annotationId || selectedAnnotationId;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotationId) return;
  zoneCommentDrafts = { ...zoneCommentDrafts, [annotationId]: document.activeElement.value };
}

/*
 * WHAT: Implements `clearCanvasFocus`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function clearCanvasFocus() {
  captureActiveNoteDraft();
  captureActiveZoneDraft();
  document.activeElement?.blur?.();
  selectedEntityId = "";
  selectedEntityIds = new Set();
  selectedAnnotationId = "";
  isDrawingZone = false;
  isShortcutHelpOpen = false;
  stateNotice = `${modelEntities.length} models / ${modelRelationships.length} relationships`;
  render();
}

/*
 * WHAT: Implements `handleGlobalKeydown`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function handleGlobalKeydown(event) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  clearCanvasFocus();
}
