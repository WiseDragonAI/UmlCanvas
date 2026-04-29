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
} from "./content-mcp-model-data.js";

const root = document.getElementById("content-mcp-root");
const diagramSize = { width: 15100, height: 13400 };
const zoomBounds = { min: 0.08, max: 2.2 };
const initialViewportInset = 72;
const backgroundPattern = { honeycomb: 38 };
const stateEndpoint = "/api/content-mcp-model/state";
const refreshEndpoint = "/api/content-mcp-model/refresh";
const positionsEndpoint = "/api/content-mcp-model/positions";
const notesEndpoint = "/api/content-mcp-model/notes";
const transcribeEndpoint = "/api/content-mcp-model/transcribe";
const annotationColors = ["#00c2ff", "#22c55e", "#8b5cf6", "#f59e0b", "#10b981", "#f97316", "#ec4899", "#14b8a6", "#84cc16", "#94a3b8"];
let modelEntities = [];
let modelRelationships = [];
let modelNotes = {};
let canvasAnnotations = [];
let currentModelState = null;
let stateNotice = "Loading canonical model";
let selectedDomainId = "commerce";
let selectedEntityId = "";
let activeFlowId = "lead";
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function byId(id) {
  return domains.find((domain) => domain.id === id);
}

function el(tagName, options = {}) {
  const node = document.createElement(tagName);
  if (options.className) node.className = options.className;
  if (options.text) node.textContent = options.text;
  if (options.html) node.innerHTML = options.html;
  if (options.attrs) {
    Object.entries(options.attrs).forEach(([key, value]) => node.setAttribute(key, value));
  }
  return node;
}

async function requestModelState({ refresh = false } = {}) {
  const response = await fetch(refresh ? refreshEndpoint : stateEndpoint, {
    method: refresh ? "POST" : "GET",
    headers: { Accept: "application/json" },
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Model state request failed");
  return payload;
}

async function loadModelState({ refresh = false, resetView = false } = {}) {
  stateNotice = refresh ? "Refreshing canonical model" : "Loading canonical model";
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

function applyModelState(state, { resetView = false } = {}) {
  currentModelState = state;
  modelEntities = state.entities || [];
  modelRelationships = state.relationships || [];
  modelNotes = state.notes || {};
  canvasAnnotations = normalizeCanvasAnnotations(state.annotations);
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
  if (resetView) hasInitializedCanvasView = false;
}

async function persistEntityPositions(positions) {
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Position save failed");
  applyModelState(payload);
  const count = Object.keys(positions).length;
  stateNotice = `Saved ${count} ${count === 1 ? "position" : "positions"}`;
}

function normalizeCanvasViewport(viewport) {
  if (!viewport || !Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.scale)) {
    return null;
  }
  return {
    x: Math.round(viewport.x),
    y: Math.round(viewport.y),
    scale: clamp(Number(viewport.scale), zoomBounds.min, zoomBounds.max),
  };
}

function currentCanvasViewport() {
  return normalizeCanvasViewport(canvasTransform);
}

async function persistCanvasViewport() {
  const viewport = currentCanvasViewport();
  if (!viewport) return;
  savedCanvasViewport = viewport;
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions: {}, viewport }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Viewport save failed");
  savedCanvasViewport = normalizeCanvasViewport(payload.viewport) || viewport;
}

function normalizeCanvasAnnotations(annotations) {
  if (!Array.isArray(annotations)) return [];
  return annotations
    .map((annotation) => {
      if (!annotation || !Number.isFinite(annotation.x) || !Number.isFinite(annotation.y)) {
        return null;
      }
      const width = Number.isFinite(annotation.width) ? annotation.width : annotation.size;
      const height = Number.isFinite(annotation.height) ? annotation.height : annotation.size;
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

function mergeAnnotationComments(existingAnnotations, incomingAnnotations) {
  const existingById = new Map(existingAnnotations.map((annotation) => [annotation.id, annotation]));
  return incomingAnnotations.map((annotation) => {
    const existing = existingById.get(annotation.id);
    if (!existing) return annotation;
    const commentsById = new Map(existing.comments.map((comment) => [comment.id, comment]));
    annotation.comments.forEach((comment) => commentsById.set(comment.id, comment));
    return { ...annotation, comments: [...commentsById.values()] };
  });
}

async function annotationsForSave() {
  const latest = await requestModelState();
  return mergeAnnotationComments(normalizeCanvasAnnotations(latest.annotations), canvasAnnotations);
}

async function persistCanvasAnnotations() {
  const annotations = await annotationsForSave();
  return persistCanvasAnnotationsPayload({ annotations });
}

async function persistCanvasAnnotationsWithDeletedComments(deletedAnnotationComments) {
  const annotations = await annotationsForSave();
  return persistCanvasAnnotationsPayload({ annotations, deletedAnnotationComments });
}

async function persistCanvasAnnotationsPayload(body) {
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions: {}, ...body }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Annotation save failed");
  applyModelState(payload);
  stateNotice = `Saved ${canvasAnnotations.length} ${canvasAnnotations.length === 1 ? "zone" : "zones"}`;
}

async function persistCanvasAnnotationsAndPositions(positions) {
  const annotations = await annotationsForSave();
  const response = await fetch(positionsEndpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ positions, annotations }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Zone move failed");
  applyModelState(payload);
  const count = Object.keys(positions).length;
  stateNotice = `Saved zone and ${count} ${count === 1 ? "card" : "cards"}`;
}

function scheduleCanvasViewportSave() {
  clearTimeout(viewportSaveTimer);
  viewportSaveTimer = setTimeout(() => {
    persistCanvasViewport().catch((err) => {
      stateNotice = `Viewport save failed: ${err.message}`;
    });
  }, 220);
}

async function saveCardNote(entity) {
  return saveCardConversationMessage(entity.id, noteDrafts[entity.id] ?? "");
}

async function saveCardConversationMessage(entityId, message) {
  const response = await fetch(notesEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ modelName: entityId, role: "operator", message }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Note save failed");
  applyModelState(payload);
  delete noteDrafts[entityId];
  stateNotice = `Saved note for ${entityId}`;
}

async function deleteCardConversationMessage(entityId, noteId) {
  const response = await fetch(notesEndpoint, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ modelName: entityId, noteId }),
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || "Note delete failed");
  applyModelState(payload);
  stateNotice = `Deleted note for ${entityId}`;
}

async function saveZoneConversationMessage(annotationId, message) {
  const text = message.trim();
  if (!text) return;
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === annotationId
      ? {
          ...annotation,
          comments: [
            ...annotation.comments,
            {
              id: `comment-${Date.now()}`,
              role: "operator",
              message: text,
              timestamp: new Date().toISOString(),
            },
          ],
        }
      : annotation,
  );
  await persistCanvasAnnotations();
  stateNotice = `Saved zone note`;
}

async function deleteZoneConversationMessage(annotationId, commentId) {
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === annotationId
      ? { ...annotation, comments: annotation.comments.filter((comment) => comment.id !== commentId) }
      : annotation,
  );
  await persistCanvasAnnotationsWithDeletedComments([{ annotationId, commentId }]);
  stateNotice = "Deleted zone note";
}

function renderPillList(values, className = "pill") {
  const list = el("div", { className: "pill-row" });
  values.forEach((value) => list.append(el("span", { className, text: value })));
  return list;
}

function renderTabs() {
  const nav = el("nav", { className: "tab-shell", attrs: { "aria-label": "UML model tabs" } });
  tabRegistry.forEach((tab) => {
    const button = el("button", {
      className: `tab-button ${tab.status === "ready" ? "is-active" : "is-tbd"}`,
      attrs: {
        type: "button",
        "aria-disabled": tab.status === "tbd" ? "true" : "false",
        title: tab.description,
      },
    });
    button.innerHTML = `<span>${tab.label}</span><small>${tab.status}</small>`;
    nav.append(button);
  });
  return nav;
}

function renderHero() {
  const section = el("section", { className: "hero-panel" });
  const copy = el("div", { className: "hero-copy" });
  copy.append(
    el("p", { className: "eyebrow", text: modelSummary.status }),
    el("h1", { text: modelSummary.title }),
    el("p", { className: "hero-text", text: modelSummary.purpose }),
    el("p", { className: "invariant", text: modelSummary.invariant }),
    renderPillList(modelSummary.scope, "platform-pill"),
  );

  const metrics = el("div", { className: "hero-metrics" });
  [
    ["10", "domains"],
    ["12", "relationship groups"],
    ["4", "core flows"],
    ["6", "state machines"],
  ].forEach(([value, label]) => {
    const item = el("div", { className: "metric-tile" });
    item.append(el("strong", { text: value }), el("span", { text: label }));
    metrics.append(item);
  });

  section.append(copy, metrics);
  return section;
}

function domainForEntity(entity) {
  return byId(entity.domainId) || byId("platform");
}

function visibleEntities() {
  return modelEntities;
}

function visibleRelationships() {
  const entityIds = new Set(visibleEntities().map((entity) => entity.id));
  return modelRelationships.filter(
    (relationship) => entityIds.has(relationship.from) && entityIds.has(relationship.to),
  );
}

function entityById(id) {
  return modelEntities.find((entity) => entity.id === id);
}

function activeEntityCardTab(entity) {
  return entityCardTabs[entity.id] || "spec";
}

function activeElementEntityId() {
  return document.activeElement?.closest?.(".uml-node")?.dataset.entityId || "";
}

function captureActiveNoteDraft() {
  if (!document.activeElement?.classList?.contains("card-note-input")) return;
  const entityId = activeElementEntityId();
  if (!entityId) return;
  noteDrafts = { ...noteDrafts, [entityId]: document.activeElement.value };
}

function captureActiveZoneDraft() {
  if (!document.activeElement?.classList?.contains("zone-comment-input")) return;
  const annotationId = document.activeElement.closest?.(".zone-editor")?.dataset.annotationId || selectedAnnotationId;
  if (!annotationId) return;
  zoneCommentDrafts = { ...zoneCommentDrafts, [annotationId]: document.activeElement.value };
}

