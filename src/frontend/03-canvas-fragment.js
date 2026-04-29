/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 03 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `deleteCardConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function deleteCardConversationMessage(entityId, noteId) {
  const response = await fetch(notesEndpoint, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ modelName: entityId, noteId }),
  });
  const payload = await response.json();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok || payload.error) throw new Error(payload.error || "Note delete failed");
  applyModelState(payload);
  stateNotice = `Deleted note for ${entityId}`;
}

/*
 * WHAT: Implements `saveZoneConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function saveZoneConversationMessage(annotationId, message) {
  const text = message.trim();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!text) return;
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === annotationId
      ? {
          ...annotation,
          comments: [
            ...annotation.comments,
            {
              id: `comment-${Date.now()}`,
              role: "operator",
              message: text,
              timestamp: new Date().toISOString(),
            },
          ],
        }
      : annotation,
  );
  await persistCanvasAnnotations();
  stateNotice = `Saved zone note`;
}

/*
 * WHAT: Implements `deleteZoneConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function deleteZoneConversationMessage(annotationId, commentId) {
  canvasAnnotations = canvasAnnotations.map((annotation) =>
    annotation.id === annotationId
      ? { ...annotation, comments: annotation.comments.filter((comment) => comment.id !== commentId) }
      : annotation,
  );
  await persistCanvasAnnotationsWithDeletedComments([{ annotationId, commentId }]);
  stateNotice = "Deleted zone note";
}

/*
 * WHAT: Implements `renderPillList`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderPillList(values, className = "pill") {
  const list = el("div", { className: "pill-row" });
  values.forEach((value) => list.append(el("span", { className, text: value })));
  return list;
}

/*
 * WHAT: Implements `renderTabs`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderTabs() {
  const nav = el("nav", { className: "tab-shell", attrs: { "aria-label": "UML model tabs" } });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  tabRegistry.forEach((tab) => {
    const button = el("button", {
      className: `tab-button ${tab.status === "ready" ? "is-active" : "is-tbd"}`,
      attrs: {
        type: "button",
        "aria-disabled": tab.status === "tbd" ? "true" : "false",
        title: tab.description,
      },
    });
    button.innerHTML = `<span>${tab.label}</span><small>${tab.status}</small>`;
    nav.append(button);
  });
  return nav;
}

/*
 * WHAT: Implements `renderHero`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderHero() {
  const section = el("section", { className: "hero-panel" });
  const copy = el("div", { className: "hero-copy" });
  copy.append(
    el("p", { className: "eyebrow", text: modelSummary.status }),
    el("h1", { text: modelSummary.title }),
    el("p", { className: "hero-text", text: modelSummary.purpose }),
    el("p", { className: "invariant", text: modelSummary.invariant }),
    renderPillList(modelSummary.scope, "platform-pill"),
  );

  const metrics = el("div", { className: "hero-metrics" });
  [
    ["10", "domains"],
    ["12", "relationship groups"],
    ["4", "core flows"],
    ["6", "state machines"],
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  ].forEach(([value, label]) => {
    const item = el("div", { className: "metric-tile" });
    item.append(el("strong", { text: value }), el("span", { text: label }));
    metrics.append(item);
  });

  section.append(copy, metrics);
  return section;
}
