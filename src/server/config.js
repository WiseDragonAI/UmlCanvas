/*
 * WHY: Runtime paths and limits must stay consistent across server modules.
 * WHAT: Exposes resolved repository paths, model metadata, MIME types, and upload limits.
 */

const path = require("path");

const port = Number(process.env.PORT || 5173);
const appDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(appDir, "..");
const defaultModelPath = path.join(rootDir, "data", "ecommerce-data-model.md");
const canonicalModelPath = path.resolve(process.env.UML_SOURCE_PATH || process.env.MODEL_SOURCE_PATH || defaultModelPath);
const generatedDir = path.join(rootDir, "generated");
const generatedStatePath = path.join(generatedDir, "uml-canvas-state.json");
const positionStorePath = path.join(generatedDir, "uml-canvas-positions.json");
const noteLedgerPath = path.join(generatedDir, "uml-canvas-notes-ledger.jsonl");
const frontendPartsDir = path.join(appDir, "frontend");
const modelName = "ecommerce_data_model";
const diagramSize = { width: 15100, height: 13400 };
const cardWidth = 330;
const gridGap = { x: 60, y: 94 };
const gridColumns = 10;
const sourceRelativePath = path.relative(rootDir, canonicalModelPath) || canonicalModelPath;
const maxVoiceBytes = 25 * 1024 * 1024;
const defaultTranscribeModel = "gpt-4o-mini-transcribe";

const mimeTypes = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

module.exports = {
  appDir,
  canonicalModelPath,
  cardWidth,
  defaultTranscribeModel,
  diagramSize,
  frontendPartsDir,
  generatedDir,
  generatedStatePath,
  gridColumns,
  gridGap,
  maxVoiceBytes,
  mimeTypes,
  modelName,
  noteLedgerPath,
  port,
  positionStorePath,
  rootDir,
  sourceRelativePath,
};
