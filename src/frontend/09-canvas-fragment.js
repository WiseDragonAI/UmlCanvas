/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 09 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderModelViewer`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderModelViewer() {
  const section = el("section", { className: "uml-panel" });
  section.append(renderUmlCanvas());
  return section;
}

/*
 * WHAT: Implements `renderModelToolbar`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderModelToolbar() {
  const toolbar = el("div", { className: "model-toolbar canvas-toolbar" });
  toolbar.addEventListener("pointerdown", (event) => event.stopPropagation());
  toolbar.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  const status = el("span", { className: "model-state", text: stateNotice });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (currentModelState?.source) status.setAttribute("title", currentModelState.source);
  const refresh = el("button", {
    className: "model-refresh-button",
    text: "Refresh",
    attrs: { type: "button" },
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  refresh.addEventListener("click", () => {
    loadModelState({ refresh: true, resetView: true });
  });
  const drawer = el("button", {
    className: `model-refresh-button ${isConversationDrawerOpen ? "is-active" : ""}`,
    text: `Conversations ${conversations().length}`,
    attrs: { type: "button", "aria-pressed": isConversationDrawerOpen ? "true" : "false" },
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  drawer.addEventListener("click", () => {
    isConversationDrawerOpen = !isConversationDrawerOpen;
    render();
  });
  const zoneButton = el("button", {
    className: `model-refresh-button ${isDrawingZone ? "is-active" : ""}`,
    text: "Zone",
    attrs: { type: "button", "aria-pressed": isDrawingZone ? "true" : "false" },
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  zoneButton.addEventListener("click", () => {
    isDrawingZone = !isDrawingZone;
    isShortcutHelpOpen = false;
    stateNotice = isDrawingZone ? "Drag canvas to draw a rectangle" : `${modelEntities.length} models / ${modelRelationships.length} relationships`;
    render();
  });
  const helpButton = el("button", {
    className: `model-refresh-button ${isShortcutHelpOpen ? "is-active" : ""}`,
    text: "Help",
    attrs: { type: "button", "aria-pressed": isShortcutHelpOpen ? "true" : "false" },
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  helpButton.addEventListener("click", () => {
    isShortcutHelpOpen = !isShortcutHelpOpen;
    render();
  });
  const swatches = el("div", { className: "annotation-swatches", attrs: { "aria-label": "Zone colors" } });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  annotationColors.forEach((color) => {
    const swatch = el("button", {
      className: `annotation-swatch ${color === activeAnnotationColor ? "is-active" : ""}`,
      attrs: {
        type: "button",
        title: color,
        "aria-label": `Use ${color}`,
        style: `--swatch:${color};`,
      },
    });
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    swatch.addEventListener("click", () => {
      activeAnnotationColor = color;
      isDrawingZone = true;
      stateNotice = "Drag canvas to draw a rectangle";
      render();
    });
    swatches.append(swatch);
  });
  toolbar.append(status, swatches, zoneButton, helpButton, drawer, refresh);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (isShortcutHelpOpen) toolbar.append(renderShortcutHelp());
  return toolbar;
}

/*
 * WHAT: Implements `renderShortcutHelp`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderShortcutHelp() {
  const panel = el("aside", { className: "shortcut-help", attrs: { role: "dialog", "aria-label": "Keyboard shortcuts" } });
  panel.append(el("p", { className: "eyebrow", text: "help" }), el("h2", { text: "Keyboard shortcuts" }));
  const shortcuts = [
    ["Mouse wheel", "Zoom canvas"],
    ["Drag empty canvas", "Move canvas"],
    ["Drag card", "Move card"],
    ["Ctrl + click cards", "Select multiple cards"],
    ["Ctrl + drag canvas", "Select cards in a rectangle"],
    ["Zone, then drag", "Draw a colored rectangle"],
    ["Click selected zone edge", "Resize zone"],
    ["Ctrl + Enter in notes", "Post note"],
    ["Escape", "Unfocus, clear selection, close help, stop zone drawing"],
  ];
  const list = el("ol", { className: "shortcut-list" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  shortcuts.forEach(([keys, action]) => {
    const item = el("li");
    item.append(el("kbd", { text: keys }), el("span", { text: action }));
    list.append(item);
  });
  panel.append(list);
  return panel;
}

/*
 * WHAT: Implements `renderConversationDrawer`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderConversationDrawer() {
  const drawer = el("aside", { className: "conversation-drawer" });
  drawer.addEventListener("pointerdown", (event) => event.stopPropagation());
  drawer.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  const selectedConversation = activeConversation();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (selectedConversation) {
    drawer.append(renderConversationDetail(selectedConversation));
    return drawer;
  }
  const header = el("div", { className: "conversation-drawer-header" });
  const copy = el("div");
  copy.append(el("p", { className: "eyebrow", text: "conversation ledger" }), el("h2", { text: "Open threads" }));
  const needsOperatorCount = conversations().filter(needsOperator).length;
  const filter = el("button", {
    className: `conversation-filter ${conversationDrawerNeedsOperatorOnly ? "is-active" : ""}`,
    text: `Needs operator ${needsOperatorCount}`,
    attrs: { type: "button", "aria-pressed": conversationDrawerNeedsOperatorOnly ? "true" : "false" },
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  filter.addEventListener("click", () => {
    conversationDrawerNeedsOperatorOnly = !conversationDrawerNeedsOperatorOnly;
    render();
  });
  header.append(copy, filter);

  const list = el("ol", { className: "conversation-list" });
  const items = drawerConversations();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!items.length) {
    list.append(el("li", { className: "conversation-empty", text: "No conversations in this filter." }));
  } else {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    items.forEach((conversation) => {
      const last = lastMessage(conversation);
      const item = el("li", { className: `conversation-item ${needsOperator(conversation) ? "needs-operator" : ""}` });
      const open = el("button", { className: "conversation-open", attrs: { type: "button" } });
      open.append(
        el("span", { className: "conversation-kind", text: conversation.kind }),
        el("strong", { text: conversation.title }),
        el("span", {
          className: "conversation-meta",
          text: `${conversation.messages.length} messages / last ${messageRole(last) === "assistant" ? "AI" : "operator"}`,
        }),
        el("p", { text: messageText(last) }),
      );
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      open.addEventListener("click", () => {
        activeConversationId = conversation.id;
        conversation.focus();
        render();
      });
      item.append(open);
      list.append(item);
    });
  }
  drawer.append(header, list);
  return drawer;
}
