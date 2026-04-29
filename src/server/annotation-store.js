/*
 * WHY: Zone annotations carry spatial review context for humans and agents.
 * WHAT: Normalizes viewport data, zone geometry, comments, and zone-comment merges.
 */

function normalizeViewport(viewport) {
  /*
   * WHAT: Keep only finite viewport coordinates and zoom.
   * WHY: Persisted viewport data directly affects canvas rendering.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!viewport || typeof viewport !== "object") return null;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.scale)) return null;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (viewport.scale <= 0) return null;
  return {
    x: Math.round(viewport.x),
    y: Math.round(viewport.y),
    scale: Number(viewport.scale.toFixed(4)),
  };
}

/*
 * WHAT: Implements `normalizeAnnotationComment`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeAnnotationComment(comment) {
  /*
   * WHAT: Normalize one zone conversation message.
   * WHY: Zone comments can arrive from older ledger shapes or browser drafts.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!comment || typeof comment !== "object") return null;
  const message = typeof comment.message === "string" ? comment.message : comment.text;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof message !== "string" || !message.trim()) return null;
  return {
    id: typeof comment.id === "string" && comment.id.trim() ? comment.id.trim() : `comment-${Date.now()}`,
    role: comment.role === "assistant" ? "assistant" : "operator",
    message: message.trim(),
    timestamp: timestampForComment(comment),
  };
}

/*
 * WHAT: Implements `timestampForComment`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function timestampForComment(comment) {
  /*
   * WHAT: Select the best available timestamp for a zone comment.
   * WHY: Conversation ordering must survive mixed `timestamp` and `createdAt` payloads.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof comment.timestamp === "string" && comment.timestamp.trim()) return comment.timestamp.trim();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof comment.createdAt === "string" && comment.createdAt.trim()) return comment.createdAt.trim();
  return new Date().toISOString();
}

/*
 * WHAT: Implements `normalizeAnnotations`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeAnnotations(annotations) {
  /*
   * WHAT: Validate and coerce saved zone annotations.
   * WHY: Invalid geometry or colors can break canvas interaction.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Array.isArray(annotations)) return [];
  return annotations.map(normalizeAnnotation).filter(Boolean);
}

/*
 * WHAT: Implements `normalizeAnnotation`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeAnnotation(annotation) {
  /*
   * WHAT: Normalize one annotation record.
   * WHY: Position saves and ledger reloads need one canonical zone shape.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotation || typeof annotation !== "object") return null;
  const width = Number.isFinite(annotation.width) ? annotation.width : annotation.size;
  const height = Number.isFinite(annotation.height) ? annotation.height : annotation.size;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!validAnnotationGeometry(annotation, width, height)) return null;
  const color = typeof annotation.color === "string" ? annotation.color : "";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!/^#[0-9a-f]{6}$/i.test(color)) return null;
  return {
    id: typeof annotation.id === "string" && annotation.id.trim() ? annotation.id.trim() : `zone-${Date.now()}`,
    x: Math.round(annotation.x),
    y: Math.round(annotation.y),
    width: Math.round(width),
    height: Math.round(height),
    color: color.toLowerCase(),
    label: typeof annotation.label === "string" ? annotation.label.trim() : "",
    comments: Array.isArray(annotation.comments) ? annotation.comments.map(normalizeAnnotationComment).filter(Boolean) : [],
  };
}

/*
 * WHAT: Implements `validAnnotationGeometry`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function validAnnotationGeometry(annotation, width, height) {
  /*
   * WHAT: Check the required numeric bounds for a zone.
   * WHY: Tiny or non-finite zones are unusable interaction targets.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Number.isFinite(annotation.x) || !Number.isFinite(annotation.y)) return false;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  return width >= 8 && height >= 8;
}

/*
 * WHAT: Implements `deletedCommentKey`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function deletedCommentKey(annotationId, commentId) {
  /*
   * WHAT: Build a stable deletion lookup key.
   * WHY: Comment deletion markers must match comments across merged annotation payloads.
   */
  return `${annotationId}:${commentId}`;
}

/*
 * WHAT: Implements `mergeAnnotationComments`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function mergeAnnotationComments(existingAnnotations, incomingAnnotations, deletedAnnotationComments = []) {
  /*
   * WHAT: Merge browser-saved zone comments with the latest ledger comments.
   * WHY: Geometry saves must not overwrite concurrent conversation entries.
   */
  const deletedKeys = new Set(deletedAnnotationComments.map((item) => deletedCommentKey(item.annotationId, item.commentId)));
  const existingById = new Map(existingAnnotations.map((annotation) => [annotation.id, annotation]));
  return incomingAnnotations.map((annotation) => mergeAnnotationCommentSet(annotation, existingById.get(annotation.id), deletedKeys));
}

/*
 * WHAT: Implements `mergeAnnotationCommentSet`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function mergeAnnotationCommentSet(annotation, existing, deletedKeys) {
  /*
   * WHAT: Merge one annotation's comments and apply deletion markers.
   * WHY: Each zone can be edited independently while sharing the same ledger.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!existing) {
    return {
      ...annotation,
      comments: annotation.comments.filter((comment) => !deletedKeys.has(deletedCommentKey(annotation.id, comment.id))),
    };
  }
  const commentsById = new Map(existing.comments.map((comment) => [comment.id, comment]));
  annotation.comments.forEach((comment) => commentsById.set(comment.id, comment));
  return {
    ...annotation,
    comments: [...commentsById.values()].filter((comment) => !deletedKeys.has(deletedCommentKey(annotation.id, comment.id))),
  };
}

module.exports = {
  mergeAnnotationComments,
  normalizeAnnotations,
  normalizeViewport,
};
