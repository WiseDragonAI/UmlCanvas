/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 16 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `annotationContainsPoint`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function annotationContainsPoint(annotation, point) {
  return (
    point.x >= annotation.x &&
    point.x <= annotation.x + annotation.width &&
    point.y >= annotation.y &&
    point.y <= annotation.y + annotation.height
  );
}

/*
 * WHAT: Implements `annotationRect`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function annotationRect(annotation) {
  return {
    left: annotation.x,
    top: annotation.y,
    right: annotation.x + annotation.width,
    bottom: annotation.y + annotation.height,
    width: annotation.width,
    height: annotation.height,
  };
}

/*
 * WHAT: Implements `entityIdsIntersectingAnnotation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityIdsIntersectingAnnotation(annotation) {
  const rect = annotationRect(annotation);
  return visibleEntities()
    .filter((entity) => rectsIntersect(rect, entityRect(entity)))
    .map((entity) => entity.id);
}

/*
 * WHAT: Implements `selectAnnotationAtPoint`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function selectAnnotationAtPoint(point) {
  const hits = canvasAnnotations.filter((annotation) => annotationContainsPoint(annotation, point));
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!hits.length) return null;
  const selectedIndex = hits.findIndex((annotation) => annotation.id === selectedAnnotationId);
  const next = hits[(selectedIndex + 1) % hits.length];
  selectedAnnotationId = next.id;
  const intersectingIds = entityIdsIntersectingAnnotation(next);
  selectedEntityIds = new Set(intersectingIds);
  selectedEntityId = intersectingIds[0] || "";
  selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
  stateNotice = `${hits.length} ${hits.length === 1 ? "zone" : "zones"} at point`;
  return next;
}

/*
 * WHAT: Implements `startAnnotationInteraction`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startAnnotationInteraction(event, canvas, stage, zoneNode) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (zoneNode.dataset.annotationId !== selectedAnnotationId) {
    const point = screenPointToDiagram(event, canvas);
    startCanvasDrag(event, canvas, stage, {
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      onClick: () => {
        selectAnnotationAtPoint(point);
        render();
      },
    });
    return;
  }
  const selected = selectedAnnotation();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!selected) return;
  const selectedZoneNode = stage.querySelector(`[data-annotation-id="${selected.id}"]`) || zoneNode;
  zoneNode.setPointerCapture(event.pointerId);
  const dragEntities = [...selectedEntityIds].map(entityById).filter(Boolean);
  const entityOrigins = Object.fromEntries(dragEntities.map((entity) => [entity.id, entityPosition(entity)]));
  const annotationOrigin = { ...selected };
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
    const nextAnnotation = {
      ...annotationOrigin,
      x: Math.round(annotationOrigin.x + deltaX),
      y: Math.round(annotationOrigin.y + deltaY),
    };
    updateSelectedAnnotation(() => nextAnnotation);
    expandDiagramBoundsForAnnotation(nextAnnotation);
    positionZoneNode(selectedZoneNode, nextAnnotation);
    positionZoneCompanions(stage, nextAnnotation);
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    dragEntities.forEach((entity) => {
      const origin = entityOrigins[entity.id];
      const next = {
        x: Math.round(origin.x + deltaX),
        y: Math.round(origin.y + deltaY),
      };
      entityPositions[entity.id] = next;
      expandDiagramBoundsForPosition(next, entity);
      const dragNode = stage.querySelector(`[data-entity-id="${entity.id}"]`);
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (dragNode) positionNode(dragNode, entity, next);
    });
    stage.style.width = `${diagramBounds.width}px`;
    stage.style.height = `${diagramBounds.height}px`;
    refreshRelationshipLayers(stage);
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
    if (zoneNode.hasPointerCapture(event.pointerId)) zoneNode.releasePointerCapture(event.pointerId);
    zoneNode.removeEventListener("pointermove", move);
    zoneNode.removeEventListener("pointerup", stop);
    zoneNode.removeEventListener("pointercancel", stop);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!start.moved) {
      render();
      return;
    }
    const movedPositions = Object.fromEntries(dragEntities.map((entity) => [entity.id, entityPosition(entity)]));
    persistCanvasAnnotationsAndPositions(movedPositions)
      .then(() => render())
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .catch((err) => {
        stateNotice = `Zone move failed: ${err.message}`;
        render();
      });
  }

  zoneNode.addEventListener("pointermove", move);
  zoneNode.addEventListener("pointerup", stop);
  zoneNode.addEventListener("pointercancel", stop);
}
