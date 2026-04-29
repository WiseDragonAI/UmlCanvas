/*
 * WHY: Card conversations are an append-only context ledger for coding agents.
 * WHAT: Reads, groups, deletes, and appends card note ledger entries.
 */

const crypto = require("crypto");
const fs = require("fs");
const { noteLedgerPath, sourceRelativePath } = require("./config");
const { ensureGeneratedDir } = require("./generated-dir");

/*
 * WHAT: Implements `readNoteLedger`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function readNoteLedger() {
  /*
   * WHAT: Load and normalize append-only card notes.
   * WHY: Agent conversations are persisted as JSONL review history.
   */
  try {
    return fs
      .readFileSync(noteLedgerPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => normalizeNoteLedgerEntry(JSON.parse(line)))
      .filter(Boolean);
  } catch (err) {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (err.code !== "ENOENT") throw err;
  }
  return [];
}

/*
 * WHAT: Implements `normalizeNoteLedgerEntry`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeNoteLedgerEntry(entry) {
  /*
   * WHAT: Convert one JSONL row into the note shape used by the browser.
   * WHY: Older rows may use `note` while current rows use `message`.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!entry || typeof entry !== "object" || !entry.modelName) return null;
  const normalized = {
    timestamp: entry.timestamp || new Date(0).toISOString(),
    modelName: entry.modelName,
    role: entry.role || "operator",
    message: entry.message || entry.note || "",
    source: entry.source || sourceRelativePath,
    deletedNoteId: typeof entry.deletedNoteId === "string" ? entry.deletedNoteId.trim() : "",
  };
  return { ...normalized, id: stableNoteId({ ...entry, ...normalized }) };
}

/*
 * WHAT: Implements `stableNoteId`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function stableNoteId(entry) {
  /*
   * WHAT: Return an explicit note id or derive one from immutable note content.
   * WHY: Delete markers need stable ids even for older ledger rows.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (typeof entry.id === "string" && entry.id.trim()) return entry.id.trim();
  const digest = crypto
    .createHash("sha1")
    .update([entry.timestamp, entry.modelName, entry.role, entry.message, entry.source].join("\0"))
    .digest("hex")
    .slice(0, 16);
  return `note-${digest}`;
}

/*
 * WHAT: Implements `noteThreadsByModel`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function noteThreadsByModel() {
  /*
   * WHAT: Group undeleted card notes by model id.
   * WHY: The browser renders each table conversation from this grouped shape.
   */
  const deletedIds = new Set();
  const notes = readNoteLedger().reduce((threads, entry) => collectNoteThread(threads, entry, deletedIds), {});
  return Object.fromEntries(
    Object.entries(notes).map(([modelId, entries]) => [modelId, entries.filter((entry) => !deletedIds.has(entry.id))]),
  );
}

/*
 * WHAT: Implements `collectNoteThread`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function collectNoteThread(threads, entry, deletedIds) {
  /*
   * WHAT: Add a ledger row to grouped note threads or deletion state.
   * WHY: JSONL keeps deletions append-only instead of rewriting history.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (entry.deletedNoteId) {
    deletedIds.add(entry.deletedNoteId);
    return threads;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!threads[entry.modelName]) threads[entry.modelName] = [];
  threads[entry.modelName].push(entry);
  return threads;
}

/*
 * WHAT: Implements `appendNoteLedgerEntry`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function appendNoteLedgerEntry(entry) {
  /*
   * WHAT: Append one card-note ledger row.
   * WHY: Conversation history should remain append-only and diffable.
   */
  ensureGeneratedDir();
  fs.appendFileSync(noteLedgerPath, `${JSON.stringify(entry)}\n`);
}

module.exports = { appendNoteLedgerEntry, noteThreadsByModel };
