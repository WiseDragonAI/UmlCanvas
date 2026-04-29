/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 18 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `selectedAnnotation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function selectedAnnotation() {
  return canvasAnnotations.find((annotation) => annotation.id === selectedAnnotationId) || null;
}

/*
 * WHAT: Implements `updateSelectedAnnotation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function updateSelectedAnnotation(updater) {
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === selectedAnnotationId ? updater(annotation) : annotation,
  );
}

/*
 * WHAT: Implements `deleteSelectedAnnotation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function deleteSelectedAnnotation() {
  const deletedId = selectedAnnotationId;
  canvasAnnotations = canvasAnnotations.filter((annotation) => annotation.id !== deletedId);
  selectedAnnotationId = "";
  const nextDrafts = { ...zoneCommentDrafts };
  delete nextDrafts[deletedId];
  zoneCommentDrafts = nextDrafts;
  return persistCanvasAnnotations();
}

/*
 * WHAT: Implements `renderZoneEditor`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderZoneEditor() {
  const annotation = selectedAnnotation();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotation) return el("div");
  const editor = el("aside", {
    className: "zone-editor",
    attrs: {
      style: `left:${annotation.x + 12}px; top:${annotation.y + 12}px; width:${zoneEditorWidth(annotation)}px; --zone:${annotation.color};`,
      "data-annotation-id": annotation.id,
    },
  });
  editor.addEventListener("pointerdown", (event) => event.stopPropagation());
  editor.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  editor.append(el("p", { className: "eyebrow", text: "zone" }));

  const label = el("input", {
    className: "zone-label-input",
    attrs: { type: "text", placeholder: "Label", "aria-label": "Zone label" },
  });
  label.value = annotation.label || "";
  label.addEventListener("input", () => updateSelectedAnnotation((item) => ({ ...item, label: label.value })));
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  label.addEventListener("blur", () => {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    persistCanvasAnnotations().then(() => render()).catch((err) => {
      stateNotice = `Zone save failed: ${err.message}`;
      render();
    });
  });

  const comments = el("ol", { className: "zone-comments" });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!annotation.comments.length) {
    comments.append(el("li", { className: "zone-comment-empty", text: "No comments" }));
  } else {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    annotation.comments.forEach((comment) => {
      const item = el("li", { className: `zone-comment role-${messageRole(comment)}` });
      const meta = el("div", { className: "zone-comment-meta" });
      meta.append(el("span", { className: "zone-comment-role", text: messageRole(comment) === "assistant" ? "AI" : "You" }));
      const remove = el("button", { className: "note-delete-button", text: "Delete", attrs: { type: "button" } });
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        deleteZoneConversationMessage(annotation.id, comment.id)
          .then(() => render())
          /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
          .catch((err) => {
            stateNotice = `Zone note delete failed: ${err.message}`;
            render();
          });
      });
      meta.append(remove);
      item.append(
        meta,
        el("p", { text: messageText(comment) }),
      );
      comments.append(item);
    });
  }

  const comment = el("textarea", {
    className: "zone-comment-input",
    attrs: { rows: "3", placeholder: "Add comment", "aria-label": "Zone comment" },
  });
  comment.value = zoneCommentDrafts[annotation.id] || "";
  comment.addEventListener("pointerdown", (event) => event.stopPropagation());
  comment.addEventListener("click", (event) => event.stopPropagation());
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  comment.addEventListener("input", () => {
    zoneCommentDrafts = { ...zoneCommentDrafts, [annotation.id]: comment.value };
  });
  const actions = el("div", { className: "zone-editor-actions" });
  const add = el("button", { className: "zone-comment-save", text: "Add", attrs: { type: "button" } });
  /*
   * WHAT: Implements `submitZoneComment`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `submitZoneComment`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function submitZoneComment(event) {
    event.preventDefault();
    event.stopPropagation();
    zoneCommentDrafts = { ...zoneCommentDrafts, [annotation.id]: comment.value };
    const text = (zoneCommentDrafts[annotation.id] || "").trim();
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!text) return;
    updateSelectedAnnotation((item) => ({
      ...item,
      comments: [
        ...item.comments,
        {
          id: `comment-${Date.now()}`,
          role: "operator",
          message: text,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
    const nextDrafts = { ...zoneCommentDrafts };
    delete nextDrafts[annotation.id];
    zoneCommentDrafts = nextDrafts;
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    persistCanvasAnnotations().then(() => render()).catch((err) => {
      stateNotice = `Zone save failed: ${err.message}`;
      render();
    });
  }
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  comment.addEventListener("keydown", (event) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (event.ctrlKey && event.key === "Enter") submitZoneComment(event);
  });
  add.addEventListener("click", submitZoneComment);
  const remove = el("button", { className: "zone-delete-button", text: "Delete", attrs: { type: "button" } });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  remove.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    deleteSelectedAnnotation()
      .then(() => render())
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .catch((err) => {
        stateNotice = `Zone delete failed: ${err.message}`;
        render();
      });
  });
  actions.append(add, remove);
  editor.append(label, comments, comment, actions);
  return editor;
}