function clearCanvasFocus() {
  captureActiveNoteDraft();
  captureActiveZoneDraft();
  document.activeElement?.blur?.();
  selectedEntityId = "";
  selectedEntityIds = new Set();
  selectedAnnotationId = "";
  isDrawingZone = false;
  isShortcutHelpOpen = false;
  stateNotice = `${modelEntities.length} models / ${modelRelationships.length} relationships`;
  render();
}

function handleGlobalKeydown(event) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  clearCanvasFocus();
}

function notesForEntity(entity) {
  return modelNotes[entity.id] || [];
}

function messageRole(message) {
  return message?.role === "assistant" ? "assistant" : "operator";
}

function messageText(message) {
  return message?.message || message?.text || "";
}

function messageTimestamp(message) {
  return message?.timestamp || message?.createdAt || new Date(0).toISOString();
}

function normalizeConversationMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .map((message) => {
      const text = messageText(message).trim();
      if (!text) return null;
      return {
        id: message.id || `message-${Date.now()}`,
        role: messageRole(message),
        message: text,
        timestamp: messageTimestamp(message),
      };
    })
    .filter(Boolean);
}

function noteTooltipText(entity) {
  const count = notesForEntity(entity).length;
  return `${count} ${count === 1 ? "message" : "messages"}`;
}

function conversations() {
  const entityThreads = modelEntities
    .map((entity) => ({
      id: `entity:${entity.id}`,
      kind: "card",
      entityId: entity.id,
      title: entity.title,
      messages: normalizeConversationMessages(notesForEntity(entity)),
      focus: () => {
        selectedEntityId = entity.id;
        selectedDomainId = entity.domainId;
        selectedEntityIds = new Set([entity.id]);
        entityCardTabs = { ...entityCardTabs, [entity.id]: "notes" };
        selectedAnnotationId = "";
      },
    }))
    .filter((conversation) => conversation.messages.length);
  const zoneThreads = canvasAnnotations
    .map((annotation) => ({
      id: `zone:${annotation.id}`,
      kind: "zone",
      annotationId: annotation.id,
      title: annotation.label || annotation.id,
      context: entityIdsIntersectingAnnotation(annotation)
        .map(entityById)
        .filter(Boolean)
        .map((entity) => entity.title),
      messages: normalizeConversationMessages(annotation.comments),
      focus: () => {
        selectedAnnotationId = annotation.id;
        selectedEntityIds = new Set(entityIdsIntersectingAnnotation(annotation));
        selectedEntityId = selectedEntityIds.values().next().value || "";
        selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
      },
    }))
    .filter((conversation) => conversation.messages.length);
  return [...entityThreads, ...zoneThreads];
}

function lastMessage(conversation) {
  return conversation.messages[conversation.messages.length - 1] || null;
}

function needsOperator(conversation) {
  return messageRole(lastMessage(conversation)) === "assistant";
}

function oldestAiResponseTime(conversation) {
  if (needsOperator(conversation)) return new Date(messageTimestamp(lastMessage(conversation))).getTime() || Number.MAX_SAFE_INTEGER;
  const assistantMessages = conversation.messages.filter((message) => messageRole(message) === "assistant");
  if (!assistantMessages.length) return Number.MAX_SAFE_INTEGER;
  return Math.min(...assistantMessages.map((message) => new Date(messageTimestamp(message)).getTime() || Number.MAX_SAFE_INTEGER));
}

function drawerConversations() {
  return conversations()
    .filter((conversation) => !conversationDrawerNeedsOperatorOnly || needsOperator(conversation))
    .sort((first, second) => oldestAiResponseTime(first) - oldestAiResponseTime(second));
}

function activeConversation() {
  return conversations().find((conversation) => conversation.id === activeConversationId) || null;
}

async function deleteConversationMessage(conversation, messageId) {
  if (conversation.kind === "card") {
    await deleteCardConversationMessage(conversation.entityId, messageId);
  } else {
    await deleteZoneConversationMessage(conversation.annotationId, messageId);
  }
  activeConversationId = conversation.id;
}

function appendInlineMarkdown(parent, text) {
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) parent.append(document.createTextNode(text.slice(cursor, match.index)));
    const token = match[0];
    if (token.startsWith("`")) {
      parent.append(el("code", { text: token.slice(1, -1) }));
    } else if (token.startsWith("**")) {
      parent.append(el("strong", { text: token.slice(2, -2) }));
    } else {
      parent.append(el("em", { text: token.slice(1, -1) }));
    }
    cursor = match.index + token.length;
  }
  if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
}

function renderMarkdown(markdown) {
  const container = el("div", { className: "markdown-message" });
  const blocks = markdown.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  if (!blocks.length) return container;
  blocks.forEach((block) => {
    if (/^[-*]\s+/m.test(block)) {
      const list = el("ul");
      block.split("\n").forEach((line) => {
        const itemText = line.replace(/^[-*]\s+/, "").trim();
        if (!itemText) return;
        const item = el("li");
        appendInlineMarkdown(item, itemText);
        list.append(item);
      });
      container.append(list);
      return;
    }
    const paragraph = el("p");
    appendInlineMarkdown(paragraph, block.replace(/\n/g, " "));
    container.append(paragraph);
  });
  return container;
}

function fieldDefinition(field) {
  return field.definition || String(field);
}

function fieldName(field) {
  return field.name || fieldDefinition(field).split(/\s+/)[0];
}

function fieldType(field) {
  const definition = fieldDefinition(field);
  const name = fieldName(field);
  const remainder = definition.slice(name.length).trim();
  const type = remainder.split(/\s+/)[0] || "UNKNOWN";
  return type.replace(/[^a-z0-9_]/gi, "").toUpperCase() || "UNKNOWN";
}

function fieldTypeClass(field) {
  const type = fieldType(field).toLowerCase();
  if (["text", "integer", "real", "blob", "numeric", "boolean", "json"].includes(type)) {
    return `type-${type}`;
  }
  return "type-other";
}

function isPrimaryKeyField(field) {
  return /\bprimary\s+key\b/i.test(fieldDefinition(field));
}

function outboundForeignKeys(entity, field) {
  const name = fieldName(field);
  return modelRelationships.filter((relationship) => relationship.from === entity.id && relationship.fromField === name);
}

function keyMetaForField(entity, field) {
  const keys = [];
  if (isPrimaryKeyField(field)) keys.push({ kind: "PK", target: null });
  outboundForeignKeys(entity, field).forEach((relationship) => {
    keys.push({ kind: "FK", target: `${relationship.to}.${relationship.toField}` });
  });
  return keys;
}

function cardFieldRows(entity) {
  const activeTab = activeEntityCardTab(entity);
  return entity.fields
    .map((field) => ({ field, keys: keyMetaForField(entity, field) }))
    .filter((row) => (activeTab === "keys" ? row.keys.length > 0 : row.keys.length === 0));
}

function relationIsSelected(relationship) {
  return (
    relationship.from === selectedEntityId ||
    relationship.to === selectedEntityId ||
    selectedEntityIds.has(relationship.from) ||
    selectedEntityIds.has(relationship.to)
  );
}

function entityPosition(entity) {
  return entityPositions[entity.id] || { x: entity.x, y: entity.y };
}

function entityIsSelected(entity) {
  return selectedEntityIds.has(entity.id);
}

function linkedEntityIds() {
  const selected = new Set(selectedEntityIds);
  if (selectedEntityId) selected.add(selectedEntityId);
  if (!selected.size) return new Set();
  return visibleRelationships().reduce((ids, relationship) => {
    if (selected.has(relationship.from) && !selected.has(relationship.to)) ids.add(relationship.to);
    if (selected.has(relationship.to) && !selected.has(relationship.from)) ids.add(relationship.from);
    return ids;
  }, new Set());
}

function screenPointToDiagram(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - canvasTransform.x) / canvasTransform.scale,
    y: (event.clientY - rect.top - canvasTransform.y) / canvasTransform.scale,
  };
}

function selectionRectFromPoints(start, end) {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    right: Math.max(start.x, end.x),
    bottom: Math.max(start.y, end.y),
  };
}

function rectsIntersect(first, second) {
  return first.left <= second.right && first.right >= second.left && first.top <= second.bottom && first.bottom >= second.top;
}

function updateSelectionFromRect(rect) {
  selectedEntityIds = new Set(
    visibleEntities()
      .filter((entity) => rectsIntersect(rect, entityRect(entity)))
      .map((entity) => entity.id),
  );
  selectedEntityId = selectedEntityIds.values().next().value || selectedEntityId;
  selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
  stateNotice = selectedEntityIds.size
    ? `${selectedEntityIds.size} selected`
    : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
}

