/*
 * WHY: API payload validation must stay explicit before ledgers are mutated.
 * WHAT: Validates positions, annotations, card notes, note deletion, and deleted zone comments.
 */

const { normalizeAnnotations, normalizeViewport, noteThreadsByModel } = require("./store");

/*
 * WHAT: Implements `normalizeDeletedAnnotationComments`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeDeletedAnnotationComments(value) {
  /*
   * WHAT: Keep valid deleted zone-comment references.
   * WHY: Zone comment deletions are applied during annotation merge.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Array.isArray(value)) return [];
  return value.map(normalizeDeletedAnnotationComment).filter(Boolean);
}

/*
 * WHAT: Implements `normalizeDeletedAnnotationComment`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeDeletedAnnotationComment(item) {
  /*
   * WHAT: Normalize one deleted zone-comment marker.
   * WHY: Both annotation and comment ids are required to target a comment.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!item || typeof item !== "object") return null;
  const annotationId = typeof item.annotationId === "string" ? item.annotationId.trim() : "";
  const commentId = typeof item.commentId === "string" ? item.commentId.trim() : "";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotationId || !commentId) return null;
  return { annotationId, commentId };
}

/*
 * WHAT: Implements `assertValidPositionsPayload`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function assertValidPositionsPayload(payload) {
  /*
   * WHAT: Validate a position, viewport, and annotation save request.
   * WHY: The browser writes directly into the committed layout ledger.
   */
  const positions = payload && payload.positions ? payload.positions : {};
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof positions !== "object" || Array.isArray(positions)) {
    throw new Error("positions must be an object keyed by model name");
  }
  return {
    positions: normalizePositions(positions),
    viewport: validatedViewport(payload),
    annotations: validatedAnnotations(payload),
    deletedAnnotationComments: normalizeDeletedAnnotationComments(payload && payload.deletedAnnotationComments),
  };
}

/*
 * WHAT: Implements `normalizePositions`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizePositions(positions) {
  /*
   * WHAT: Validate and round card coordinates.
   * WHY: Persisted positions should be deterministic integer coordinates.
   */
  return Object.fromEntries(
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    Object.entries(positions).map(([modelId, position]) => {
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (!modelId.trim()) throw new Error("position model names must be non-empty strings");
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
        throw new Error(`position for ${modelId} must include finite x and y numbers`);
      }
      return [modelId.trim(), { x: Math.round(position.x), y: Math.round(position.y) }];
    }),
  );
}

/*
 * WHAT: Implements `validatedViewport`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function validatedViewport(payload) {
  /*
   * WHAT: Validate an optional viewport payload.
   * WHY: Viewport saves should be accepted only when all numeric fields are usable.
   */
  const hasViewport = payload && Object.prototype.hasOwnProperty.call(payload, "viewport");
  const viewport = hasViewport ? normalizeViewport(payload.viewport) : undefined;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (hasViewport && !viewport) {
    throw new Error("viewport must include finite x, y, and scale numbers");
  }
  return viewport;
}

/*
 * WHAT: Implements `validatedAnnotations`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function validatedAnnotations(payload) {
  /*
   * WHAT: Validate optional zone annotation payloads.
   * WHY: Zone geometry and comments are persisted into the layout ledger.
   */
  const hasAnnotations = payload && Object.prototype.hasOwnProperty.call(payload, "annotations");
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (hasAnnotations && !Array.isArray(payload.annotations)) {
    throw new Error("annotations must be an array");
  }
  return hasAnnotations ? normalizeAnnotations(payload.annotations) : undefined;
}

/*
 * WHAT: Implements `assertValidNotePayload`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function assertValidNotePayload(payload) {
  /*
   * WHAT: Validate a card conversation message.
   * WHY: Note ledger rows must target one model and one supported role.
   */
  const modelId = payload && payload.modelName;
  const message = payload && (payload.message || payload.note);
  const role = payload && payload.role ? payload.role : "operator";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof modelId !== "string" || !modelId.trim()) {
    throw new Error("modelName must be a non-empty string");
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof message !== "string" || !message.trim()) {
    throw new Error("message must be a non-empty string");
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!["operator", "assistant"].includes(role)) {
    throw new Error("role must be operator or assistant");
  }
  return { modelId: modelId.trim(), role, message: message.trim() };
}

/*
 * WHAT: Implements `assertValidNoteDeletePayload`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function assertValidNoteDeletePayload(payload) {
  /*
   * WHAT: Validate a card note deletion request.
   * WHY: Deletes are append-only markers that must target a known note id.
   */
  const modelId = payload && payload.modelName;
  const noteId = payload && payload.noteId;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof modelId !== "string" || !modelId.trim()) {
    throw new Error("modelName must be a non-empty string");
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof noteId !== "string" || !noteId.trim()) {
    throw new Error("noteId must be a non-empty string");
  }
  return { modelId: modelId.trim(), noteId: noteId.trim() };
}

/*
 * WHAT: Implements `assertKnownNoteForDelete`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function assertKnownNoteForDelete(note) {
  /*
   * WHAT: Check that a delete marker targets a visible note.
   * WHY: The ledger should not accumulate deletion rows for unknown messages.
   */
  const exists = (noteThreadsByModel()[note.modelId] || []).some((entry) => entry.id === note.noteId);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!exists) throw new Error("note not found");
}

module.exports = {
  assertKnownNoteForDelete,
  assertValidNoteDeletePayload,
  assertValidNotePayload,
  assertValidPositionsPayload,
};
