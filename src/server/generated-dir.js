/*
 * WHY: Generated ledgers must be writable from fresh clones.
 * WHAT: Creates the generated state directory used by position and note stores.
 */

const fs = require("fs");
const { generatedDir } = require("./config");

/*
 * WHAT: Implements `ensureGeneratedDir`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function ensureGeneratedDir() {
  /*
   * WHAT: Create the generated state directory when missing.
   * WHY: Fresh clones need to save ledgers before any generated files exist.
   */
  fs.mkdirSync(generatedDir, { recursive: true });
}

module.exports = { ensureGeneratedDir };