function sourceLayoutBounds() {
  if (!modelEntities.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const left = Math.min(...modelEntities.map((entity) => entity.x));
  const top = Math.min(...modelEntities.map((entity) => entity.y));
  const right = Math.max(...modelEntities.map((entity) => entity.x + entity.w));
  const bottom = Math.max(...modelEntities.map((entity) => entity.y + entityHeight(entity)));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function visibleLayoutBounds() {
  const entities = visibleEntities();
  if (!entities.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const left = Math.min(...entities.map((entity) => entityPosition(entity).x));
  const top = Math.min(...entities.map((entity) => entityPosition(entity).y));
  const right = Math.max(...entities.map((entity) => entityPosition(entity).x + entity.w));
  const bottom = Math.max(...entities.map((entity) => entityPosition(entity).y + entityHeight(entity)));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function renderModelViewer() {
  const section = el("section", { className: "uml-panel" });
  section.append(renderUmlCanvas());
  return section;
}

function renderModelToolbar() {
  const toolbar = el("div", { className: "model-toolbar canvas-toolbar" });
  toolbar.addEventListener("pointerdown", (event) => event.stopPropagation());
  toolbar.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  const status = el("span", { className: "model-state", text: stateNotice });
  if (currentModelState?.source) status.setAttribute("title", currentModelState.source);
  const refresh = el("button", {
    className: "model-refresh-button",
    text: "Refresh",
    attrs: { type: "button" },
  });
  refresh.addEventListener("click", () => {
    loadModelState({ refresh: true, resetView: true });
  });
  const drawer = el("button", {
    className: `model-refresh-button ${isConversationDrawerOpen ? "is-active" : ""}`,
    text: `Conversations ${conversations().length}`,
    attrs: { type: "button", "aria-pressed": isConversationDrawerOpen ? "true" : "false" },
  });
  drawer.addEventListener("click", () => {
    isConversationDrawerOpen = !isConversationDrawerOpen;
    render();
  });
  const zoneButton = el("button", {
    className: `model-refresh-button ${isDrawingZone ? "is-active" : ""}`,
    text: "Zone",
    attrs: { type: "button", "aria-pressed": isDrawingZone ? "true" : "false" },
  });
  zoneButton.addEventListener("click", () => {
    isDrawingZone = !isDrawingZone;
    isShortcutHelpOpen = false;
    stateNotice = isDrawingZone ? "Drag canvas to draw a rectangle" : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
    render();
  });
  const helpButton = el("button", {
    className: `model-refresh-button ${isShortcutHelpOpen ? "is-active" : ""}`,
    text: "Help",
    attrs: { type: "button", "aria-pressed": isShortcutHelpOpen ? "true" : "false" },
  });
  helpButton.addEventListener("click", () => {
    isShortcutHelpOpen = !isShortcutHelpOpen;
    render();
  });
  const swatches = el("div", { className: "annotation-swatches", attrs: { "aria-label": "Zone colors" } });
  annotationColors.forEach((color) => {
    const swatch = el("button", {
      className: `annotation-swatch ${color === activeAnnotationColor ? "is-active" : ""}`,
      attrs: {
        type: "button",
        title: color,
        "aria-label": `Use ${color}`,
        style: `--swatch:${color};`,
      },
    });
    swatch.addEventListener("click", () => {
      activeAnnotationColor = color;
      isDrawingZone = true;
      stateNotice = "Drag canvas to draw a rectangle";
      render();
    });
    swatches.append(swatch);
  });
  toolbar.append(status, swatches, zoneButton, helpButton, drawer, refresh);
  if (isShortcutHelpOpen) toolbar.append(renderShortcutHelp());
  return toolbar;
}

function renderShortcutHelp() {
  const panel = el("aside", { className: "shortcut-help", attrs: { role: "dialog", "aria-label": "Keyboard shortcuts" } });
  panel.append(el("p", { className: "eyebrow", text: "help" }), el("h2", { text: "Keyboard shortcuts" }));
  const shortcuts = [
    ["Mouse wheel", "Zoom canvas"],
    ["Drag empty canvas", "Move canvas"],
    ["Drag card", "Move card"],
    ["Ctrl + click cards", "Select multiple cards"],
    ["Ctrl + drag canvas", "Select cards in a rectangle"],
    ["Zone, then drag", "Draw a colored rectangle"],
    ["Click selected zone edge", "Resize zone"],
    ["Ctrl + Enter in notes", "Post note"],
    ["Escape", "Unfocus, clear selection, close help, stop zone drawing"],
  ];
  const list = el("ol", { className: "shortcut-list" });
  shortcuts.forEach(([keys, action]) => {
    const item = el("li");
    item.append(el("kbd", { text: keys }), el("span", { text: action }));
    list.append(item);
  });
  panel.append(list);
  return panel;
}

function renderConversationDrawer() {
  const drawer = el("aside", { className: "conversation-drawer" });
  drawer.addEventListener("pointerdown", (event) => event.stopPropagation());
  drawer.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  const selectedConversation = activeConversation();
  if (selectedConversation) {
    drawer.append(renderConversationDetail(selectedConversation));
    return drawer;
  }
  const header = el("div", { className: "conversation-drawer-header" });
  const copy = el("div");
  copy.append(el("p", { className: "eyebrow", text: "conversation ledger" }), el("h2", { text: "Open threads" }));
  const needsOperatorCount = conversations().filter(needsOperator).length;
  const filter = el("button", {
    className: `conversation-filter ${conversationDrawerNeedsOperatorOnly ? "is-active" : ""}`,
    text: `Needs operator ${needsOperatorCount}`,
    attrs: { type: "button", "aria-pressed": conversationDrawerNeedsOperatorOnly ? "true" : "false" },
  });
  filter.addEventListener("click", () => {
    conversationDrawerNeedsOperatorOnly = !conversationDrawerNeedsOperatorOnly;
    render();
  });
  header.append(copy, filter);

  const list = el("ol", { className: "conversation-list" });
  const items = drawerConversations();
  if (!items.length) {
    list.append(el("li", { className: "conversation-empty", text: "No conversations in this filter." }));
  } else {
    items.forEach((conversation) => {
      const last = lastMessage(conversation);
      const item = el("li", { className: `conversation-item ${needsOperator(conversation) ? "needs-operator" : ""}` });
      const open = el("button", { className: "conversation-open", attrs: { type: "button" } });
      open.append(
        el("span", { className: "conversation-kind", text: conversation.kind }),
        el("strong", { text: conversation.title }),
        el("span", {
          className: "conversation-meta",
          text: `${conversation.messages.length} messages / last ${messageRole(last) === "assistant" ? "AI" : "operator"}`,
        }),
        el("p", { text: messageText(last) }),
      );
      open.addEventListener("click", () => {
        activeConversationId = conversation.id;
        conversation.focus();
        render();
      });
      item.append(open);
      list.append(item);
    });
  }
  drawer.append(header, list);
  return drawer;
}

function renderConversationDetail(conversation) {
  const shell = el("section", { className: "conversation-detail" });
  const header = el("div", { className: "conversation-detail-header" });
  const back = el("button", { className: "conversation-back", text: "Threads", attrs: { type: "button" } });
  back.addEventListener("click", () => {
    activeConversationId = "";
    render();
  });
  const title = el("div");
  title.append(
    el("p", { className: "eyebrow", text: `${conversation.kind} conversation` }),
    el("h2", { text: conversation.title }),
  );
  header.append(back, title);
  shell.append(header);
  if (conversation.kind === "zone" && conversation.context?.length) {
    shell.append(el("p", { className: "conversation-context", text: `Context cards: ${conversation.context.join(", ")}` }));
  }

  const history = el("ol", { className: "conversation-history" });
  conversation.messages.forEach((message) => {
    const item = el("li", { className: `conversation-message role-${messageRole(message)}` });
    const meta = el("div", { className: "conversation-message-meta" });
    meta.append(el("span", { className: "conversation-message-role", text: messageRole(message) === "assistant" ? "AI" : "You" }));
    const remove = el("button", { className: "conversation-message-delete", text: "Delete", attrs: { type: "button" } });
    remove.addEventListener("click", () => {
      deleteConversationMessage(conversation, message.id)
        .then(() => render())
        .catch((err) => {
          stateNotice = `Note delete failed: ${err.message}`;
          render();
        });
    });
    meta.append(remove);
    item.append(
      meta,
      renderMarkdown(messageText(message)),
    );
    history.append(item);
  });
  shell.append(history, renderConversationComposer(conversation));
  return shell;
}

function renderConversationComposer(conversation) {
  const composer = el("div", { className: "conversation-composer" });
  const input = el("textarea", {
    className: "conversation-input",
    attrs: { rows: "5", placeholder: "Write markdown", "aria-label": `${conversation.title} message` },
  });
  input.value = conversationDrafts[conversation.id] || "";
  input.addEventListener("input", () => {
    conversationDrafts = { ...conversationDrafts, [conversation.id]: input.value };
  });
  input.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.key === "Enter") submitConversationMessage(conversation, input.value);
  });
  const actions = el("div", { className: "conversation-actions" });
  if (recordingConversationId === conversation.id) {
    actions.append(renderRecordingMeter());
  }
  const voice = el("button", {
    className: `conversation-voice ${recordingConversationId === conversation.id ? "is-recording" : ""}`,
    text: recordingConversationId === conversation.id ? "Stop voice" : "Voice",
    attrs: { type: "button" },
  });
  voice.addEventListener("click", () => toggleVoiceRecording(conversation));
  const post = el("button", { className: "conversation-post", text: "Post", attrs: { type: "button" } });
  post.addEventListener("click", () => submitConversationMessage(conversation, input.value));
  actions.append(voice, post);
  composer.append(input, actions);
  return composer;
}

function renderRecordingMeter() {
  const meter = el("div", {
    className: "voice-meter",
    attrs: {
      style: `--voice-level:${recordingLevel};`,
      "data-recording-id": recordingConversationId,
    },
  });
  meter.append(
    el("span", { className: "voice-duration", text: formatDuration(recordingDurationSec) }),
    el("span", { className: "voice-level", attrs: { "aria-label": "Voice level" } }),
  );
  return meter;
}

function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

async function submitConversationMessage(conversation, rawMessage) {
  const message = rawMessage.trim();
  if (!message) return;
  try {
    if (conversation.kind === "card") {
      await saveCardConversationMessage(conversation.entityId, message);
    } else {
      await saveZoneConversationMessage(conversation.annotationId, message);
    }
    const drafts = { ...conversationDrafts };
    delete drafts[conversation.id];
    conversationDrafts = drafts;
    activeConversationId = conversation.id;
    render();
  } catch (err) {
    stateNotice = `Conversation save failed: ${err.message}`;
    render();
  }
}

async function toggleVoiceRecording(conversation) {
  if (recordingConversationId === conversation.id && voiceRecorder) {
    voiceRecorder.stop();
    return;
  }
  if (voiceRecorder) voiceRecorder.stop();
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    stateNotice = "Voice recording unavailable in this browser";
    render();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    voiceChunks = [];
    voiceRecorder = new MediaRecorder(stream);
    recordingConversationId = conversation.id;
    startRecordingTelemetry(stream);
    voiceRecorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) voiceChunks.push(event.data);
    });
    voiceRecorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      stopRecordingTelemetry();
      transcribeVoiceChunks(conversation, voiceChunks);
      voiceRecorder = null;
      recordingConversationId = "";
      render();
    });
    voiceRecorder.start();
    stateNotice = "Recording voice note";
    render();
  } catch (err) {
    stateNotice = `Voice recording failed: ${err.message}`;
    render();
  }
}

