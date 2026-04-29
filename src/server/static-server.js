/*
 * WHY: Static serving, API routing, HMR, and frontend bundling need one HTTP entrypoint.
 * WHAT: Creates the dependency-free Node HTTP server used by `npm start`.
 */

const fs = require("fs");
const http = require("http");
const path = require("path");
const { mimeTypes, rootDir } = require("./config");
const { handleApiRequest } = require("./api");
const { serveFrontendBundle } = require("./frontend-bundle");
const { handleHmrRequest, watchForReloads } = require("./hmr");

/*
 * WHAT: Implements `createUmlServer`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function createUmlServer() {
  /*
   * WHAT: Create and configure the UML Canvas HTTP server.
   * WHY: Startup should compose small handlers without hiding the routing order.
   */
  watchForReloads();
  return http.createServer((req, res) => handleRequest(req, res));
}

/*
 * WHAT: Implements `handleRequest`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function handleRequest(req, res) {
  /*
   * WHAT: Dispatch one incoming HTTP request.
   * WHY: API, HMR, bundle, and static file paths have different handling rules.
   */
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  handleApiRequest(req, res, parsedUrl.pathname).then((handled) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (handled) return;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (parsedUrl.pathname === "/__hmr") {
      handleHmrRequest(req, res);
      return;
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (parsedUrl.pathname === "/src/frontend/uml-canvas-bundle.js") {
      serveFrontendBundle(res);
      return;
    }
    serveStaticFile(res, parsedUrl.pathname);
  });
}

/*
 * WHAT: Implements `serveStaticFile`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function serveStaticFile(res, pathname) {
  /*
   * WHAT: Resolve and send one static file from the repository root.
   * WHY: The root URL, `src/`, `docs/`, and assets must all be served locally.
   */
  const urlPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(rootDir, `.${urlPath}`);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!filePath.startsWith(rootDir)) {
    /*
     * WHAT: Reject path traversal outside the repository root.
     * WHY: The static server must not expose arbitrary local files.
     */
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (err, data) => sendStaticReadResult(res, filePath, err, data));
}

/*
 * WHAT: Implements `sendStaticReadResult`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function sendStaticReadResult(res, filePath, err, data) {
  /*
   * WHAT: Convert a filesystem read result into an HTTP response.
   * WHY: Static file serving needs consistent content types and 404 handling.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (err) {
    /*
     * WHAT: Return a plain 404 when the file does not exist.
     * WHY: Missing static assets should fail visibly without exposing filesystem details.
     */
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  res.end(data);
}

module.exports = { createUmlServer };
