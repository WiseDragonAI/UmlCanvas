/*
 * WHY: Browser code is kept in small convention-friendly fragments without a build tool.
 * WHAT: Concatenates sorted frontend fragments into one ES module response.
 */

const fs = require("fs");
const path = require("path");
const { frontendPartsDir } = require("./config");

/*
 * WHAT: Implements `frontendBundleSource`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function frontendBundleSource() {
  /*
   * WHAT: Read and concatenate frontend source fragments in filename order.
   * WHY: The original browser code relies on shared module scope and must execute as one module.
   */
  return frontendPartFiles()
    .map((filePath) => fs.readFileSync(filePath, "utf8"))
    .join("\n");
}

/*
 * WHAT: Implements `frontendPartFiles`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function frontendPartFiles() {
  /*
   * WHAT: Resolve all JavaScript fragments used by the bundle endpoint.
   * WHY: Sorting by numeric filename preserves declaration order.
   */
  return fs
    .readdirSync(frontendPartsDir)
    .filter((filename) => /^\d{2}-.*\.js$/.test(filename))
    .sort()
    .map((filename) => path.join(frontendPartsDir, filename));
}

/*
 * WHAT: Implements `serveFrontendBundle`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function serveFrontendBundle(res) {
  /*
   * WHAT: Send the generated browser bundle as JavaScript.
   * WHY: The root `src/uml-canvas.js` can stay tiny while the app receives one module.
   */
  res.writeHead(200, { "Content-Type": "text/javascript" });
  res.end(frontendBundleSource());
}

module.exports = { serveFrontendBundle };
