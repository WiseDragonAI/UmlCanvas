/*
 * WHY: UML Designer needs a local runtime that turns SQL-flavored markdown into an inspectable browser diagram.
 * WHAT: Serves static files, hot reload, markdown parsing, and disk-backed diagram positions/notes.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const port = Number(process.env.PORT || 5173);
const rootDir = __dirname;
const defaultModelPath = path.join(rootDir, "data", "CONTENT_MCP_DATA_MODEL.md");
const canonicalModelPath = path.resolve(process.env.UML_SOURCE_PATH || process.env.MODEL_SOURCE_PATH || defaultModelPath);
const generatedDir = path.join(rootDir, "generated");
const generatedStatePath = path.join(generatedDir, "content-mcp-model-state.json");
const positionStorePath = path.join(generatedDir, "content-mcp-model-positions.json");
const noteLedgerPath = path.join(generatedDir, "content-mcp-model-notes-ledger.jsonl");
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

const clients = new Set();

function broadcastReload() {
  clients.forEach((res) => {
    res.write("event: reload\n");
    res.write("data: now\n\n");
  });
}

let reloadTimer;
function scheduleReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => broadcastReload(), 80);
}

try {
  fs.watch(rootDir, { recursive: true }, (event, filename) => {
    if (!filename) return;
    if (filename.includes("server.js")) return;
    if (filename.startsWith("generated")) return;
    scheduleReload();
  });
} catch (err) {
  console.warn("Hot reload watcher unavailable:", err.message);
}

function writeJson(res, statusCode, value) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value, null, 2));
}

function readRequestJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function readRequestBody(req, maxBytes = maxVoiceBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error("payload_too_large");
        err.code = "payload_too_large";
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function multipartBoundary(contentType) {
  const match = /boundary=([^;]+)/i.exec(contentType || "");
  if (!match) return "";
  const raw = match[1].trim();
  return raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
}

function contentDispositionPart(disposition, key) {
  const match = new RegExp(`${key}="([^"]*)"`).exec(disposition || "");
  return match ? match[1] : "";
}

function parseMultipart(body, boundary) {
  const files = [];
  const delimiter = Buffer.from(`--${boundary}`, "latin1");
  let cursor = body.indexOf(delimiter);
  if (cursor < 0) return { files };
  cursor += delimiter.length;
  while (cursor < body.length) {
    if (body[cursor] === 45 && body[cursor + 1] === 45) break;
    if (body[cursor] === 13 && body[cursor + 1] === 10) cursor += 2;
    const headerEnd = body.indexOf("\r\n\r\n", cursor, "latin1");
    if (headerEnd < 0) break;
    const nextBoundary = body.indexOf(Buffer.from(`\r\n--${boundary}`, "latin1"), headerEnd + 4);
    if (nextBoundary < 0) break;
    const headers = Object.fromEntries(
      body
        .subarray(cursor, headerEnd)
        .toString("latin1")
        .split("\r\n")
        .map((line) => {
          const index = line.indexOf(":");
          return index < 0 ? null : [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
        })
        .filter(Boolean),
    );
    const disposition = headers["content-disposition"] || "";
    const filename = contentDispositionPart(disposition, "filename");
    if (filename) {
      files.push({
        name: contentDispositionPart(disposition, "name"),
        filename,
        mime: headers["content-type"] || "application/octet-stream",
        buffer: Buffer.from(body.subarray(headerEnd + 4, nextBoundary)),
      });
    }
    cursor = nextBoundary + boundary.length + 4;
  }
  return { files };
}

async function readMultipartAudio(req) {
  const boundary = multipartBoundary(req.headers["content-type"]);
  if (!boundary) throw new Error("missing_multipart_boundary");
  const body = await readRequestBody(req);
  const parsed = parseMultipart(body, boundary);
  const audio = parsed.files.find((file) => file.name === "audio") || parsed.files[0];
  if (!audio) throw new Error("missing_audio_file");
  return audio;
}

async function transcribeAudioFile(audio) {
  const mockText = process.env.OPENAI_TRANSCRIBE_MOCK_TEXT;
  if (mockText) return mockText;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("missing_openai_key");
  const form = new FormData();
  form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || defaultTranscribeModel);
  form.append("file", new Blob([new Uint8Array(audio.buffer)], { type: audio.mime }), audio.filename || "audio.webm");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!response.ok) throw new Error(`transcribe_failed:${response.status}`);
  const payload = await response.json();
  return typeof payload.text === "string" ? payload.text : "";
}

function ensureGeneratedDir() {
  fs.mkdirSync(generatedDir, { recursive: true });
}

function readPositionStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(positionStorePath, "utf8"));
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
    if (err.code !== "ENOENT") throw err;
  }
  return { modelName, updatedAt: null, positions: {}, viewport: null, annotations: [] };
}

function writePositionStore(store) {
  ensureGeneratedDir();
  fs.writeFileSync(positionStorePath, `${JSON.stringify(store, null, 2)}\n`);
}

function normalizeViewport(viewport) {
  if (!viewport || typeof viewport !== "object") return null;
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.scale)) return null;
  if (viewport.scale <= 0) return null;
  return {
    x: Math.round(viewport.x),
    y: Math.round(viewport.y),
    scale: Number(viewport.scale.toFixed(4)),
  };
}

function normalizeAnnotations(annotations) {
  if (!Array.isArray(annotations)) return [];
  return annotations
    .map((annotation) => {
      if (!annotation || typeof annotation !== "object") return null;
      const width = Number.isFinite(annotation.width) ? annotation.width : annotation.size;
      const height = Number.isFinite(annotation.height) ? annotation.height : annotation.size;
      if (!Number.isFinite(annotation.x) || !Number.isFinite(annotation.y) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
      if (width < 8 || height < 8) return null;
      const color = typeof annotation.color === "string" ? annotation.color : "";
      if (!/^#[0-9a-f]{6}$/i.test(color)) return null;
      const comments = Array.isArray(annotation.comments)
        ? annotation.comments
            .map((comment) => {
              if (!comment || typeof comment !== "object") return null;
              const message = typeof comment.message === "string" ? comment.message : comment.text;
              if (typeof message !== "string" || !message.trim()) return null;
              return {
                id: typeof comment.id === "string" && comment.id.trim() ? comment.id.trim() : `comment-${Date.now()}`,
                role: comment.role === "assistant" ? "assistant" : "operator",
                message: message.trim(),
                timestamp: typeof comment.timestamp === "string" && comment.timestamp.trim()
                  ? comment.timestamp.trim()
                  : typeof comment.createdAt === "string" && comment.createdAt.trim()
                  ? comment.createdAt.trim()
                  : new Date().toISOString(),
              };
            })
            .filter(Boolean)
        : [];
      return {
        id: typeof annotation.id === "string" && annotation.id.trim() ? annotation.id.trim() : `zone-${Date.now()}`,
        x: Math.round(annotation.x),
        y: Math.round(annotation.y),
        width: Math.round(width),
        height: Math.round(height),
        color: color.toLowerCase(),
        label: typeof annotation.label === "string" ? annotation.label.trim() : "",
        comments,
      };
    })
    .filter(Boolean);
}

function deletedCommentKey(annotationId, commentId) {
  return `${annotationId}:${commentId}`;
}

function mergeAnnotationComments(existingAnnotations, incomingAnnotations, deletedAnnotationComments = []) {
  const deletedKeys = new Set(
    deletedAnnotationComments.map((item) => deletedCommentKey(item.annotationId, item.commentId)),
  );
  const existingById = new Map(existingAnnotations.map((annotation) => [annotation.id, annotation]));
  return incomingAnnotations.map((annotation) => {
    const existing = existingById.get(annotation.id);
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
  });
}

function readNoteLedger() {
  try {
    return fs
      .readFileSync(noteLedgerPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => normalizeNoteLedgerEntry(JSON.parse(line)))
      .filter(Boolean);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  return [];
}

function normalizeNoteLedgerEntry(entry) {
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

function stableNoteId(entry) {
  if (typeof entry.id === "string" && entry.id.trim()) return entry.id.trim();
  const digest = crypto
    .createHash("sha1")
    .update([entry.timestamp, entry.modelName, entry.role, entry.message, entry.source].join("\0"))
    .digest("hex")
    .slice(0, 16);
  return `note-${digest}`;
}

function noteThreadsByModel() {
  const deletedIds = new Set();
  const notes = readNoteLedger().reduce((threads, entry) => {
    if (entry.deletedNoteId) {
      deletedIds.add(entry.deletedNoteId);
      return threads;
    }
    if (!threads[entry.modelName]) threads[entry.modelName] = [];
    threads[entry.modelName].push(entry);
    return threads;
  }, {});
  return Object.fromEntries(
    Object.entries(notes).map(([modelId, entries]) => [modelId, entries.filter((entry) => !deletedIds.has(entry.id))]),
  );
}

function appendNoteLedgerEntry(entry) {
  ensureGeneratedDir();
  fs.appendFileSync(noteLedgerPath, `${JSON.stringify(entry)}\n`);
}

function normalizeDeletedAnnotationComments(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const annotationId = typeof item.annotationId === "string" ? item.annotationId.trim() : "";
      const commentId = typeof item.commentId === "string" ? item.commentId.trim() : "";
      if (!annotationId || !commentId) return null;
      return { annotationId, commentId };
    })
    .filter(Boolean);
}

function splitSqlBody(body) {
  const parts = [];
  let current = "";
  let depth = 0;
  let quote = null;
  for (const char of body) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === "\"") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") depth = Math.max(0, depth - 1);
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function normalizeSqlLine(line) {
  return line.replace(/\s+/g, " ").replace(/,$/, "").trim();
}

function parseTableBlocks(markdown) {
  const blocks = [];
  const pattern = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*?)\);/gi;
  let match;
  while ((match = pattern.exec(markdown))) {
    blocks.push({ tableName: match[1], body: match[2], comment: parseTableComment(markdown, match.index) });
  }
  return blocks;
}

function parseTableComment(markdown, createIndex) {
  const lines = markdown.slice(0, createIndex).split("\n");
  const comment = {};
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (!line) continue;
    const match = line.match(/^--\s*@(what|why):\s*(.+)$/i);
    if (!match) break;
    comment[match[1].toLowerCase()] = match[2].trim();
  }
  return comment;
}

function parseForeignKey(tableName, line) {
  const match = line.match(/FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]+)\)/i);
  if (!match) return [];
  const fromFields = match[1].split(",").map((value) => value.trim());
  const toTable = match[2].trim();
  const toFields = match[3].split(",").map((value) => value.trim());
  return fromFields.map((fromField, index) => {
    const toField = toFields[index] || toFields[0];
    return {
      from: tableName,
      to: toTable,
      fromField,
      toField,
      label: fromField,
      id: `${tableName}.${fromField}->${toTable}.${toField}`,
    };
  });
}

function parseColumn(line) {
  const normalized = normalizeSqlLine(line);
  const keyword = normalized.split(/\s+/)[0].toUpperCase();
  if (["CONSTRAINT", "FOREIGN", "PRIMARY", "UNIQUE", "CHECK"].includes(keyword)) return null;
  const match = normalized.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/);
  if (!match) return null;
  return { name: match[1], definition: normalized };
}

function inferDomainId(tableName) {
  if (["store", "sales_channel", "staff_user", "currency_rate"].includes(tableName)) return "platform";
  if (/^(cart|checkout|customer_order|order_)/.test(tableName)) return "commerce";
  if (/^(discount|gift_card|campaign|customer_segment)/.test(tableName)) return "marketing";
  if (/^customer/.test(tableName)) return "customer";
  if (/^(product|collection)/.test(tableName)) return "catalog";
  if (/^(price|tax)/.test(tableName)) return "pricing";
  if (/^(warehouse|inventory|stock|supplier|purchase)/.test(tableName)) return "inventory";
  if (/^(payment|refund|dispute|payout)/.test(tableName)) return "payments";
  if (/^(carrier|fulfillment|shipment|return)/.test(tableName)) return "fulfillment";
  if (/^(webhook|audit)/.test(tableName)) return "ops";
  return "platform";
}

function defaultPosition(index) {
  const row = Math.floor(index / gridColumns);
  const column = index % gridColumns;
  const layoutWidth = gridColumns * cardWidth + (gridColumns - 1) * gridGap.x;
  const xStart = Math.round(diagramSize.width / 2 - layoutWidth / 2);
  const yStart = Math.round(diagramSize.height / 2 - 1800);
  return {
    x: xStart + column * (cardWidth + gridGap.x),
    y: yStart + row * (260 + gridGap.y),
  };
}

function buildModelFromMarkdown(markdown, positions) {
  const blocks = parseTableBlocks(markdown);
  const relationships = [];
  const entities = blocks.map((block, index) => {
    const parts = splitSqlBody(block.body);
    const fields = [];
    parts.forEach((part) => {
      const line = normalizeSqlLine(part);
      relationships.push(...parseForeignKey(block.tableName, line));
      const column = parseColumn(line);
      if (column) fields.push(column);
    });
    const position = positions[block.tableName] || defaultPosition(index);
    return {
      id: block.tableName,
      title: block.tableName,
      comment: block.comment,
      fields,
      domainId: inferDomainId(block.tableName),
      w: cardWidth,
      x: position.x,
      y: position.y,
    };
  });
  return { entities, relationships };
}

function buildAndWriteModelState() {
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

function assertValidPositionsPayload(payload) {
  const positions = payload && payload.positions ? payload.positions : {};
  if (typeof positions !== "object" || Array.isArray(positions)) {
    throw new Error("positions must be an object keyed by model name");
  }
  const viewport = payload && Object.prototype.hasOwnProperty.call(payload, "viewport") ? normalizeViewport(payload.viewport) : undefined;
  if (payload && Object.prototype.hasOwnProperty.call(payload, "viewport") && !viewport) {
    throw new Error("viewport must include finite x, y, and scale numbers");
  }
  const annotations = payload && Object.prototype.hasOwnProperty.call(payload, "annotations")
    ? normalizeAnnotations(payload.annotations)
    : undefined;
  const deletedAnnotationComments = normalizeDeletedAnnotationComments(payload && payload.deletedAnnotationComments);
  if (payload && Object.prototype.hasOwnProperty.call(payload, "annotations") && !Array.isArray(payload.annotations)) {
    throw new Error("annotations must be an array");
  }
  return {
    positions: Object.fromEntries(
      Object.entries(positions).map(([modelId, position]) => {
        if (!modelId.trim()) throw new Error("position model names must be non-empty strings");
        if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
          throw new Error(`position for ${modelId} must include finite x and y numbers`);
        }
        return [modelId.trim(), { x: Math.round(position.x), y: Math.round(position.y) }];
      }),
    ),
    viewport,
    annotations,
    deletedAnnotationComments,
  };
}

function assertValidNotePayload(payload) {
  const modelId = payload && payload.modelName;
  const message = payload && (payload.message || payload.note);
  const role = payload && payload.role ? payload.role : "operator";
  if (typeof modelId !== "string" || !modelId.trim()) {
    throw new Error("modelName must be a non-empty string");
  }
  if (typeof message !== "string" || !message.trim()) {
    throw new Error("message must be a non-empty string");
  }
  if (!["operator", "assistant"].includes(role)) {
    throw new Error("role must be operator or assistant");
  }
  return { modelId: modelId.trim(), role, message: message.trim() };
}

function assertValidNoteDeletePayload(payload) {
  const modelId = payload && payload.modelName;
  const noteId = payload && payload.noteId;
  if (typeof modelId !== "string" || !modelId.trim()) {
    throw new Error("modelName must be a non-empty string");
  }
  if (typeof noteId !== "string" || !noteId.trim()) {
    throw new Error("noteId must be a non-empty string");
  }
  return { modelId: modelId.trim(), noteId: noteId.trim() };
}

function assertKnownNoteForDelete(note) {
  const exists = (noteThreadsByModel()[note.modelId] || []).some((entry) => entry.id === note.noteId);
  if (!exists) throw new Error("note not found");
}

async function handleApiRequest(req, res, pathname) {
  try {
    if (req.method === "GET" && pathname === "/api/content-mcp-model/state") {
      writeJson(res, 200, buildAndWriteModelState());
      return true;
    }
    if (req.method === "POST" && pathname === "/api/content-mcp-model/refresh") {
      writeJson(res, 200, buildAndWriteModelState());
      return true;
    }
    if (req.method === "PUT" && pathname === "/api/content-mcp-model/positions") {
      const payload = await readRequestJson(req);
      const update = assertValidPositionsPayload(payload);
      const store = readPositionStore();
      store.modelName = modelName;
      store.updatedAt = new Date().toISOString();
      Object.assign(store.positions, update.positions);
      if (update.viewport) store.viewport = update.viewport;
      if (update.annotations) store.annotations = mergeAnnotationComments(store.annotations, update.annotations, update.deletedAnnotationComments);
      writePositionStore(store);
      writeJson(res, 200, buildAndWriteModelState());
      return true;
    }
    if (req.method === "POST" && pathname === "/api/content-mcp-model/notes") {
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
    if (req.method === "DELETE" && pathname === "/api/content-mcp-model/notes") {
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
    if (req.method === "POST" && pathname === "/api/content-mcp-model/transcribe") {
      const audio = await readMultipartAudio(req);
      const text = await transcribeAudioFile(audio);
      writeJson(res, 200, { text });
      return true;
    }
  } catch (err) {
    writeJson(res, 500, {
      error: err.message,
      source: sourceRelativePath,
    });
    return true;
  }
  return false;
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  handleApiRequest(req, res, parsedUrl.pathname).then((handled) => {
    if (handled) return;

  if (req.url === "/__hmr") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      Connection: "keep-alive",
      "Cache-Control": "no-cache",
    });
    res.write("event: connected\ndata: ok\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

    const urlPath = parsedUrl.pathname === "/" ? "/index.html" : parsedUrl.pathname;
    const filePath = path.resolve(rootDir, `.${urlPath}`);
    if (!filePath.startsWith(rootDir)) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden");
      return;
    }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(data);
  });
  });
});

server.listen(port, () => {
  console.log(`UML Designer running at http://localhost:${port}`);
});