function startRecordingTelemetry(stream) {
  recordingStartedAt = Date.now();
  recordingDurationSec = 0;
  recordingLevel = 0;
  clearInterval(recordingTimer);
  recordingTimer = setInterval(() => {
    recordingDurationSec = Math.max(0, Math.floor((Date.now() - recordingStartedAt) / 1000));
    updateRecordingTelemetryDom();
  }, 100);
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    recordingAudioContext = new AudioContextCtor();
    recordingAnalyser = recordingAudioContext.createAnalyser();
    recordingAnalyser.fftSize = 256;
    recordingAudioContext.createMediaStreamSource(stream).connect(recordingAnalyser);
    updateRecordingLevel();
  } catch (err) {
    recordingLevel = 0;
  }
}

function updateRecordingLevel() {
  if (!recordingAnalyser) return;
  const samples = new Uint8Array(recordingAnalyser.frequencyBinCount);
  recordingAnalyser.getByteTimeDomainData(samples);
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample - 128)), 0);
  recordingLevel = clamp(peak / 48, 0, 1);
  recordingAnimation = requestAnimationFrame(updateRecordingLevel);
}

function updateRecordingTelemetryDom() {
  const meter = document.querySelector(`.voice-meter[data-recording-id="${recordingConversationId}"]`);
  if (!meter) return;
  meter.style.setProperty("--voice-level", String(recordingLevel));
  const duration = meter.querySelector(".voice-duration");
  if (duration) duration.textContent = formatDuration(recordingDurationSec);
}

function stopRecordingTelemetry() {
  clearInterval(recordingTimer);
  recordingTimer = null;
  if (recordingAnimation) cancelAnimationFrame(recordingAnimation);
  recordingAnimation = null;
  recordingAnalyser = null;
  recordingAudioContext?.close?.();
  recordingAudioContext = null;
}

async function transcribeVoiceChunks(conversation, chunks) {
  if (!chunks.length) return;
  try {
    const audio = new Blob(chunks, { type: chunks[0].type || "audio/webm" });
    const form = new FormData();
    form.append("audio", audio, "conversation-note.webm");
    const response = await fetch(transcribeEndpoint, { method: "POST", body: form });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : { error: await response.text() };
    if (!response.ok || payload.error) throw new Error(payload.error || "Transcription failed");
    const previous = conversationDrafts[conversation.id] || "";
    conversationDrafts = {
      ...conversationDrafts,
      [conversation.id]: [previous.trim(), payload.text.trim()].filter(Boolean).join("\n\n"),
    };
    activeConversationId = conversation.id;
    stateNotice = "Voice note transcribed";
    render();
  } catch (err) {
    stateNotice = `Voice transcription failed: ${err.message}`;
    render();
  }
}

function renderUmlCanvas() {
  const canvas = el("div", { className: "uml-canvas", attrs: { role: "img", "aria-label": "Entity relationship diagram" } });
  if (!visibleEntities().length) {
    const empty = el("div", { className: "canvas-empty", text: stateNotice });
    canvas.append(empty, renderModelToolbar());
    if (isConversationDrawerOpen) canvas.append(renderConversationDrawer());
    return canvas;
  }
  if (!hasInitializedCanvasView) {
    const bounds = visibleLayoutBounds();
    canvasTransform = savedCanvasViewport || { x: initialViewportInset - bounds.left, y: initialViewportInset - bounds.top, scale: 1 };
    hasInitializedCanvasView = true;
  }
  expandDiagramBoundsForVisibleEntities();
  const stage = el("div", {
    className: "uml-stage",
    attrs: { style: `width:${diagramBounds.width}px; height:${diagramBounds.height}px;` },
  });
  const edgeSvg = createRelationshipSvg("uml-edges");
  const edgeOverlaySvg = createRelationshipSvg("uml-edge-overlay");
  resizeRelationshipSvg(edgeSvg);
  resizeRelationshipSvg(edgeOverlaySvg);
  renderRelationshipEdges(edgeSvg, edgeOverlaySvg);

  renderCanvasAnnotations(stage);
  stage.append(edgeSvg, edgeOverlaySvg);
  const linkedIds = linkedEntityIds();
  visibleEntities().forEach((entity) => {
    const domain = domainForEntity(entity);
    const position = entityPosition(entity);
    const node = el("article", {
      className: `uml-node accent-${domain.accent} ${entity.id === selectedEntityId ? "is-selected" : ""} ${entityIsSelected(entity) ? "is-zone-selected" : ""} ${linkedIds.has(entity.id) ? "is-linked" : ""}`,
      attrs: {
        role: "button",
        tabindex: "0",
        style: `left:${position.x}px; top:${position.y}px; width:${entity.w}px; min-height:${entityHeight(entity)}px;`,
        "data-entity-id": entity.id,
      },
    });
    node.append(renderCardHeader(entity, domain));
    node.append(renderCardTabs(entity), renderCardFieldList(entity));
    node.addEventListener("pointerdown", (event) => startNodeDrag(event, canvas, stage, node, entity));
    stage.append(node);
  });
  if (selectedAnnotationId) stage.append(renderZoneEditor());
  canvas.append(stage);
  canvas.append(renderModelToolbar());
  if (isConversationDrawerOpen) canvas.append(renderConversationDrawer());
  applyCanvasTransform(stage, canvas);
  canvas.addEventListener("wheel", (event) => handleCanvasWheel(event, canvas, stage), { passive: false });
  canvas.addEventListener("pointerdown", (event) => startCanvasPan(event, canvas, stage));
  return canvas;
}

function renderCardHeader(entity, domain) {
  const header = el("div", { className: "card-header" });
  const copy = el("div", { className: "card-title-block" });
  copy.append(el("span", { className: "uml-node-domain", text: domain.title }), el("strong", { text: entity.title }));
  header.append(copy);
  return header;
}

function renderCardTabs(entity) {
  const tabs = el("div", { className: "card-tabs", attrs: { role: "tablist", "aria-label": `${entity.title} fields` } });
  [
    ["spec", "Spec"],
    ["fields", "Fields"],
    ["keys", "Keys"],
    ["notes", "Notes"],
  ].forEach(([id, label]) => {
    const active = activeEntityCardTab(entity) === id;
    const isNotesTab = id === "notes";
    const tooltip = isNotesTab ? noteTooltipText(entity) : null;
    const button = el("button", {
      className: `card-tab ${active ? "is-active" : ""}`,
      attrs: {
        type: "button",
        role: "tab",
        "aria-selected": active ? "true" : "false",
        ...(tooltip
          ? {
              "aria-label": `Notes, ${tooltip}`,
              "data-tooltip": tooltip,
              title: tooltip,
            }
          : {}),
      },
    });
    button.append(el("span", { text: label }));
    const noteCount = isNotesTab ? notesForEntity(entity).length : 0;
    if (noteCount > 0) {
      button.append(el("span", { className: "card-tab-badge", text: String(noteCount) }));
    }
    button.addEventListener("pointerdown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      entityCardTabs = { ...entityCardTabs, [entity.id]: id };
      selectedEntityId = entity.id;
      selectedDomainId = entity.domainId;
      render();
    });
    tabs.append(button);
  });
  return tabs;
}

function renderCardFieldList(entity) {
  if (activeEntityCardTab(entity) === "notes") return renderCardNotes(entity);
  if (activeEntityCardTab(entity) === "spec") return renderCardSpec(entity);
  const rows = cardFieldRows(entity);
  const list = el("ul", {
    className: "uml-fields",
    attrs: { "data-panel": activeEntityCardTab(entity) },
  });
  if (!rows.length) {
    list.append(el("li", { className: "empty-field-row", text: "No fields in this tab" }));
    return list;
  }
  rows.forEach(({ field, keys }) => {
    const item = el("li", { className: "uml-field-row" });
    const main = el("span", { className: "field-main" });
    main.append(
      el("span", { className: "field-name", text: fieldName(field) }),
      el("span", { className: `field-type ${fieldTypeClass(field)}`, text: fieldType(field) }),
    );
    item.append(main);
    if (keys.length) item.append(renderKeyBadges(keys));
    list.append(item);
  });
  return list;
}

function renderCardSpec(entity) {
  const panel = el("div", { className: "card-spec-panel" });
  [
    ["WHAT", entity.comment?.what],
    ["WHY", entity.comment?.why],
  ].forEach(([label, value]) => {
    const block = el("section", { className: `card-spec-block ${value ? "" : "is-missing"}`.trim() });
    block.append(
      el("h4", { text: label }),
      el("p", { text: value || "Missing parseable canonical comment." }),
    );
    panel.append(block);
  });
  return panel;
}

function renderCardNotes(entity) {
  const panel = el("div", { className: "card-notes-panel" });
  const thread = el("ol", { className: "card-note-thread" });
  thread.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  thread.addEventListener("scroll", () => {
    noteThreadScrollTops = { ...noteThreadScrollTops, [entity.id]: thread.scrollTop };
  });
  const notes = notesForEntity(entity);
  if (!notes.length) {
    thread.append(el("li", { className: "card-note-empty", text: "No notes yet." }));
  } else {
    notes.forEach((note) => {
      const item = el("li", { className: `card-note-message role-${note.role}` });
      const meta = el("div", { className: "card-note-meta" });
      meta.append(el("span", { className: "card-note-role", text: note.role === "assistant" ? "AI" : "You" }));
      const remove = el("button", { className: "note-delete-button", text: "Delete", attrs: { type: "button" } });
      remove.addEventListener("pointerdown", (event) => event.stopPropagation());
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        deleteCardConversationMessage(entity.id, note.id)
          .then(() => render())
          .catch((err) => {
            stateNotice = `Note delete failed: ${err.message}`;
            render();
          });
      });
      meta.append(remove);
      item.append(
        meta,
        el("p", { text: note.message }),
      );
      thread.append(item);
    });
  }

  const composer = el("div", { className: "card-note-composer" });
  const input = el("textarea", {
    className: "card-note-input",
    attrs: {
      rows: "4",
      placeholder: "Add note",
      "aria-label": `${entity.title} note`,
    },
  });
  input.value = noteDrafts[entity.id] ?? "";
  input.addEventListener("pointerdown", (event) => event.stopPropagation());
  input.addEventListener("click", (event) => event.stopPropagation());
  input.addEventListener("input", () => {
    noteDrafts[entity.id] = input.value;
  });
  function submitNote(event) {
    event.preventDefault();
    event.stopPropagation();
    noteDrafts[entity.id] = input.value;
    saveCardNote(entity)
      .then(() => render())
      .catch((err) => {
        stateNotice = `Note save failed: ${err.message}`;
        render();
      });
  }
  input.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.key === "Enter") submitNote(event);
  });
  const save = el("button", {
    className: "card-note-save",
    text: "Post",
    attrs: { type: "button" },
  });
  save.addEventListener("pointerdown", (event) => event.stopPropagation());
  save.addEventListener("click", submitNote);
  composer.append(input, save);
  panel.append(thread, composer);
  requestAnimationFrame(() => {
    thread.scrollTop = noteThreadScrollTops[entity.id] || 0;
  });
  return panel;
}

