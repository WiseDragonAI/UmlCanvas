/*
 * WHY: The local app needs one stable command while the server internals stay factorized.
 * WHAT: Starts the UML Canvas HTTP server from small responsibility-specific modules.
 */

const { createUmlServer } = require("./server/static-server");
const { port } = require("./server/config");

const server = createUmlServer();

/* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
server.listen(port, () => {
  console.log(`UML Designer running at http://localhost:${port}`);
});
