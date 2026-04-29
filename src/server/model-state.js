/*
 * WHY: The browser needs one canonical JSON representation of the current model.
 * WHAT: Builds and writes model state from markdown, positions, zones, and notes.
 */

const fs = require("fs");
const {
  canonicalModelPath,
  diagramSize,
  generatedStatePath,
  modelName,
  sourceRelativePath,
} = require("./config");
const { buildModelFromMarkdown } = require("./sql-model");
const { ensureGeneratedDir, noteThreadsByModel, readPositionStore } = require("./store");

/*
 * WHAT: Implements `buildAndWriteModelState`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function buildAndWriteModelState() {
  /*
   * WHAT: Parse source markdown and persist the derived runtime cache.
   * WHY: API responses and generated state should describe the same model snapshot.
   */
  const markdown = fs.readFileSync(canonicalModelPath, "utf8");
  const positionStore = readPositionStore();
  const parsed = buildModelFromMarkdown(markdown, positionStore.positions);
  const state = {
    modelName,
    source: sourceRelativePath,
    generatedAt: new Date().toISOString(),
    diagramSize,
    positions: positionStore.positions,
    viewport: positionStore.viewport,
    annotations: positionStore.annotations,
    notes: noteThreadsByModel(),
    entities: parsed.entities,
    relationships: parsed.relationships,
  };
  ensureGeneratedDir();
  fs.writeFileSync(generatedStatePath, `${JSON.stringify(state, null, 2)}\n`);
  return state;
}

module.exports = { buildAndWriteModelState };
