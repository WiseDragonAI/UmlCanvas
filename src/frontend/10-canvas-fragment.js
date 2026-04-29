/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 10 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `renderConversationDetail`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderConversationDetail(conversation) {
  const shell = el("section", { className: "conversation-detail" });
  const header = el("div", { className: "conversation-detail-header" });
  const back = el("button", { className: "conversation-back", text: "Threads", attrs: { type: "button" } });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  back.addEventListener("click", () => {
    activeConversationId = "";
    render();
  });
  const title = el("div");
  title.append(
    el("p", { className: "eyebrow", text: `${conversation.kind} conversation` }),
    el("h2", { text: conversation.title }),
  );
  header.append(back, title);
  shell.append(header);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (conversation.kind === "zone" && conversation.context?.length) {
    shell.append(el("p", { className: "conversation-context", text: `Context cards: ${conversation.context.join(", ")}` }));
  }

  const history = el("ol", { className: "conversation-history" });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  conversation.messages.forEach((message) => {
    const item = el("li", { className: `conversation-message role-${messageRole(message)}` });
    const meta = el("div", { className: "conversation-message-meta" });
    meta.append(el("span", { className: "conversation-message-role", text: messageRole(message) === "assistant" ? "AI" : "You" }));
    const remove = el("button", { className: "conversation-message-delete", text: "Delete", attrs: { type: "button" } });
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    remove.addEventListener("click", () => {
      deleteConversationMessage(conversation, message.id)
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
      renderMarkdown(messageText(message)),
    );
    history.append(item);
  });
  shell.append(history, renderConversationComposer(conversation));
  return shell;
}

/*
 * WHAT: Implements `renderConversationComposer`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderConversationComposer(conversation) {
  const composer = el("div", { className: "conversation-composer" });
  const input = el("textarea", {
    className: "conversation-input",
    attrs: { rows: "5", placeholder: "Write markdown", "aria-label": `${conversation.title} message` },
  });
  input.value = conversationDrafts[conversation.id] || "";
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  input.addEventListener("input", () => {
    conversationDrafts = { ...conversationDrafts, [conversation.id]: input.value };
  });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  input.addEventListener("keydown", (event) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (event.ctrlKey && event.key === "Enter") submitConversationMessage(conversation, input.value);
  });
  const actions = el("div", { className: "conversation-actions" });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (recordingConversationId === conversation.id) {
    actions.append(renderRecordingMeter());
  }
  const voice = el("button", {
    className: `conversation-voice ${recordingConversationId === conversation.id ? "is-recording" : ""}`,
    text: recordingConversationId === conversation.id ? "Stop voice" : "Voice",
    attrs: { type: "button" },
  });
  voice.addEventListener("click", () => toggleVoiceRecording(conversation));
  const post = el("button", { className: "conversation-post", text: "Post", attrs: { type: "button" } });
  post.addEventListener("click", () => submitConversationMessage(conversation, input.value));
  actions.append(voice, post);
  composer.append(input, actions);
  return composer;
}

/*
 * WHAT: Implements `renderRecordingMeter`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderRecordingMeter() {
  const meter = el("div", {
    className: "voice-meter",
    attrs: {
      style: `--voice-level:${recordingLevel};`,
      "data-recording-id": recordingConversationId,
    },
  });
  meter.append(
    el("span", { className: "voice-duration", text: formatDuration(recordingDurationSec) }),
    el("span", { className: "voice-level", attrs: { "aria-label": "Voice level" } }),
  );
  return meter;
}

/*
 * WHAT: Implements `formatDuration`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/*
 * WHAT: Implements `submitConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function submitConversationMessage(conversation, rawMessage) {
  const message = rawMessage.trim();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!message) return;
  try {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (conversation.kind === "card") {
      await saveCardConversationMessage(conversation.entityId, message);
    } else {
      await saveZoneConversationMessage(conversation.annotationId, message);
    }
    const drafts = { ...conversationDrafts };
    delete drafts[conversation.id];
    conversationDrafts = drafts;
    activeConversationId = conversation.id;
    render();
  } catch (err) {
    stateNotice = `Conversation save failed: ${err.message}`;
    render();
  }
}
