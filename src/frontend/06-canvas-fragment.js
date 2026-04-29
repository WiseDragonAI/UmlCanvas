/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 06 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `lastMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function lastMessage(conversation) {
  return conversation.messages[conversation.messages.length - 1] || null;
}

/*
 * WHAT: Implements `needsOperator`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function needsOperator(conversation) {
  return messageRole(lastMessage(conversation)) === "assistant";
}

/*
 * WHAT: Implements `oldestAiResponseTime`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function oldestAiResponseTime(conversation) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (needsOperator(conversation)) return new Date(messageTimestamp(lastMessage(conversation))).getTime() || Number.MAX_SAFE_INTEGER;
  const assistantMessages = conversation.messages.filter((message) => messageRole(message) === "assistant");
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!assistantMessages.length) return Number.MAX_SAFE_INTEGER;
  return Math.min(...assistantMessages.map((message) => new Date(messageTimestamp(message)).getTime() || Number.MAX_SAFE_INTEGER));
}

/*
 * WHAT: Implements `drawerConversations`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function drawerConversations() {
  return conversations()
    .filter((conversation) => !conversationDrawerNeedsOperatorOnly || needsOperator(conversation))
    .sort((first, second) => oldestAiResponseTime(first) - oldestAiResponseTime(second));
}

/*
 * WHAT: Implements `activeConversation`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function activeConversation() {
  return conversations().find((conversation) => conversation.id === activeConversationId) || null;
}

/*
 * WHAT: Implements `deleteConversationMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function deleteConversationMessage(conversation, messageId) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (conversation.kind === "card") {
    await deleteCardConversationMessage(conversation.entityId, messageId);
  } else {
    await deleteZoneConversationMessage(conversation.annotationId, messageId);
  }
  activeConversationId = conversation.id;
}

/*
 * WHAT: Implements `appendInlineMarkdown`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function appendInlineMarkdown(parent, text) {
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (match.index > cursor) parent.append(document.createTextNode(text.slice(cursor, match.index)));
    const token = match[0];
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (token.startsWith("`")) {
      parent.append(el("code", { text: token.slice(1, -1) }));
    } else if (token.startsWith("**")) {
      parent.append(el("strong", { text: token.slice(2, -2) }));
    } else {
      parent.append(el("em", { text: token.slice(1, -1) }));
    }
    cursor = match.index + token.length;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
}

/*
 * WHAT: Implements `renderMarkdown`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function renderMarkdown(markdown) {
  const container = el("div", { className: "markdown-message" });
  const blocks = markdown.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!blocks.length) return container;
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  blocks.forEach((block) => {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (/^[-*]\s+/m.test(block)) {
      const list = el("ul");
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      block.split("\n").forEach((line) => {
        const itemText = line.replace(/^[-*]\s+/, "").trim();
        /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
        if (!itemText) return;
        const item = el("li");
        appendInlineMarkdown(item, itemText);
        list.append(item);
      });
      container.append(list);
      return;
    }
    const paragraph = el("p");
    appendInlineMarkdown(paragraph, block.replace(/\n/g, " "));
    container.append(paragraph);
  });
  return container;
}
