/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 15 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `startCanvasDrag`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startCanvasDrag(event, canvas, stage, { clearOnClick = false, onClick = null } = {}) {
  event.preventDefault();
  canvas.classList.add("is-panning");
  canvas.setPointerCapture(event.pointerId);
  const start = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    originX: canvasTransform.x,
    originY: canvasTransform.y,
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
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (Math.abs(moveEvent.clientX - start.pointerX) > 2 || Math.abs(moveEvent.clientY - start.pointerY) > 2) {
      start.moved = true;
    }
    canvasTransform = {
      x: start.originX + moveEvent.clientX - start.pointerX,
      y: start.originY + moveEvent.clientY - start.pointerY,
      scale: canvasTransform.scale,
    };
    applyCanvasTransform(stage, canvas);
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
    canvas.classList.remove("is-panning");
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!start.moved && clearOnClick) {
      clearCanvasFocus();
      return;
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!start.moved && onClick) {
      onClick();
      return;
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!start.moved) return;
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    persistCanvasViewport().catch((err) => {
      stateNotice = `Viewport save failed: ${err.message}`;
    });
  }

  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

/*
 * WHAT: Implements `rectangleFromPoints`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function rectangleFromPoints(start, end) {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(deltaX),
    height: Math.abs(deltaY),
  };
}

/*
 * WHAT: Implements `startZoneDrawing`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startZoneDrawing(event, canvas) {
  event.preventDefault();
  event.stopPropagation();
  canvas.classList.add("is-drawing-zone");
  canvas.setPointerCapture(event.pointerId);
  const startDiagram = screenPointToDiagram(event, canvas);
  const preview = el("div", {
    className: "zone-draw-preview",
    attrs: { style: `--zone:${activeAnnotationColor};` },
  });
  canvas.append(preview);

  /*
   * WHAT: Implements `drawPreview`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `drawPreview`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function drawPreview(rectangle) {
    const left = rectangle.x * canvasTransform.scale + canvasTransform.x;
    const top = rectangle.y * canvasTransform.scale + canvasTransform.y;
    const width = rectangle.width * canvasTransform.scale;
    const height = rectangle.height * canvasTransform.scale;
    preview.style.left = `${left}px`;
    preview.style.top = `${top}px`;
    preview.style.width = `${width}px`;
    preview.style.height = `${height}px`;
  }

  /*
   * WHAT: Implements `move`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `move`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function move(moveEvent) {
    drawPreview(rectangleFromPoints(startDiagram, screenPointToDiagram(moveEvent, canvas)));
  }

  /*
   * WHAT: Implements `stop`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `stop`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function stop(stopEvent) {
    const rectangle = rectangleFromPoints(startDiagram, screenPointToDiagram(stopEvent, canvas));
    preview.remove();
    canvas.classList.remove("is-drawing-zone");
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (rectangle.width < 12 || rectangle.height < 12) {
      render();
      return;
    }
    const id = `zone-${Date.now()}`;
    canvasAnnotations = [
      ...canvasAnnotations,
      {
        id,
        x: Math.round(rectangle.x),
        y: Math.round(rectangle.y),
        width: Math.round(rectangle.width),
        height: Math.round(rectangle.height),
        color: activeAnnotationColor,
        label: "",
        comments: [],
      },
    ];
    selectedAnnotationId = id;
    persistCanvasAnnotations()
      .then(() => render())
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .catch((err) => {
        stateNotice = `Zone save failed: ${err.message}`;
        render();
      });
  }

  drawPreview({ x: startDiagram.x, y: startDiagram.y, width: 0, height: 0 });
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}
