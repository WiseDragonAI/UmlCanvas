/*
 * WHY: The local canvas should reload when source files change during design work.
 * WHAT: Maintains Server-Sent Event clients and watches source files.
 */

const fs = require("fs");
const { rootDir } = require("./config");

const clients = new Set();
let reloadTimer;

/*
 * WHAT: Implements `broadcastReload`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function broadcastReload() {
  /*
   * WHAT: Notify every connected browser that source files changed.
   * WHY: The static app has no bundler-driven HMR layer.
   */
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  clients.forEach((res) => {
    res.write("event: reload\n");
    res.write("data: now\n\n");
  });
}

/*
 * WHAT: Implements `scheduleReload`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function scheduleReload() {
  /*
   * WHAT: Debounce filesystem reload events.
   * WHY: Saves can emit multiple watch events for one operator action.
   */
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => broadcastReload(), 80);
}

/*
 * WHAT: Implements `shouldIgnoreWatchFile`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function shouldIgnoreWatchFile(filename) {
  /*
   * WHAT: Exclude generated state, Git metadata, and the running server file.
   * WHY: Runtime writes and internal server changes should not reload the page repeatedly.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!filename) return true;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (filename.includes("server.js")) return true;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (filename.startsWith("generated")) return true;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (filename.startsWith(".git")) return true;
  return false;
}

/*
 * WHAT: Implements `watchForReloads`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function watchForReloads() {
  /*
   * WHAT: Start a recursive filesystem watcher when the platform supports it.
   * WHY: The browser should reflect local edits without a manual refresh.
   */
  try {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    fs.watch(rootDir, { recursive: true }, (event, filename) => {
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (shouldIgnoreWatchFile(filename)) return;
      scheduleReload();
    });
  } catch (err) {
    /*
     * WHAT: Keep serving when recursive watch is unavailable.
     * WHY: Some filesystems do not support recursive watch semantics.
     */
    console.warn("Hot reload watcher unavailable:", err.message);
  }
}

/*
 * WHAT: Implements `handleHmrRequest`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function handleHmrRequest(req, res) {
  /*
   * WHAT: Register one browser as an SSE reload client.
   * WHY: The page subscribes to `/__hmr` during development sessions.
   */
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    Connection: "keep-alive",
    "Cache-Control": "no-cache",
  });
  res.write("event: connected\ndata: ok\n\n");
  clients.add(res);
  req.on("close", () => clients.delete(res));
}

module.exports = { handleHmrRequest, watchForReloads };
