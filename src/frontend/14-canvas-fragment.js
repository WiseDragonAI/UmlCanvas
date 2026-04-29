/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 14 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderKeyBadges`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderKeyBadges(keys) {
  const row = el("span", { className: "key-badges" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  keys.forEach((key) => {
    const badge = el("span", { className: `key-badge key-${key.kind.toLowerCase()}` });
    badge.append(el("span", { text: key.kind }));
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (key.target) badge.append(el("small", { text: key.target }));
    row.append(badge);
  });
  return row;
}

/*
 * WHAT: Implements `applyCanvasTransform`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function applyCanvasTransform(stage, canvas = stage.closest(".uml-canvas")) {
  stage.style.transform = `matrix(${canvasTransform.scale}, 0, 0, ${canvasTransform.scale}, ${canvasTransform.x}, ${canvasTransform.y})`;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!canvas) return;
  canvas.style.setProperty("--canvas-scale", String(canvasTransform.scale));
  canvas.style.setProperty("--zone-label-font-size", `${15 / canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-bg-x", `${canvasTransform.x}px`);
  canvas.style.setProperty("--canvas-bg-y", `${canvasTransform.y}px`);
  canvas.style.setProperty("--canvas-honeycomb-width", `${2 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-height", `${3.46 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-step-x", `${backgroundPattern.honeycomb * canvasTransform.scale}px`);
  canvas.style.setProperty("--canvas-honeycomb-step-y", `${1.73 * backgroundPattern.honeycomb * canvasTransform.scale}px`);
}

/*
 * WHAT: Implements `renderCanvasAnnotations`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCanvasAnnotations(stage) {
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  canvasAnnotations.forEach((annotation) => {
    const zone = el("div", {
      className: `canvas-color-zone ${annotation.id === selectedAnnotationId ? "is-selected" : ""}`,
      attrs: {
        style: `left:${annotation.x}px; top:${annotation.y}px; width:${annotation.width}px; height:${annotation.height}px; --zone:${annotation.color};`,
        "data-annotation-id": annotation.id,
      },
    });
    zone.addEventListener("pointerdown", (event) => startAnnotationInteraction(event, stage.closest(".uml-canvas"), stage, zone));
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (annotation.id === selectedAnnotationId) {
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      zoneResizeHandles.forEach((handle) => {
        const resizeHandle = el("span", {
          className: `zone-resize-handle handle-${handle}`,
          attrs: { "data-resize-handle": handle },
        });
        resizeHandle.addEventListener("pointerdown", (event) =>
          startAnnotationResize(event, stage.closest(".uml-canvas"), stage, zone, handle),
        );
        zone.append(resizeHandle);
      });
    }
    stage.append(zone);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (annotation.label) {
      stage.append(
        el("span", {
          className: "canvas-zone-label",
          text: annotation.label,
          attrs: {
            style: `left:${annotation.x + 14}px; top:${annotation.y + 12}px; width:${Math.max(0, annotation.width - 28)}px; --zone:${annotation.color};`,
            "data-annotation-id": annotation.id,
          },
        }),
      );
    }
  });
}

/*
 * WHAT: Implements `handleCanvasWheel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function handleCanvasWheel(event, canvas, stage) {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const pointerX = event.clientX - rect.left;
  const pointerY = event.clientY - rect.top;
  const diagramX = (pointerX - canvasTransform.x) / canvasTransform.scale;
  const diagramY = (pointerY - canvasTransform.y) / canvasTransform.scale;
  const nextScale = clamp(canvasTransform.scale * Math.exp(-event.deltaY * 0.0015), zoomBounds.min, zoomBounds.max);
  canvasTransform = {
    x: pointerX - diagramX * nextScale,
    y: pointerY - diagramY * nextScale,
    scale: nextScale,
  };
  applyCanvasTransform(stage, canvas);
  scheduleCanvasViewportSave();
}

/*
 * WHAT: Implements `startCanvasPan`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startCanvasPan(event, canvas, stage) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.button !== 0 || event.target.closest(".uml-node")) return;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.target.closest(".canvas-color-zone")) return;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (isDrawingZone) {
    startZoneDrawing(event, canvas);
    return;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.ctrlKey) {
    startZoneSelection(event, canvas);
    return;
  }
  startCanvasDrag(event, canvas, stage, { clearOnClick: true });
}