function renderKeyBadges(keys) {
  const row = el("span", { className: "key-badges" });
  keys.forEach((key) => {
    const badge = el("span", { className: `key-badge key-${key.kind.toLowerCase()}` });
    badge.append(el("span", { text: key.kind }));
    if (key.target) badge.append(el("small", { text: key.target }));
    row.append(badge);
  });
  return row;
}

function applyCanvasTransform(stage, canvas = stage.closest(".uml-canvas")) {
  stage.style.transform = `matrix(${canvasTransform.scale}, 0, 0, ${canvasTransform.scale}, ${canvasTransform.x}, ${canvasTransform.y})`;
  if (!canvas) return;
  canvas.style.setProperty("--canvas-scale", String(canvasTransform.scale));
  canvas.style.setProperty("--zone-label-font-size", `${15 / canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-bg-x", `${canvasTransform.x}px`);
  canvas.style.setProperty("--canvas-bg-y", `${canvasTransform.y}px`);
  canvas.style.setProperty("--canvas-honeycomb-width", `${2 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-height", `${3.46 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-step-x", `${backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-step-y", `${1.73 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
}

function renderCanvasAnnotations(stage) {
  canvasAnnotations.forEach((annotation) => {
    const zone = el("div", {
      className: `canvas-color-zone ${annotation.id === selectedAnnotationId ? "is-selected" : ""}`,
      attrs: {
        style: `left:${annotation.x}px; top:${annotation.y}px; width:${annotation.width}px; height:${annotation.height}px; --zone:${annotation.color};`,
        "data-annotation-id": annotation.id,
      },
    });
    zone.addEventListener("pointerdown", (event) => startAnnotationInteraction(event, stage.closest(".uml-canvas"), stage, zone));
    if (annotation.id === selectedAnnotationId) {
      zoneResizeHandles.forEach((handle) => {
        const resizeHandle = el("span", {
          className: `zone-resize-handle handle-${handle}`,
          attrs: { "data-resize-handle": handle },
        });
        resizeHandle.addEventListener("pointerdown", (event) =>
          startAnnotationResize(event, stage.closest(".uml-canvas"), stage, zone, handle),
        );
        zone.append(resizeHandle);
      });
    }
    stage.append(zone);
    if (annotation.label) {
      stage.append(
        el("span", {
          className: "canvas-zone-label",
          text: annotation.label,
          attrs: {
            style: `left:${annotation.x + 14}px; top:${annotation.y + 12}px; width:${Math.max(0, annotation.width - 28)}px; --zone:${annotation.color};`,
            "data-annotation-id": annotation.id,
          },
        }),
      );
    }
  });
}

function handleCanvasWheel(event, canvas, stage) {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const pointerX = event.clientX - rect.left;
  const pointerY = event.clientY - rect.top;
  const diagramX = (pointerX - canvasTransform.x) / canvasTransform.scale;
  const diagramY = (pointerY - canvasTransform.y) / canvasTransform.scale;
  const nextScale = clamp(canvasTransform.scale * Math.exp(-event.deltaY * 0.0015), zoomBounds.min, zoomBounds.max);
  canvasTransform = {
    x: pointerX - diagramX * nextScale,
    y: pointerY - diagramY * nextScale,
    scale: nextScale,
  };
  applyCanvasTransform(stage, canvas);
  scheduleCanvasViewportSave();
}

function startCanvasPan(event, canvas, stage) {
  if (event.button !== 0 || event.target.closest(".uml-node")) return;
  if (event.target.closest(".canvas-color-zone")) return;
  if (isDrawingZone) {
    startZoneDrawing(event, canvas);
    return;
  }
  if (event.ctrlKey) {
    startZoneSelection(event, canvas);
    return;
  }
  startCanvasDrag(event, canvas, stage, { clearOnClick: true });
}

function startCanvasDrag(event, canvas, stage, { clearOnClick = false, onClick = null } = {}) {
  event.preventDefault();
  canvas.classList.add("is-panning");
  canvas.setPointerCapture(event.pointerId);
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    originX: canvasTransform.x,
    originY: canvasTransform.y,
    moved: false,
  };

  function move(moveEvent) {
    if (Math.abs(moveEvent.clientX - start.pointerX) > 2 || Math.abs(moveEvent.clientY - start.pointerY) > 2) {
      start.moved = true;
    }
    canvasTransform = {
      x: start.originX + moveEvent.clientX - start.pointerX,
      y: start.originY + moveEvent.clientY - start.pointerY,
      scale: canvasTransform.scale,
    };
    applyCanvasTransform(stage, canvas);
  }

  function stop() {
    canvas.classList.remove("is-panning");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    if (!start.moved && clearOnClick) {
      clearCanvasFocus();
      return;
    }
    if (!start.moved && onClick) {
      onClick();
      return;
    }
    if (!start.moved) return;
    persistCanvasViewport().catch((err) => {
      stateNotice = `Viewport save failed: ${err.message}`;
    });
  }

  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

function rectangleFromPoints(start, end) {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(deltaX),
    height: Math.abs(deltaY),
  };
}

function startZoneDrawing(event, canvas) {
  event.preventDefault();
  event.stopPropagation();
  canvas.classList.add("is-drawing-zone");
  canvas.setPointerCapture(event.pointerId);
  const startDiagram = screenPointToDiagram(event, canvas);
  const preview = el("div", {
    className: "zone-draw-preview",
    attrs: { style: `--zone:${activeAnnotationColor};` },
  });
  canvas.append(preview);

  function drawPreview(rectangle) {
    const left = rectangle.x * canvasTransform.scale + canvasTransform.x;
    const top = rectangle.y * canvasTransform.scale + canvasTransform.y;
    const width = rectangle.width * canvasTransform.scale;
    const height = rectangle.height * canvasTransform.scale;
    preview.style.left = `${left}px`;
    preview.style.top = `${top}px`;
    preview.style.width = `${width}px`;
    preview.style.height = `${height}px`;
  }

  function move(moveEvent) {
    drawPreview(rectangleFromPoints(startDiagram, screenPointToDiagram(moveEvent, canvas)));
  }

  function stop(stopEvent) {
    const rectangle = rectangleFromPoints(startDiagram, screenPointToDiagram(stopEvent, canvas));
    preview.remove();
    canvas.classList.remove("is-drawing-zone");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    if (rectangle.width < 12 || rectangle.height < 12) {
      render();
      return;
    }
    const id = `zone-${Date.now()}`;
    canvasAnnotations = [
      ...canvasAnnotations,
      {
        id,
        x: Math.round(rectangle.x),
        y: Math.round(rectangle.y),
        width: Math.round(rectangle.width),
        height: Math.round(rectangle.height),
        color: activeAnnotationColor,
        label: "",
        comments: [],
      },
    ];
    selectedAnnotationId = id;
    persistCanvasAnnotations()
      .then(() => render())
      .catch((err) => {
        stateNotice = `Zone save failed: ${err.message}`;
        render();
      });
  }

  drawPreview({ x: startDiagram.x, y: startDiagram.y, width: 0, height: 0 });
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

function annotationContainsPoint(annotation, point) {
  return (
    point.x >= annotation.x &&
    point.x <= annotation.x + annotation.width &&
    point.y >= annotation.y &&
    point.y <= annotation.y + annotation.height
  );
}

function annotationRect(annotation) {
  return {
    left: annotation.x,
    top: annotation.y,
    right: annotation.x + annotation.width,
    bottom: annotation.y + annotation.height,
    width: annotation.width,
    height: annotation.height,
  };
}

function entityIdsIntersectingAnnotation(annotation) {
  const rect = annotationRect(annotation);
  return visibleEntities()
    .filter((entity) => rectsIntersect(rect, entityRect(entity)))
    .map((entity) => entity.id);
}

function selectAnnotationAtPoint(point) {
  const hits = canvasAnnotations.filter((annotation) => annotationContainsPoint(annotation, point));
  if (!hits.length) return null;
  const selectedIndex = hits.findIndex((annotation) => annotation.id === selectedAnnotationId);
  const next = hits[(selectedIndex + 1) % hits.length];
  selectedAnnotationId = next.id;
  const intersectingIds = entityIdsIntersectingAnnotation(next);
  selectedEntityIds = new Set(intersectingIds);
  selectedEntityId = intersectingIds[0] || "";
  selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
  stateNotice = `${hits.length} ${hits.length === 1 ? "zone" : "zones"} at point`;
  return next;
}

function startAnnotationInteraction(event, canvas, stage, zoneNode) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  if (zoneNode.dataset.annotationId !== selectedAnnotationId) {
    const point = screenPointToDiagram(event, canvas);
    startCanvasDrag(event, canvas, stage, {
      onClick: () => {
        selectAnnotationAtPoint(point);
        render();
      },
    });
    return;
  }
  const selected = selectedAnnotation();
  if (!selected) return;
  const selectedZoneNode = stage.querySelector(`[data-annotation-id="${selected.id}"]`) || zoneNode;
  zoneNode.setPointerCapture(event.pointerId);
  const dragEntities = [...selectedEntityIds].map(entityById).filter(Boolean);
  const entityOrigins = Object.fromEntries(dragEntities.map((entity) => [entity.id, entityPosition(entity)]));
  const annotationOrigin = { ...selected };
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    moved: false,
  };

  function move(moveEvent) {
    const deltaX = (moveEvent.clientX - start.pointerX) / canvasTransform.scale;
    const deltaY = (moveEvent.clientY - start.pointerY) / canvasTransform.scale;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) start.moved = true;
    const nextAnnotation = {
      ...annotationOrigin,
      x: Math.round(annotationOrigin.x + deltaX),
      y: Math.round(annotationOrigin.y + deltaY),
    };
    updateSelectedAnnotation(() => nextAnnotation);
    expandDiagramBoundsForAnnotation(nextAnnotation);
    positionZoneNode(selectedZoneNode, nextAnnotation);
    positionZoneCompanions(stage, nextAnnotation);
    dragEntities.forEach((entity) => {
      const origin = entityOrigins[entity.id];
      const next = {
        x: Math.round(origin.x + deltaX),
        y: Math.round(origin.y + deltaY),
      };
      entityPositions[entity.id] = next;
      expandDiagramBoundsForPosition(next, entity);
      const dragNode = stage.querySelector(`[data-entity-id="${entity.id}"]`);
      if (dragNode) positionNode(dragNode, entity, next);
    });
    stage.style.width = `${diagramBounds.width}px`;
    stage.style.height = `${diagramBounds.height}px`;
    refreshRelationshipLayers(stage);
  }

  function stop() {
    if (zoneNode.hasPointerCapture(event.pointerId)) zoneNode.releasePointerCapture(event.pointerId);
    zoneNode.removeEventListener("pointermove", move);
    zoneNode.removeEventListener("pointerup", stop);
    zoneNode.removeEventListener("pointercancel", stop);
    if (!start.moved) {
      render();
      return;
    }
    const movedPositions = Object.fromEntries(dragEntities.map((entity) => [entity.id, entityPosition(entity)]));
    persistCanvasAnnotationsAndPositions(movedPositions)
      .then(() => render())
      .catch((err) => {
        stateNotice = `Zone move failed: ${err.message}`;
        render();
      });
  }

  zoneNode.addEventListener("pointermove", move);
  zoneNode.addEventListener("pointerup", stop);
  zoneNode.addEventListener("pointercancel", stop);
}

