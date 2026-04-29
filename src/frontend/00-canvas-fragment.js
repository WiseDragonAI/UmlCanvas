/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 00 for the UML Canvas runtime.
 */

/*
 * WHY: Render the ecommerce UML model as an inspectable browser page without adding dependencies.
 * WHAT: Implements tab registration, domain selection, flow filtering, and source-evidence display.
 */

import {
  domains,
  flows,
  lifecycleFacts,
  modelSummary,
  openOperationalGaps,
  relationshipEdges,
  sourceEvidence,
  tabRegistry,
} from "../uml-canvas-data.js";

const root = document.getElementById("uml-canvas-root");
const diagramSize = { width: 15100, height: 13400 };
const zoomBounds = { min: 0.08, max: 2.2 };
const initialViewportInset = 72;
const backgroundPattern = { honeycomb: 38 };
const stateEndpoint = "/api/uml-canvas/state";
const refreshEndpoint = "/api/uml-canvas/refresh";
const positionsEndpoint = "/api/uml-canvas/positions";
const notesEndpoint = "/api/uml-canvas/notes";
const transcribeEndpoint = "/api/uml-canvas/transcribe";
const annotationColors = ["#00c2ff", "#22c55e", "#8b5cf6", "#f59e0b", "#10b981", "#f97316", "#ec4899", "#14b8a6", "#84cc16", "#94a3b8"];
let modelEntities = [];
let modelRelationships = [];
let modelNotes = {};
let canvasAnnotations = [];
let currentModelState = null;
let stateNotice = "Loading data model";
let selectedDomainId = "commerce";
let selectedEntityId = "";
let activeFlowId = "browse";
let canvasTransform = { x: 0, y: 0, scale: 1 };
let savedCanvasViewport = null;
let entityPositions = {};
let diagramBounds = { ...diagramSize };
let hasInitializedCanvasView = false;
let entityCardTabs = {};
let selectedEntityIds = new Set();
let noteDrafts = {};
let noteThreadScrollTops = {};
let viewportSaveTimer = null;
let isDrawingZone = false;
let isShortcutHelpOpen = false;
let activeAnnotationColor = annotationColors[0];
let selectedAnnotationId = "";
let zoneCommentDrafts = {};
let isConversationDrawerOpen = false;
let conversationDrawerNeedsOperatorOnly = false;
let activeConversationId = "";
let conversationDrafts = {};
let voiceRecorder = null;
let voiceChunks = [];
let recordingConversationId = "";
let recordingStartedAt = 0;
let recordingDurationSec = 0;
let recordingLevel = 0;
let recordingTimer = null;
let recordingAudioContext = null;
let recordingAnalyser = null;
let recordingAnimation = null;
const zoneResizeHandles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/*
 * WHAT: Implements `clamp`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/*
 * WHAT: Implements `byId`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function byId(id) {
  return domains.find((domain) => domain.id === id);
}

/*
 * WHAT: Implements `el`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function el(tagName, options = {}) {
  const node = document.createElement(tagName);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (options.className) node.className = options.className;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (options.text) node.textContent = options.text;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (options.html) node.innerHTML = options.html;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (options.attrs) {
    Object.entries(options.attrs).forEach(([key, value]) => node.setAttribute(key, value));
  }
  return node;
}

/*
 * WHAT: Implements `requestModelState`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function requestModelState({ refresh = false } = {}) {
  const response = await fetch(refresh ? refreshEndpoint : stateEndpoint, {
    method: refresh ? "POST" : "GET",
    headers: { Accept: "application/json" },
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Model state request failed");
  return payload;
}

/*
 * WHAT: Implements `loadModelState`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function loadModelState({ refresh = false, resetView = false } = {}) {
  stateNotice = refresh ? "Refreshing data model" : "Loading data model";
  render();
  try {
    const state = await requestModelState({ refresh });
    applyModelState(state, { resetView });
    stateNotice = `${state.entities.length} models / ${state.relationships.length} relationships`;
  } catch (err) {
    stateNotice = `Model load failed: ${err.message}`;
  }
  render();
}
