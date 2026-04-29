/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 17 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `resizedAnnotationRect`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function resizedAnnotationRect(origin, deltaX, deltaY, handle) {
  const minSize = 32;
  const right = origin.x + origin.width;
  const bottom = origin.y + origin.height;
  let x = origin.x;
  let y = origin.y;
  let width = origin.width;
  let height = origin.height;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (handle.includes("w")) {
    x = Math.min(origin.x + deltaX, right - minSize);
    width = right - x;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (handle.includes("e")) {
    width = Math.max(minSize, origin.width + deltaX);
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (handle.includes("n")) {
    y = Math.min(origin.y + deltaY, bottom - minSize);
    height = bottom - y;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (handle.includes("s")) {
    height = Math.max(minSize, origin.height + deltaY);
  }
  return {
    ...origin,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/*
 * WHAT: Implements `positionZoneNode`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function positionZoneNode(zoneNode, annotation) {
  zoneNode.style.left = `${annotation.x}px`;
  zoneNode.style.top = `${annotation.y}px`;
  zoneNode.style.width = `${annotation.width}px`;
  zoneNode.style.height = `${annotation.height}px`;
}

/*
 * WHAT: Implements `zoneEditorWidth`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function zoneEditorWidth(annotation) {
  return clamp(annotation.width - 24, 280, 380);
}

/*
 * WHAT: Implements `positionZoneEditor`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function positionZoneEditor(editorNode, annotation) {
  editorNode.style.left = `${annotation.x + 12}px`;
  editorNode.style.top = `${annotation.y + 12}px`;
  editorNode.style.width = `${zoneEditorWidth(annotation)}px`;
  editorNode.style.setProperty("--zone", annotation.color);
}

/*
 * WHAT: Implements `positionZoneLabel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function positionZoneLabel(labelNode, annotation) {
  labelNode.style.left = `${annotation.x + 14}px`;
  labelNode.style.top = `${annotation.y + 12}px`;
  labelNode.style.width = `${Math.max(0, annotation.width - 28)}px`;
  labelNode.style.setProperty("--zone", annotation.color);
}

/*
 * WHAT: Implements `positionZoneCompanions`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function positionZoneCompanions(stage, annotation) {
  const editorNode = stage.querySelector(`.zone-editor[data-annotation-id="${annotation.id}"]`);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (editorNode) positionZoneEditor(editorNode, annotation);
  const labelNode = stage.querySelector(`.canvas-zone-label[data-annotation-id="${annotation.id}"]`);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (labelNode) positionZoneLabel(labelNode, annotation);
}

/*
 * WHAT: Implements `startAnnotationResize`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startAnnotationResize(event, canvas, stage, zoneNode, handle) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  selectedAnnotationId = zoneNode.dataset.annotationId || selectedAnnotationId;
  const annotation = selectedAnnotation();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotation) return;
  const handleNode = event.currentTarget;
  handleNode.setPointerCapture(event.pointerId);
  const origin = { ...annotation };
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    moved: false,
  };

  /*
   * WHAT: Implements `move`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `move`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function move(moveEvent) {
    const deltaX = (moveEvent.clientX - start.pointerX) / canvasTransform.scale;
    const deltaY = (moveEvent.clientY - start.pointerY) / canvasTransform.scale;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) start.moved = true;
    const nextAnnotation = resizedAnnotationRect(origin, deltaX, deltaY, handle);
    updateSelectedAnnotation(() => nextAnnotation);
    expandDiagramBoundsForAnnotation(nextAnnotation);
    positionZoneNode(zoneNode, nextAnnotation);
    positionZoneCompanions(stage, nextAnnotation);
    stage.style.width = `${diagramBounds.width}px`;
    stage.style.height = `${diagramBounds.height}px`;
  }

  /*
   * WHAT: Implements `stop`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `stop`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function stop() {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (handleNode.hasPointerCapture(event.pointerId)) handleNode.releasePointerCapture(event.pointerId);
    handleNode.removeEventListener("pointermove", move);
    handleNode.removeEventListener("pointerup", stop);
    handleNode.removeEventListener("pointercancel", stop);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!start.moved) {
      render();
      return;
    }
    const next = selectedAnnotation();
    selectedEntityIds = new Set(next ? entityIdsIntersectingAnnotation(next) : []);
    selectedEntityId = selectedEntityIds.values().next().value || "";
    selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
    persistCanvasAnnotations()
      .then(() => render())
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .catch((err) => {
        stateNotice = `Zone resize failed: ${err.message}`;
        render();
      });
  }

  handleNode.addEventListener("pointermove", move);
  handleNode.addEventListener("pointerup", stop);
  handleNode.addEventListener("pointercancel", stop);
}