function resizedAnnotationRect(origin, deltaX, deltaY, handle) {
  const minSize = 32;
  const right = origin.x + origin.width;
  const bottom = origin.y + origin.height;
  let x = origin.x;
  let y = origin.y;
  let width = origin.width;
  let height = origin.height;
  if (handle.includes("w")) {
    x = Math.min(origin.x + deltaX, right - minSize);
    width = right - x;
  }
  if (handle.includes("e")) {
    width = Math.max(minSize, origin.width + deltaX);
  }
  if (handle.includes("n")) {
    y = Math.min(origin.y + deltaY, bottom - minSize);
    height = bottom - y;
  }
  if (handle.includes("s")) {
    height = Math.max(minSize, origin.height + deltaY);
  }
  return {
    ...origin,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function positionZoneNode(zoneNode, annotation) {
  zoneNode.style.left = `${annotation.x}px`;
  zoneNode.style.top = `${annotation.y}px`;
  zoneNode.style.width = `${annotation.width}px`;
  zoneNode.style.height = `${annotation.height}px`;
}

function zoneEditorWidth(annotation) {
  return clamp(annotation.width - 24, 280, 380);
}

function positionZoneEditor(editorNode, annotation) {
  editorNode.style.left = `${annotation.x + 12}px`;
  editorNode.style.top = `${annotation.y + 12}px`;
  editorNode.style.width = `${zoneEditorWidth(annotation)}px`;
  editorNode.style.setProperty("--zone", annotation.color);
}

function positionZoneLabel(labelNode, annotation) {
  labelNode.style.left = `${annotation.x + 14}px`;
  labelNode.style.top = `${annotation.y + 12}px`;
  labelNode.style.width = `${Math.max(0, annotation.width - 28)}px`;
  labelNode.style.setProperty("--zone", annotation.color);
}

function positionZoneCompanions(stage, annotation) {
  const editorNode = stage.querySelector(`.zone-editor[data-annotation-id="${annotation.id}"]`);
  if (editorNode) positionZoneEditor(editorNode, annotation);
  const labelNode = stage.querySelector(`.canvas-zone-label[data-annotation-id="${annotation.id}"]`);
  if (labelNode) positionZoneLabel(labelNode, annotation);
}

function startAnnotationResize(event, canvas, stage, zoneNode, handle) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  selectedAnnotationId = zoneNode.dataset.annotationId || selectedAnnotationId;
  const annotation = selectedAnnotation();
  if (!annotation) return;
  const handleNode = event.currentTarget;
  handleNode.setPointerCapture(event.pointerId);
  const origin = { ...annotation };
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    moved: false,
  };

  function move(moveEvent) {
    const deltaX = (moveEvent.clientX - start.pointerX) / canvasTransform.scale;
    const deltaY = (moveEvent.clientY - start.pointerY) / canvasTransform.scale;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) start.moved = true;
    const nextAnnotation = resizedAnnotationRect(origin, deltaX, deltaY, handle);
    updateSelectedAnnotation(() => nextAnnotation);
    expandDiagramBoundsForAnnotation(nextAnnotation);
    positionZoneNode(zoneNode, nextAnnotation);
    positionZoneCompanions(stage, nextAnnotation);
    stage.style.width = `${diagramBounds.width}px`;
    stage.style.height = `${diagramBounds.height}px`;
  }

  function stop() {
    if (handleNode.hasPointerCapture(event.pointerId)) handleNode.releasePointerCapture(event.pointerId);
    handleNode.removeEventListener("pointermove", move);
    handleNode.removeEventListener("pointerup", stop);
    handleNode.removeEventListener("pointercancel", stop);
    if (!start.moved) {
      render();
      return;
    }
    const next = selectedAnnotation();
    selectedEntityIds = new Set(next ? entityIdsIntersectingAnnotation(next) : []);
    selectedEntityId = selectedEntityIds.values().next().value || "";
    selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
    persistCanvasAnnotations()
      .then(() => render())
      .catch((err) => {
        stateNotice = `Zone resize failed: ${err.message}`;
        render();
      });
  }

  handleNode.addEventListener("pointermove", move);
  handleNode.addEventListener("pointerup", stop);
  handleNode.addEventListener("pointercancel", stop);
}

function selectedAnnotation() {
  return canvasAnnotations.find((annotation) => annotation.id === selectedAnnotationId) || null;
}

function updateSelectedAnnotation(updater) {
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === selectedAnnotationId ? updater(annotation) : annotation,
  );
}

function deleteSelectedAnnotation() {
  const deletedId = selectedAnnotationId;
  canvasAnnotations = canvasAnnotations.filter((annotation) => annotation.id !== deletedId);
  selectedAnnotationId = "";
  const nextDrafts = { ...zoneCommentDrafts };
  delete nextDrafts[deletedId];
  zoneCommentDrafts = nextDrafts;
  return persistCanvasAnnotations();
}

function renderZoneEditor() {
  const annotation = selectedAnnotation();
  if (!annotation) return el("div");
  const editor = el("aside", {
    className: "zone-editor",
    attrs: {
      style: `left:${annotation.x + 12}px; top:${annotation.y + 12}px; width:${zoneEditorWidth(annotation)}px; --zone:${annotation.color};`,
      "data-annotation-id": annotation.id,
    },
  });
  editor.addEventListener("pointerdown", (event) => event.stopPropagation());
  editor.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  editor.append(el("p", { className: "eyebrow", text: "zone" }));

  const label = el("input", {
    className: "zone-label-input",
    attrs: { type: "text", placeholder: "Label", "aria-label": "Zone label" },
  });
  label.value = annotation.label || "";
  label.addEventListener("input", () => updateSelectedAnnotation((item) => ({ ...item, label: label.value })));
  label.addEventListener("blur", () => {
    persistCanvasAnnotations().then(() => render()).catch((err) => {
      stateNotice = `Zone save failed: ${err.message}`;
      render();
    });
  });

  const comments = el("ol", { className: "zone-comments" });
  if (!annotation.comments.length) {
    comments.append(el("li", { className: "zone-comment-empty", text: "No comments" }));
  } else {
    annotation.comments.forEach((comment) => {
      const item = el("li", { className: `zone-comment role-${messageRole(comment)}` });
      const meta = el("div", { className: "zone-comment-meta" });
      meta.append(el("span", { className: "zone-comment-role", text: messageRole(comment) === "assistant" ? "AI" : "You" }));
      const remove = el("button", { className: "note-delete-button", text: "Delete", attrs: { type: "button" } });
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        deleteZoneConversationMessage(annotation.id, comment.id)
          .then(() => render())
          .catch((err) => {
            stateNotice = `Zone note delete failed: ${err.message}`;
            render();
          });
      });
      meta.append(remove);
      item.append(
        meta,
        el("p", { text: messageText(comment) }),
      );
      comments.append(item);
    });
  }

  const comment = el("textarea", {
    className: "zone-comment-input",
    attrs: { rows: "3", placeholder: "Add comment", "aria-label": "Zone comment" },
  });
  comment.value = zoneCommentDrafts[annotation.id] || "";
  comment.addEventListener("pointerdown", (event) => event.stopPropagation());
  comment.addEventListener("click", (event) => event.stopPropagation());
  comment.addEventListener("input", () => {
    zoneCommentDrafts = { ...zoneCommentDrafts, [annotation.id]: comment.value };
  });
  const actions = el("div", { className: "zone-editor-actions" });
  const add = el("button", { className: "zone-comment-save", text: "Add", attrs: { type: "button" } });
  function submitZoneComment(event) {
    event.preventDefault();
    event.stopPropagation();
    zoneCommentDrafts = { ...zoneCommentDrafts, [annotation.id]: comment.value };
    const text = (zoneCommentDrafts[annotation.id] || "").trim();
    if (!text) return;
    updateSelectedAnnotation((item) => ({
      ...item,
      comments: [
        ...item.comments,
        {
          id: `comment-${Date.now()}`,
          role: "operator",
          message: text,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
    const nextDrafts = { ...zoneCommentDrafts };
    delete nextDrafts[annotation.id];
    zoneCommentDrafts = nextDrafts;
    persistCanvasAnnotations().then(() => render()).catch((err) => {
      stateNotice = `Zone save failed: ${err.message}`;
      render();
    });
  }
  comment.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.key === "Enter") submitZoneComment(event);
  });
  add.addEventListener("click", submitZoneComment);
  const remove = el("button", { className: "zone-delete-button", text: "Delete", attrs: { type: "button" } });
  remove.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    deleteSelectedAnnotation()
      .then(() => render())
      .catch((err) => {
        stateNotice = `Zone delete failed: ${err.message}`;
        render();
      });
  });
  actions.append(add, remove);
  editor.append(label, comments, comment, actions);
  return editor;
}

