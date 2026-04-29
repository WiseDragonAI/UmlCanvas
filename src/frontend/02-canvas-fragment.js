/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 02 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `mergeAnnotationComments`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function mergeAnnotationComments(existingAnnotations, incomingAnnotations) {
  const existingById = new Map(existingAnnotations.map((annotation) => [annotation.id, annotation]));
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  return incomingAnnotations.map((annotation) => {
    const existing = existingById.get(annotation.id);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!existing) return annotation;
    const commentsById = new Map(existing.comments.map((comment) => [comment.id, comment]));
    annotation.comments.forEach((comment) => commentsById.set(comment.id, comment));
    return { ...annotation, comments: [...commentsById.values()] };
  });
}

/*
 * WHAT: Implements `annotationsForSave`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function annotationsForSave() {
  const latest = await requestModelState();
  return mergeAnnotationComments(normalizeCanvasAnnotations(latest.annotations), canvasAnnotations);
}

/*
 * WHAT: Implements `persistCanvasAnnotations`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistCanvasAnnotations() {
  const annotations = await annotationsForSave();
  return persistCanvasAnnotationsPayload({ annotations });
}

/*
 * WHAT: Implements `persistCanvasAnnotationsWithDeletedComments`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistCanvasAnnotationsWithDeletedComments(deletedAnnotationComments) {
  const annotations = await annotationsForSave();
  return persistCanvasAnnotationsPayload({ annotations, deletedAnnotationComments });
}

/*
 * WHAT: Implements `persistCanvasAnnotationsPayload`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistCanvasAnnotationsPayload(body) {
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions: {}, ...body }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Annotation save failed");
  applyModelState(payload);
  stateNotice = `Saved ${canvasAnnotations.length} ${canvasAnnotations.length === 1 ? "zone" : "zones"}`;
}

/*
 * WHAT: Implements `persistCanvasAnnotationsAndPositions`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistCanvasAnnotationsAndPositions(positions) {
  const annotations = await annotationsForSave();
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions, annotations }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Zone move failed");
  applyModelState(payload);
  const count = Object.keys(positions).length;
  stateNotice = `Saved zone and ${count} ${count === 1 ? "card" : "cards"}`;
}

/*
 * WHAT: Implements `scheduleCanvasViewportSave`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function scheduleCanvasViewportSave() {
  clearTimeout(viewportSaveTimer);
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  viewportSaveTimer = setTimeout(() => {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    persistCanvasViewport().catch((err) => {
      stateNotice = `Viewport save failed: ${err.message}`;
    });
  }, 220);
}

/*
 * WHAT: Implements `saveCardNote`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function saveCardNote(entity) {
  return saveCardConversationMessage(entity.id, noteDrafts[entity.id] ?? "");
}

/*
 * WHAT: Implements `saveCardConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function saveCardConversationMessage(entityId, message) {
  const response = await fetch(notesEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ modelName: entityId, role: "operator", message }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Note save failed");
  applyModelState(payload);
  delete noteDrafts[entityId];
  stateNotice = `Saved note for ${entityId}`;
}
