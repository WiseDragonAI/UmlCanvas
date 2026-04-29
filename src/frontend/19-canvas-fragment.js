/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 19 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `startZoneSelection`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startZoneSelection(event, canvas) {
  event.preventDefault();
  event.stopPropagation();
  canvas.classList.add("is-selecting");
  canvas.setPointerCapture(event.pointerId);
  const canvasRect = canvas.getBoundingClientRect();
  const startScreen = {
    x: event.clientX - canvasRect.left,
    y: event.clientY - canvasRect.top,
  };
  const startDiagram = screenPointToDiagram(event, canvas);
  const box = el("div", { className: "selection-zone" });
  canvas.append(box);

  /*
   * WHAT: Implements `drawBox`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `drawBox`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function drawBox(pointer) {
    const left = Math.min(startScreen.x, pointer.x);
    const top = Math.min(startScreen.y, pointer.y);
    const width = Math.abs(pointer.x - startScreen.x);
    const height = Math.abs(pointer.y - startScreen.y);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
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
    drawBox({
      x: moveEvent.clientX - canvasRect.left,
      y: moveEvent.clientY - canvasRect.top,
    });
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
    const endDiagram = screenPointToDiagram(stopEvent, canvas);
    updateSelectionFromRect(selectionRectFromPoints(startDiagram, endDiagram));
    box.remove();
    canvas.classList.remove("is-selecting");
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", stop);
    canvas.removeEventListener("pointercancel", stop);
    render();
  }

  drawBox(startScreen);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

/*
 * WHAT: Implements `startNodeDrag`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startNodeDrag(event, canvas, stage, node, entity) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const dragIds = entityIsSelected(entity) && selectedEntityIds.size ? [...selectedEntityIds] : [entity.id];
  const dragEntities = dragIds.map(entityById).filter(Boolean);
  const dragOrigins = Object.fromEntries(dragEntities.map((item) => [item.id, entityPosition(item)]));
  dragIds.forEach((id) => stage.querySelector(`[data-entity-id="${id}"]`)?.classList.add("is-dragging"));
  node.setPointerCapture(event.pointerId);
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
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    dragEntities.forEach((dragEntity) => {
      const origin = dragOrigins[dragEntity.id];
      const next = {
        x: Math.round(origin.x + deltaX),
        y: Math.round(origin.y + deltaY),
      };
      entityPositions[dragEntity.id] = next;
      expandDiagramBoundsForPosition(next, dragEntity);
      const dragNode = stage.querySelector(`[data-entity-id="${dragEntity.id}"]`);
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (dragNode) positionNode(dragNode, dragEntity, next);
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
    dragIds.forEach((id) => stage.querySelector(`[data-entity-id="${id}"]`)?.classList.remove("is-dragging"));
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", stop);
    node.removeEventListener("pointercancel", stop);
    selectedEntityId = entity.id;
    selectedDomainId = entity.domainId;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (event.ctrlKey && !start.moved) {
      selectedEntityIds = new Set(selectedEntityIds);
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (selectedEntityIds.has(entity.id)) {
        selectedEntityIds.delete(entity.id);
      } else {
        selectedEntityIds.add(entity.id);
      }
      selectedEntityId = selectedEntityIds.has(entity.id)
        ? entity.id
        : selectedEntityIds.values().next().value || "";
      selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
      stateNotice = selectedEntityIds.size
        ? `${selectedEntityIds.size} selected`
        : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
    } else if (!entityIsSelected(entity)) {
      selectedEntityIds = new Set([entity.id]);
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (start.moved) {
      const movedPositions = Object.fromEntries(dragEntities.map((dragEntity) => [dragEntity.id, entityPosition(dragEntity)]));
      persistEntityPositions(movedPositions)
        .then(() => render())
        /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
        .catch((err) => {
          stateNotice = `Position save failed: ${err.message}`;
          render();
        });
    }
    render();
  }

  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", stop);
  node.addEventListener("pointercancel", stop);
}
