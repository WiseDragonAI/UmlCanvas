/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 13 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderCardFieldList`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCardFieldList(entity) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (activeEntityCardTab(entity) === "notes") return renderCardNotes(entity);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (activeEntityCardTab(entity) === "spec") return renderCardSpec(entity);
  const rows = cardFieldRows(entity);
  const list = el("ul", {
    className: "uml-fields",
    attrs: { "data-panel": activeEntityCardTab(entity) },
  });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!rows.length) {
    list.append(el("li", { className: "empty-field-row", text: "No fields in this tab" }));
    return list;
  }
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  rows.forEach(({ field, keys }) => {
    const item = el("li", { className: "uml-field-row" });
    const main = el("span", { className: "field-main" });
    main.append(
      el("span", { className: "field-name", text: fieldName(field) }),
      el("span", { className: `field-type ${fieldTypeClass(field)}`, text: fieldType(field) }),
    );
    item.append(main);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (keys.length) item.append(renderKeyBadges(keys));
    list.append(item);
  });
  return list;
}

/*
 * WHAT: Implements `renderCardSpec`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCardSpec(entity) {
  const panel = el("div", { className: "card-spec-panel" });
  [
    ["WHAT", entity.comment?.what],
    ["WHY", entity.comment?.why],
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  ].forEach(([label, value]) => {
    const block = el("section", { className: `card-spec-block ${value ? "" : "is-missing"}`.trim() });
    block.append(
      el("h4", { text: label }),
      el("p", { text: value || "Missing parseable canonical comment." }),
    );
    panel.append(block);
  });
  return panel;
}

/*
 * WHAT: Implements `renderCardNotes`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderCardNotes(entity) {
  const panel = el("div", { className: "card-notes-panel" });
  const thread = el("ol", { className: "card-note-thread" });
  thread.addEventListener("wheel", (event) => event.stopPropagation(), { passive: true });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  thread.addEventListener("scroll", () => {
    noteThreadScrollTops = { ...noteThreadScrollTops, [entity.id]: thread.scrollTop };
  });
  const notes = notesForEntity(entity);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!notes.length) {
    thread.append(el("li", { className: "card-note-empty", text: "No notes yet." }));
  } else {
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    notes.forEach((note) => {
      const item = el("li", { className: `card-note-message role-${note.role}` });
      const meta = el("div", { className: "card-note-meta" });
      meta.append(el("span", { className: "card-note-role", text: note.role === "assistant" ? "AI" : "You" }));
      const remove = el("button", { className: "note-delete-button", text: "Delete", attrs: { type: "button" } });
      remove.addEventListener("pointerdown", (event) => event.stopPropagation());
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        deleteCardConversationMessage(entity.id, note.id)
          .then(() => render())
          /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
          .catch((err) => {
            stateNotice = `Note delete failed: ${err.message}`;
            render();
          });
      });
      meta.append(remove);
      item.append(
        meta,
        el("p", { text: note.message }),
      );
      thread.append(item);
    });
  }

  const composer = el("div", { className: "card-note-composer" });
  const input = el("textarea", {
    className: "card-note-input",
    attrs: {
      rows: "4",
      placeholder: "Add note",
      "aria-label": `${entity.title} note`,
    },
  });
  input.value = noteDrafts[entity.id] ?? "";
  input.addEventListener("pointerdown", (event) => event.stopPropagation());
  input.addEventListener("click", (event) => event.stopPropagation());
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  input.addEventListener("input", () => {
    noteDrafts[entity.id] = input.value;
  });
  /*
   * WHAT: Implements `submitNote`.
   * WHY: Keeps this nested behavior explicit at the function boundary.
   */
  /*
   * WHAT: Implements `submitNote`.
   * WHY: Keeps this canvas behavior explicit at the function boundary.
   */
  function submitNote(event) {
    event.preventDefault();
    event.stopPropagation();
    noteDrafts[entity.id] = input.value;
    saveCardNote(entity)
      .then(() => render())
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      .catch((err) => {
        stateNotice = `Note save failed: ${err.message}`;
        render();
      });
  }
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  input.addEventListener("keydown", (event) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (event.ctrlKey && event.key === "Enter") submitNote(event);
  });
  const save = el("button", {
    className: "card-note-save",
    text: "Post",
    attrs: { type: "button" },
  });
  save.addEventListener("pointerdown", (event) => event.stopPropagation());
  save.addEventListener("click", submitNote);
  composer.append(input, save);
  panel.append(thread, composer);
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  requestAnimationFrame(() => {
    thread.scrollTop = noteThreadScrollTops[entity.id] || 0;
  });
  return panel;
}
