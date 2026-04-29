/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 01 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `applyModelState`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function applyModelState(state, { resetView = false } = {}) {
  currentModelState = state;
  modelEntities = state.entities || [];
  modelRelationships = state.relationships || [];
  modelNotes = state.notes || {};
  canvasAnnotations = normalizeCanvasAnnotations(state.annotations);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (selectedAnnotationId && !canvasAnnotations.some((annotation) => annotation.id === selectedAnnotationId)) {
    selectedAnnotationId = "";
  }
  entityPositions = { ...(state.positions || {}) };
  selectedEntityId = modelEntities.some((entity) => entity.id === selectedEntityId)
    ? selectedEntityId
    : modelEntities[0]?.id || "";
  selectedEntityIds = new Set([...selectedEntityIds].filter((id) => modelEntities.some((entity) => entity.id === id)));
  selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
  diagramBounds = { ...(state.diagramSize || diagramSize) };
  savedCanvasViewport = normalizeCanvasViewport(state.viewport);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (resetView) hasInitializedCanvasView = false;
}

/*
 * WHAT: Implements `persistEntityPositions`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistEntityPositions(positions) {
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Position save failed");
  applyModelState(payload);
  const count = Object.keys(positions).length;
  stateNotice = `Saved ${count} ${count === 1 ? "position" : "positions"}`;
}

/*
 * WHAT: Implements `normalizeCanvasViewport`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function normalizeCanvasViewport(viewport) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!viewport || !Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.scale)) {
    return null;
  }
  return {
    x: Math.round(viewport.x),
    y: Math.round(viewport.y),
    scale: clamp(Number(viewport.scale), zoomBounds.min, zoomBounds.max),
  };
}

/*
 * WHAT: Implements `currentCanvasViewport`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function currentCanvasViewport() {
  return normalizeCanvasViewport(canvasTransform);
}

/*
 * WHAT: Implements `persistCanvasViewport`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function persistCanvasViewport() {
  const viewport = currentCanvasViewport();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!viewport) return;
  savedCanvasViewport = viewport;
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions: {}, viewport }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Viewport save failed");
  savedCanvasViewport = normalizeCanvasViewport(payload.viewport) || viewport;
}

/*
 * WHAT: Implements `normalizeCanvasAnnotations`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function normalizeCanvasAnnotations(annotations) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Array.isArray(annotations)) return [];
  return annotations
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    .map((annotation) => {
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (!annotation || !Number.isFinite(annotation.x) || !Number.isFinite(annotation.y)) {
        return null;
      }
      const width = Number.isFinite(annotation.width) ? annotation.width : annotation.size;
      const height = Number.isFinite(annotation.height) ? annotation.height : annotation.size;
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
      const color = annotationColors.includes(annotation.color) ? annotation.color : annotationColors[0];
      return {
        id: annotation.id || `zone-${Date.now()}`,
        x: Math.round(annotation.x),
        y: Math.round(annotation.y),
        width: Math.round(width),
        height: Math.round(height),
        color,
        label: annotation.label || "",
        comments: normalizeConversationMessages(annotation.comments),
      };
    })
    .filter(Boolean);
}
