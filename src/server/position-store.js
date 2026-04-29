/*
 * WHY: Canvas layout is a committed model artifact, not browser-only state.
 * WHAT: Reads and writes the position, viewport, and zone annotation ledger.
 */

const fs = require("fs");
const { modelName, positionStorePath } = require("./config");
const { ensureGeneratedDir } = require("./generated-dir");
const { normalizeAnnotations, normalizeViewport } = require("./annotation-store");

/*
 * WHAT: Implements `readPositionStore`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function readPositionStore() {
  /*
   * WHAT: Load the committed position ledger.
   * WHY: The canvas layout is durable source context for both users and agents.
   */
  try {
    const parsed = JSON.parse(fs.readFileSync(positionStorePath, "utf8"));
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (parsed && typeof parsed === "object" && parsed.positions && typeof parsed.positions === "object") {
      return {
        modelName: parsed.modelName || modelName,
        updatedAt: parsed.updatedAt || null,
        positions: parsed.positions,
        viewport: normalizeViewport(parsed.viewport),
        annotations: normalizeAnnotations(parsed.annotations),
      };
    }
  } catch (err) {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (err.code !== "ENOENT") throw err;
  }
  return { modelName, updatedAt: null, positions: {}, viewport: null, annotations: [] };
}

/*
 * WHAT: Implements `writePositionStore`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function writePositionStore(store) {
  /*
   * WHAT: Persist the position ledger as readable JSON.
   * WHY: Layout changes should be reviewable and committable.
   */
  ensureGeneratedDir();
  fs.writeFileSync(positionStorePath, `${JSON.stringify(store, null, 2)}\n`);
}

module.exports = { readPositionStore, writePositionStore };