function startZoneSelection(event, canvas) {
  event.preventDefault();
  event.stopPropagation();
  canvas.classList.add("is-selecting");
  canvas.setPointerCapture(event.pointerId);
  const canvasRect = canvas.getBoundingClientRect();
  const startScreen = {
    x: event.clientX - canvasRect.left,
    y: event.clientY - canvasRect.top,
  };
  const startDiagram = screenPointToDiagram(event, canvas);
  const box = el("div", { className: "selection-zone" });
  canvas.append(box);

  function drawBox(pointer) {
    const left = Math.min(startScreen.x, pointer.x);
    const top = Math.min(startScreen.y, pointer.y);
    const width = Math.abs(pointer.x - startScreen.x);
    const height = Math.abs(pointer.y - startScreen.y);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
  }

  function move(moveEvent) {
    drawBox({
      x: moveEvent.clientX - canvasRect.left,
      y: moveEvent.clientY - canvasRect.top,
    });
  }

  function stop(stopEvent) {
    const endDiagram = screenPointToDiagram(stopEvent, canvas);
    updateSelectionFromRect(selectionRectFromPoints(startDiagram, endDiagram));
    box.remove();
    canvas.classList.remove("is-selecting");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    render();
  }

  drawBox(startScreen);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

function startNodeDrag(event, canvas, stage, node, entity) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const dragIds = entityIsSelected(entity) && selectedEntityIds.size ? [...selectedEntityIds] : [entity.id];
  const dragEntities = dragIds.map(entityById).filter(Boolean);
  const dragOrigins = Object.fromEntries(dragEntities.map((item) => [item.id, entityPosition(item)]));
  dragIds.forEach((id) => stage.querySelector(`[data-entity-id="${id}"]`)?.classList.add("is-dragging"));
  node.setPointerCapture(event.pointerId);
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    moved: false,
  };

  function move(moveEvent) {
    const deltaX = (moveEvent.clientX - start.pointerX) / canvasTransform.scale;
    const deltaY = (moveEvent.clientY - start.pointerY) / canvasTransform.scale;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) start.moved = true;
    dragEntities.forEach((dragEntity) => {
      const origin = dragOrigins[dragEntity.id];
      const next = {
        x: Math.round(origin.x + deltaX),
        y: Math.round(origin.y + deltaY),
      };
      entityPositions[dragEntity.id] = next;
      expandDiagramBoundsForPosition(next, dragEntity);
      const dragNode = stage.querySelector(`[data-entity-id="${dragEntity.id}"]`);
      if (dragNode) positionNode(dragNode, dragEntity, next);
    });
    stage.style.width = `${diagramBounds.width}px`;
    stage.style.height = `${diagramBounds.height}px`;
    refreshRelationshipLayers(stage);
  }

  function stop() {
    dragIds.forEach((id) => stage.querySelector(`[data-entity-id="${id}"]`)?.classList.remove("is-dragging"));
    if (node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", stop);
    node.removeEventListener("pointercancel", stop);
    selectedEntityId = entity.id;
    selectedDomainId = entity.domainId;
    if (event.ctrlKey && !start.moved) {
      selectedEntityIds = new Set(selectedEntityIds);
      if (selectedEntityIds.has(entity.id)) {
        selectedEntityIds.delete(entity.id);
      } else {
        selectedEntityIds.add(entity.id);
      }
      selectedEntityId = selectedEntityIds.has(entity.id)
        ? entity.id
        : selectedEntityIds.values().next().value || "";
      selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
      stateNotice = selectedEntityIds.size
        ? `${selectedEntityIds.size} selected`
        : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
    } else if (!entityIsSelected(entity)) {
      selectedEntityIds = new Set([entity.id]);
    }
    if (start.moved) {
      const movedPositions = Object.fromEntries(dragEntities.map((dragEntity) => [dragEntity.id, entityPosition(dragEntity)]));
      persistEntityPositions(movedPositions)
        .then(() => render())
        .catch((err) => {
          stateNotice = `Position save failed: ${err.message}`;
          render();
        });
    }
    render();
  }

  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", stop);
  node.addEventListener("pointercancel", stop);
}

function expandDiagramBoundsForVisibleEntities() {
  visibleEntities().forEach((entity) => expandDiagramBoundsForPosition(entityPosition(entity), entity));
  canvasAnnotations.forEach(expandDiagramBoundsForAnnotation);
}

function expandDiagramBoundsForPosition(position, entity) {
  diagramBounds = {
    width: Math.max(diagramBounds.width, position.x + entity.w + diagramSize.width / 10),
    height: Math.max(diagramBounds.height, position.y + entityHeight(entity) + diagramSize.height / 10),
  };
}

function expandDiagramBoundsForAnnotation(annotation) {
  diagramBounds = {
    width: Math.max(diagramBounds.width, annotation.x + annotation.width + diagramSize.width / 10),
    height: Math.max(diagramBounds.height, annotation.y + annotation.height + diagramSize.height / 10),
  };
}

function positionNode(node, entity, position) {
  node.style.left = `${position.x}px`;
  node.style.top = `${position.y}px`;
  node.style.width = `${entity.w}px`;
  node.style.minHeight = `${entityHeight(entity)}px`;
}

function resizeRelationshipSvg(svg) {
  svg.setAttribute("viewBox", `0 0 ${diagramBounds.width} ${diagramBounds.height}`);
  svg.setAttribute("width", String(diagramBounds.width));
  svg.setAttribute("height", String(diagramBounds.height));
  svg.style.width = `${diagramBounds.width}px`;
  svg.style.height = `${diagramBounds.height}px`;
}

