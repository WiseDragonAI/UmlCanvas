/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 20 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `expandDiagramBoundsForVisibleEntities`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function expandDiagramBoundsForVisibleEntities() {
  visibleEntities().forEach((entity) => expandDiagramBoundsForPosition(entityPosition(entity), entity));
  canvasAnnotations.forEach(expandDiagramBoundsForAnnotation);
}

/*
 * WHAT: Implements `expandDiagramBoundsForPosition`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function expandDiagramBoundsForPosition(position, entity) {
  diagramBounds = {
    width: Math.max(diagramBounds.width, position.x + entity.w + diagramSize.width / 10),
    height: Math.max(diagramBounds.height, position.y + entityHeight(entity) + diagramSize.height / 10),
  };
}

/*
 * WHAT: Implements `expandDiagramBoundsForAnnotation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function expandDiagramBoundsForAnnotation(annotation) {
  diagramBounds = {
    width: Math.max(diagramBounds.width, annotation.x + annotation.width + diagramSize.width / 10),
    height: Math.max(diagramBounds.height, annotation.y + annotation.height + diagramSize.height / 10),
  };
}

/*
 * WHAT: Implements `positionNode`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function positionNode(node, entity, position) {
  node.style.left = `${position.x}px`;
  node.style.top = `${position.y}px`;
  node.style.width = `${entity.w}px`;
  node.style.minHeight = `${entityHeight(entity)}px`;
}

/*
 * WHAT: Implements `resizeRelationshipSvg`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function resizeRelationshipSvg(svg) {
  svg.setAttribute("viewBox", `0 0 ${diagramBounds.width} ${diagramBounds.height}`);
  svg.setAttribute("width", String(diagramBounds.width));
  svg.setAttribute("height", String(diagramBounds.height));
  svg.style.width = `${diagramBounds.width}px`;
  svg.style.height = `${diagramBounds.height}px`;
}

/*
 * WHAT: Implements `createRelationshipSvg`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function createRelationshipSvg(className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

/*
 * WHAT: Implements `refreshRelationshipLayers`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function refreshRelationshipLayers(stage) {
  const edgeSvg = stage.querySelector(".uml-edges");
  const edgeOverlaySvg = stage.querySelector(".uml-edge-overlay");
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!edgeSvg || !edgeOverlaySvg) return;
  resizeRelationshipSvg(edgeSvg);
  resizeRelationshipSvg(edgeOverlaySvg);
  renderRelationshipEdges(edgeSvg, edgeOverlaySvg);
}

/*
 * WHAT: Implements `appendRelationshipMarkers`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function appendRelationshipMarkers(svg) {
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  [
    ["uml-arrow-start", "1", "rgba(168, 173, 169, 0.74)"],
    ["uml-arrow-end", "9", "rgba(168, 173, 169, 0.74)"],
    ["uml-arrow-start-selected", "1", "#ff7668"],
    ["uml-arrow-end-selected", "9", "#ff7668"],
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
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
