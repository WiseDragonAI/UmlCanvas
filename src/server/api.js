/*
 * WHY: API routing should be separate from static file serving.
 * WHAT: Handles model state, refresh, positions, notes, deletion, and transcription endpoints.
 */

const { modelName, sourceRelativePath } = require("./config");
const { readMultipartAudio } = require("./multipart");
const { buildAndWriteModelState } = require("./model-state");
const { readRequestJson, writeJson } = require("./http-utils");
const { transcribeAudioFile } = require("./transcription");
const {
  appendNoteLedgerEntry,
  mergeAnnotationComments,
  readPositionStore,
  writePositionStore,
} = require("./store");
const {
  assertKnownNoteForDelete,
  assertValidNoteDeletePayload,
  assertValidNotePayload,
  assertValidPositionsPayload,
} = require("./validation");

/*
 * WHAT: Implements `handleApiRequest`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function handleApiRequest(req, res, pathname) {
  /*
   * WHAT: Route an API request and report whether it was handled.
   * WHY: Static serving should run only after API routes decline a path.
   */
  try {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "GET" && pathname === "/api/uml-canvas/state") return writeState(res);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "POST" && pathname === "/api/uml-canvas/refresh") return writeState(res);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "PUT" && pathname === "/api/uml-canvas/positions") return savePositions(req, res);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "POST" && pathname === "/api/uml-canvas/notes") return saveNote(req, res);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "DELETE" && pathname === "/api/uml-canvas/notes") return deleteNote(req, res);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (req.method === "POST" && pathname === "/api/uml-canvas/transcribe") return transcribe(req, res);
  } catch (err) {
    /*
     * WHAT: Return JSON errors for failed API handlers.
     * WHY: Browser clients expect an inspectable `error` field.
     */
    writeJson(res, 500, { error: err.message, source: sourceRelativePath });
    return true;
  }
  return false;
}

/*
 * WHAT: Implements `writeState`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function writeState(res) {
  /*
   * WHAT: Write the current parsed model state.
   * WHY: Both initial load and refresh share the same response shape.
   */
  writeJson(res, 200, buildAndWriteModelState());
  return true;
}

/*
 * WHAT: Implements `savePositions`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function savePositions(req, res) {
  /*
   * WHAT: Persist card positions, viewport, and zone annotations.
   * WHY: Layout is part of the agent-readable model context.
   */
  const payload = await readRequestJson(req);
  const update = assertValidPositionsPayload(payload);
  const store = readPositionStore();
  store.modelName = modelName;
  store.updatedAt = new Date().toISOString();
  Object.assign(store.positions, update.positions);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (update.viewport) store.viewport = update.viewport;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (update.annotations) store.annotations = mergeAnnotationComments(store.annotations, update.annotations, update.deletedAnnotationComments);
  writePositionStore(store);
  writeJson(res, 200, buildAndWriteModelState());
  return true;
}

/*
 * WHAT: Implements `saveNote`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function saveNote(req, res) {
  /*
   * WHAT: Append a card conversation message.
   * WHY: Notes are ledgered as source context for coding agents.
   */
  const payload = await readRequestJson(req);
  const note = assertValidNotePayload(payload);
  appendNoteLedgerEntry({
    timestamp: new Date().toISOString(),
    modelName: note.modelId,
    role: note.role,
    message: note.message,
    source: sourceRelativePath,
  });
  writeJson(res, 200, buildAndWriteModelState());
  return true;
}

/*
 * WHAT: Implements `deleteNote`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function deleteNote(req, res) {
  /*
   * WHAT: Append a deletion marker for a card note.
   * WHY: The note ledger stays append-only while hiding deleted messages.
   */
  const payload = await readRequestJson(req);
  const note = assertValidNoteDeletePayload(payload);
  assertKnownNoteForDelete(note);
  appendNoteLedgerEntry({
    id: `note-delete-${Date.now()}`,
    timestamp: new Date().toISOString(),
    modelName: note.modelId,
    role: "operator",
    message: "__deleted__",
    deletedNoteId: note.noteId,
    source: sourceRelativePath,
  });
  writeJson(res, 200, buildAndWriteModelState());
  return true;
}

/*
 * WHAT: Implements `transcribe`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function transcribe(req, res) {
  /*
   * WHAT: Transcribe a multipart voice note upload.
   * WHY: Voice notes should enter the same conversation workflow as typed notes.
   */
  const audio = await readMultipartAudio(req);
  const text = await transcribeAudioFile(audio);
  writeJson(res, 200, { text });
  return true;
}

module.exports = { handleApiRequest };
