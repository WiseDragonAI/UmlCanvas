/*
 * WHY: The production page needs a stable module entrypoint while source fragments stay small.
 * WHAT: Loads the generated UML Canvas browser bundle served by the local Node server.
 */

import "./frontend/uml-canvas-bundle.js";
