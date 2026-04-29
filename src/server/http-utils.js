/*
 * WHY: API modules need shared request and JSON response primitives.
 * WHAT: Reads request bodies and writes JSON without framework dependencies.
 */

const { maxVoiceBytes } = require("./config");

/*
 * WHAT: Implements `writeJson`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function writeJson(res, statusCode, value) {
  /*
   * WHAT: Serialize a value as pretty JSON.
   * WHY: Browser and agent callers need stable, inspectable API responses.
   */
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value, null, 2));
}

/*
 * WHAT: Implements `readRequestJson`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function readRequestJson(req) {
  /*
   * WHAT: Collect and parse a JSON request body.
   * WHY: Position and note endpoints send compact JSON payloads over plain Node streams.
   */
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  return readRequestBody(req).then((body) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!body.length) {
      /*
       * WHAT: Accept empty request bodies as empty objects.
       * WHY: Some refresh-style callers do not need a payload.
       */
      return {};
    }
    return JSON.parse(body.toString("utf8"));
  });
}

/*
 * WHAT: Implements `readRequestBody`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function readRequestBody(req, maxBytes = maxVoiceBytes) {
  /*
   * WHAT: Buffer a request stream with an explicit size guard.
   * WHY: Voice uploads need binary support, and the server must reject oversized input early.
   */
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    req.on("data", (chunk) => {
      size += chunk.length;
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (size > maxBytes) {
        /*
         * WHAT: Reject and destroy streams that exceed the configured maximum.
         * WHY: The local server should not keep buffering a payload it will never accept.
         */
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

module.exports = { readRequestBody, readRequestJson, writeJson };