function createRelationshipSvg(className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

function refreshRelationshipLayers(stage) {
  const edgeSvg = stage.querySelector(".uml-edges");
  const edgeOverlaySvg = stage.querySelector(".uml-edge-overlay");
  if (!edgeSvg || !edgeOverlaySvg) return;
  resizeRelationshipSvg(edgeSvg);
  resizeRelationshipSvg(edgeOverlaySvg);
  renderRelationshipEdges(edgeSvg, edgeOverlaySvg);
}

function appendRelationshipMarkers(svg) {
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  [
    ["uml-arrow-start", "1", "rgba(168, 173, 169, 0.74)"],
    ["uml-arrow-end", "9", "rgba(168, 173, 169, 0.74)"],
    ["uml-arrow-start-selected", "1", "#ff7668"],
    ["uml-arrow-end-selected", "9", "#ff7668"],
  ].forEach(([id, refX, fill]) => {
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.setAttribute("id", id);
    marker.setAttribute("markerWidth", "10");
    marker.setAttribute("markerHeight", "10");
    marker.setAttribute("refX", refX);
    marker.setAttribute("refY", "0");
    marker.setAttribute("orient", "auto");
    marker.setAttribute("markerUnits", "strokeWidth");
    marker.setAttribute("viewBox", "0 -5 10 10");

    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrow.setAttribute("d", "M 0 -4 L 10 0 L 0 4 z");
    arrow.setAttribute("fill", fill);
    marker.append(arrow);
    defs.append(marker);
  });
  svg.append(defs);
}

function renderRelationshipEdges(edgeSvg, edgeOverlaySvg) {
  edgeSvg.textContent = "";
  edgeOverlaySvg.textContent = "";
  appendRelationshipMarkers(edgeOverlaySvg);
  visibleRelationships().forEach((relationship) => {
    const isSelected = relationIsSelected(relationship);
    const geometry = relationshipGeometry(relationship);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", `uml-edge ${isSelected ? "is-selected" : ""}`);
    path.dataset.from = relationship.from;
    path.dataset.to = relationship.to;
    path.setAttribute("d", geometry.path);
    edgeSvg.append(path);

    const arrowTrack = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrowTrack.setAttribute("class", "uml-edge-arrow-track");
    arrowTrack.dataset.from = relationship.from;
    arrowTrack.dataset.to = relationship.to;
    arrowTrack.setAttribute("d", geometry.path);
    arrowTrack.setAttribute("marker-start", `url(#${isSelected ? "uml-arrow-start-selected" : "uml-arrow-start"})`);
    arrowTrack.setAttribute("marker-end", `url(#${isSelected ? "uml-arrow-end-selected" : "uml-arrow-end"})`);
    edgeOverlaySvg.append(arrowTrack);

    renderRelationshipLabel(edgeOverlaySvg, relationship, geometry.startLabel, relationshipTargetLabel(relationship), "target", isSelected);
    renderRelationshipLabel(edgeOverlaySvg, relationship, geometry.endLabel, relationshipSourceLabel(relationship), "source", isSelected);
  });
}

function renderRelationshipLabel(svg, relationship, point, text, labelKind, isSelected) {
  const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
  label.setAttribute("class", `uml-edge-label is-${labelKind} ${isSelected ? "is-selected" : ""}`);
  label.dataset.from = relationship.from;
  label.dataset.to = relationship.to;
  label.setAttribute("x", String(point.x));
  label.setAttribute("y", String(point.y));
  label.textContent = text;
  svg.append(label);
}

function relationshipTargetLabel(relationship) {
  return entityById(relationship.to)?.title || relationship.to;
}

function relationshipSourceLabel(relationship) {
  return entityById(relationship.from)?.title || relationship.from;
}

function relationshipGeometry(relationship) {
  const from = entityById(relationship.from);
  const to = entityById(relationship.to);
  const fromRect = entityRect(from);
  const toRect = entityRect(to);
  const fromCenter = rectCenter(fromRect);
  const toCenter = rectCenter(toRect);
  const fromPoint = borderPointToward(fromRect, toCenter);
  const toPoint = borderPointToward(toRect, fromCenter);
  const control = orthogonalControlPoints(fromPoint, toPoint);
  const startLabel = labelPoint(fromPoint, toPoint, control, 0.1);
  const endLabel = labelPoint(fromPoint, toPoint, control, 0.9);
  return {
    path: `M ${fromPoint.x} ${fromPoint.y} C ${control.c1.x} ${control.c1.y}, ${control.c2.x} ${control.c2.y}, ${toPoint.x} ${toPoint.y}`,
    startLabel,
    endLabel,
  };
}

function entityRect(entity) {
  const position = entityPosition(entity);
  return {
    left: position.x,
    top: position.y,
    right: position.x + entity.w,
    bottom: position.y + entityHeight(entity),
    width: entity.w,
    height: entityHeight(entity),
  };
}

function entityHeight(entity) {
  if (activeEntityCardTab(entity) === "notes") {
    return Math.max(236, 166 + Math.min(3, Math.max(1, notesForEntity(entity).length)) * 54);
  }
  if (activeEntityCardTab(entity) === "spec") {
    const whatLength = entity.comment?.what?.length || 0;
    const whyLength = entity.comment?.why?.length || 0;
    return Math.max(224, 168 + Math.ceil((whatLength + whyLength) / 58) * 17);
  }
  return Math.max(172, 116 + cardFieldRows(entity).length * 27);
}

function rectCenter(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function borderPointToward(rect, target) {
  const center = rectCenter(rect);
  const dx = target.x - center.x;
  const dy = target.y - center.y;
  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  if (Math.abs(dx) * halfHeight > Math.abs(dy) * halfWidth) {
    const x = dx >= 0 ? rect.right : rect.left;
    return { x, y: clamp(center.y + (dy / Math.max(Math.abs(dx), 1)) * halfWidth, rect.top + 16, rect.bottom - 16) };
  }
  const y = dy >= 0 ? rect.bottom : rect.top;
  return { x: clamp(center.x + (dx / Math.max(Math.abs(dy), 1)) * halfHeight, rect.left + 16, rect.right - 16), y };
}

function orthogonalControlPoints(fromPoint, toPoint) {
  const dx = toPoint.x - fromPoint.x;
  const dy = toPoint.y - fromPoint.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const midX = fromPoint.x + dx / 2;
    return { c1: { x: midX, y: fromPoint.y }, c2: { x: midX, y: toPoint.y } };
  }
  const midY = fromPoint.y + dy / 2;
  return { c1: { x: fromPoint.x, y: midY }, c2: { x: toPoint.x, y: midY } };
}

function labelPoint(fromPoint, toPoint, control, t) {
  const mt = 1 - t;
  const x =
    mt * mt * mt * fromPoint.x +
    3 * mt * mt * t * control.c1.x +
    3 * mt * t * t * control.c2.x +
    t * t * t * toPoint.x;
  const y =
    mt * mt * mt * fromPoint.y +
    3 * mt * mt * t * control.c1.y +
    3 * mt * t * t * control.c2.y +
    t * t * t * toPoint.y;
  return { x, y: y - 8 };
}

function renderEntityInspector() {
  const entity = entityById(selectedEntityId) || visibleEntities()[0];
  const domain = domainForEntity(entity);
  const inbound = visibleRelationships().filter((relationship) => relationship.to === entity.id);
  const outbound = visibleRelationships().filter((relationship) => relationship.from === entity.id);
  const panel = el("aside", { className: `uml-inspector accent-${domain.accent}` });
  panel.append(
    el("p", { className: "eyebrow", text: "selected model" }),
    el("h2", { text: entity.title }),
    el("p", { className: "detail-strapline", text: `${domain.title}: ${domain.strapline}` }),
  );

  const fieldBlock = el("div", { className: "detail-block" });
  fieldBlock.append(el("h3", { text: "Fields shown" }), renderPillList(entity.fields.map(fieldDefinition), "table-pill"));

  const outboundBlock = renderRelationshipList("Outgoing FKs", outbound, "to");
  const inboundBlock = renderRelationshipList("Incoming FKs", inbound, "from");
  panel.append(fieldBlock, outboundBlock, inboundBlock);
  return panel;
}

function renderRelationshipList(title, relationships, otherSideKey) {
  const block = el("div", { className: "detail-block" });
  block.append(el("h3", { text: title }));
  if (!relationships.length) {
    block.append(el("p", { className: "empty-note", text: "No visible relationships in this model view." }));
    return block;
  }
  const list = el("ol", { className: "relationship-list" });
  relationships.forEach((relationship) => {
    const other = entityById(relationship[otherSideKey]);
    const item = el("li");
    const button = el("button", {
      className: "relationship-jump",
      attrs: { type: "button" },
      text: `${relationship.label} -> ${other.title}`,
    });
    button.addEventListener("click", () => {
      selectedEntityId = other.id;
      selectedDomainId = other.domainId;
      render();
    });
    item.append(button);
    list.append(item);
  });
  block.append(list);
  return block;
}

function renderDomainGrid() {
  const grid = el("section", { className: "domain-grid", attrs: { "aria-label": "Data model domains" } });
  domains.forEach((domain) => {
    const card = el("button", {
      className: `domain-card accent-${domain.accent} ${domain.id === selectedDomainId ? "is-selected" : ""}`,
      attrs: { type: "button", "data-domain-id": domain.id },
    });
    card.append(
      el("span", { className: "domain-role", text: domain.role }),
      el("strong", { text: domain.title }),
      el("span", { className: "domain-strapline", text: domain.strapline }),
      el("span", { className: "domain-count", text: `${domain.tables.length} tables` }),
    );
    card.addEventListener("click", () => {
      selectedDomainId = domain.id;
      render();
    });
    grid.append(card);
  });
  return grid;
}

function renderRelationshipMap() {
  const selected = byId(selectedDomainId);
  const section = el("section", { className: "map-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "relationship map" }), el("h2", { text: "Canonical hubs and joins" }));

  const map = el("div", { className: "relationship-map" });
  relationshipEdges.forEach(([from, to, label]) => {
    const fromDomain = byId(from);
    const toDomain = byId(to);
    const isHot = from === selectedDomainId || to === selectedDomainId;
    const edge = el("button", {
      className: `edge-row ${isHot ? "is-hot" : ""}`,
      attrs: { type: "button" },
    });
    edge.innerHTML = `
      <span class="edge-node accent-${fromDomain.accent}">${fromDomain.title}</span>
      <span class="edge-line">${label}</span>
      <span class="edge-node accent-${toDomain.accent}">${toDomain.title}</span>
    `;
    edge.addEventListener("click", () => {
      selectedDomainId = to;
      render();
    });
    map.append(edge);
  });

  const detail = renderDomainDetail(selected);
  section.append(header, map, detail);
  return section;
}

function renderDomainDetail(domain) {
  const detail = el("aside", { className: `detail-panel accent-${domain.accent}` });
  detail.append(
    el("p", { className: "eyebrow", text: "selected domain" }),
    el("h2", { text: domain.title }),
    el("p", { className: "detail-strapline", text: domain.strapline }),
  );

  const tableBlock = el("div", { className: "detail-block" });
  tableBlock.append(el("h3", { text: "Tables" }), renderPillList(domain.tables, "table-pill"));

  const rules = el("ol", { className: "rule-list" });
  domain.rules.forEach((rule) => rules.append(el("li", { text: rule })));
  const rulesBlock = el("div", { className: "detail-block" });
  rulesBlock.append(el("h3", { text: "Rules" }), rules);

  const io = el("div", { className: "io-grid" });
  const inputs = el("div", { className: "io-box" });
  inputs.append(el("h3", { text: "Inputs" }), renderPillList(domain.inputs, "io-pill"));
  const outputs = el("div", { className: "io-box" });
  outputs.append(el("h3", { text: "Outputs" }), renderPillList(domain.outputs, "io-pill"));
  io.append(inputs, outputs);

  detail.append(tableBlock, rulesBlock, io);
  return detail;
}

function renderFlows() {
  const section = el("section", { className: "flow-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "operational flows" }), el("h2", { text: "How records move" }));

  const switcher = el("div", { className: "flow-switcher" });
  flows.forEach((flow) => {
    const button = el("button", {
      className: `flow-button ${flow.id === activeFlowId ? "is-active" : ""}`,
      text: flow.label,
      attrs: { type: "button" },
    });
    button.addEventListener("click", () => {
      activeFlowId = flow.id;
      render();
    });
    switcher.append(button);
  });

  const flow = flows.find((item) => item.id === activeFlowId) || flows[0];
  const rail = el("div", { className: "flow-rail" });
  flow.steps.forEach((step, index) => {
    rail.append(el("span", { className: "flow-step-index", text: String(index + 1).padStart(2, "0") }));
    rail.append(el("span", { className: "flow-step", text: step }));
  });

  const outcome = el("p", { className: "flow-outcome", text: flow.outcome });
  section.append(header, switcher, rail, outcome);
  return section;
}

function renderLifecycles() {
  const section = el("section", { className: "lifecycle-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "state ownership" }), el("h2", { text: "Lifecycle invariants" }));
  section.append(header);

  lifecycleFacts.forEach((fact) => {
    const row = el("article", { className: "lifecycle-row" });
    row.append(el("h3", { text: fact.label }));
    const states = el("div", { className: "state-strip" });
    fact.states.forEach((state) => states.append(el("span", { className: "state-chip", text: state })));
    row.append(states, el("p", { text: fact.invariant }));
    section.append(row);
  });
  return section;
}

function renderEvidence() {
  const section = el("section", { className: "evidence-panel" });
  const header = el("div", { className: "section-heading" });
  header.append(el("p", { className: "eyebrow", text: "source evidence" }), el("h2", { text: "Facts used by this view" }));
  const facts = el("ol", { className: "evidence-list" });
  sourceEvidence.forEach((item) => {
    const row = el("li");
    row.innerHTML = `<strong>${item.file}</strong><span>${item.fact}</span>`;
    facts.append(row);
  });

  const gaps = el("div", { className: "gap-box" });
  gaps.append(el("h3", { text: "Open P2 operational gaps" }), renderPillList(openOperationalGaps, "gap-pill"));
  section.append(header, facts, gaps);
  return section;
}

function renderModelTab() {
  return renderModelViewer();
}

function render() {
  root.replaceChildren();
  root.append(renderModelTab());
}

document.addEventListener("keydown", handleGlobalKeydown);
loadModelState({ resetView: true });
