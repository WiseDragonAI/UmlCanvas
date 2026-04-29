/*
 * WHY: Voice notes arrive as multipart uploads without adding a parser dependency.
 * WHAT: Extracts one uploaded audio file from a multipart/form-data request.
 */

const { readRequestBody } = require("./http-utils");

/*
 * WHAT: Implements `multipartBoundary`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function multipartBoundary(contentType) {
  /*
   * WHAT: Parse the multipart boundary parameter.
   * WHY: Multipart bodies cannot be split without the exact transport boundary.
   */
  const match = /boundary=([^;]+)/i.exec(contentType || "");
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!match) {
    /*
     * WHAT: Return an empty boundary when the header is incomplete.
     * WHY: The caller can raise a domain-specific missing-boundary error.
     */
    return "";
  }
  const raw = match[1].trim();
  return raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
}

/*
 * WHAT: Implements `contentDispositionPart`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function contentDispositionPart(disposition, key) {
  /*
   * WHAT: Extract a named value from a Content-Disposition header.
   * WHY: File parts identify both their field name and original filename there.
   */
  const match = new RegExp(`${key}="([^"]*)"`).exec(disposition || "");
  return match ? match[1] : "";
}

/*
 * WHAT: Implements `partHeaders`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function partHeaders(rawHeaders) {
  /*
   * WHAT: Convert raw multipart header text into a lower-case header map.
   * WHY: Later parsing should be insensitive to header casing.
   */
  return Object.fromEntries(
    rawHeaders
      .toString("latin1")
      .split("\r\n")
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .map((line) => {
        const index = line.indexOf(":");
        /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
        if (index < 0) {
          /*
           * WHAT: Ignore malformed header lines.
           * WHY: They cannot contribute a usable key/value pair.
           */
          return null;
        }
        return [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
      })
      .filter(Boolean),
  );
}

/*
 * WHAT: Implements `parseMultipart`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function parseMultipart(body, boundary) {
  /*
   * WHAT: Walk multipart sections and return file parts.
   * WHY: Voice transcription only needs the uploaded audio file bytes.
   */
  const files = [];
  const delimiter = Buffer.from(`--${boundary}`, "latin1");
  let cursor = body.indexOf(delimiter);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (cursor < 0) {
    /*
     * WHAT: Return no files when the boundary is absent.
     * WHY: The upload is malformed and the caller should reject it.
     */
    return { files };
  }
  cursor += delimiter.length;
  while (cursor < body.length) {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (body[cursor] === 45 && body[cursor + 1] === 45) break;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (body[cursor] === 13 && body[cursor + 1] === 10) cursor += 2;
    const headerEnd = body.indexOf("\r\n\r\n", cursor, "latin1");
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (headerEnd < 0) break;
    const nextBoundary = body.indexOf(Buffer.from(`\r\n--${boundary}`, "latin1"), headerEnd + 4);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (nextBoundary < 0) break;
    const headers = partHeaders(body.subarray(cursor, headerEnd));
    const disposition = headers["content-disposition"] || "";
    const filename = contentDispositionPart(disposition, "filename");
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (filename) {
      /*
       * WHAT: Capture only parts that represent uploaded files.
       * WHY: Form text fields are not needed for transcription.
       */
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

/*
 * WHAT: Implements `readMultipartAudio`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function readMultipartAudio(req) {
  /*
   * WHAT: Read the multipart request and select the audio file.
   * WHY: The transcription endpoint should accept either an `audio` field or the first file part.
   */
  const boundary = multipartBoundary(req.headers["content-type"]);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!boundary) throw new Error("missing_multipart_boundary");
  const body = await readRequestBody(req);
  const parsed = parseMultipart(body, boundary);
  const audio = parsed.files.find((file) => file.name === "audio") || parsed.files[0];
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!audio) throw new Error("missing_audio_file");
  return audio;
}

module.exports = { parseMultipart, readMultipartAudio };
