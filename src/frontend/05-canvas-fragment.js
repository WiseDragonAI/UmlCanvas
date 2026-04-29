/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 05 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `notesForEntity`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function notesForEntity(entity) {
  return modelNotes[entity.id] || [];
}

/*
 * WHAT: Implements `messageRole`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function messageRole(message) {
  return message?.role === "assistant" ? "assistant" : "operator";
}

/*
 * WHAT: Implements `messageText`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function messageText(message) {
  return message?.message || message?.text || "";
}

/*
 * WHAT: Implements `messageTimestamp`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function messageTimestamp(message) {
  return message?.timestamp || message?.createdAt || new Date(0).toISOString();
}

/*
 * WHAT: Implements `normalizeConversationMessages`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function normalizeConversationMessages(messages) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!Array.isArray(messages)) return [];
  return messages
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    .map((message) => {
      const text = messageText(message).trim();
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (!text) return null;
      return {
        id: message.id || `message-${Date.now()}`,
        role: messageRole(message),
        message: text,
        timestamp: messageTimestamp(message),
      };
    })
    .filter(Boolean);
}

/*
 * WHAT: Implements `noteTooltipText`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function noteTooltipText(entity) {
  const count = notesForEntity(entity).length;
  return `${count} ${count === 1 ? "message" : "messages"}`;
}

/*
 * WHAT: Implements `conversations`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function conversations() {
  const entityThreads = modelEntities
    .map((entity) => ({
      id: `entity:${entity.id}`,
      kind: "card",
      entityId: entity.id,
      title: entity.title,
      messages: normalizeConversationMessages(notesForEntity(entity)),
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      focus: () => {
        selectedEntityId = entity.id;
        selectedDomainId = entity.domainId;
        selectedEntityIds = new Set([entity.id]);
        entityCardTabs = { ...entityCardTabs, [entity.id]: "notes" };
        selectedAnnotationId = "";
      },
    }))
    .filter((conversation) => conversation.messages.length);
  const zoneThreads = canvasAnnotations
    .map((annotation) => ({
      id: `zone:${annotation.id}`,
      kind: "zone",
      annotationId: annotation.id,
      title: annotation.label || annotation.id,
      context: entityIdsIntersectingAnnotation(annotation)
        .map(entityById)
        .filter(Boolean)
        .map((entity) => entity.title),
      messages: normalizeConversationMessages(annotation.comments),
      /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
      focus: () => {
        selectedAnnotationId = annotation.id;
        selectedEntityIds = new Set(entityIdsIntersectingAnnotation(annotation));
        selectedEntityId = selectedEntityIds.values().next().value || "";
        selectedDomainId = entityById(selectedEntityId)?.domainId || selectedDomainId;
      },
    }))
    .filter((conversation) => conversation.messages.length);
  return [...entityThreads, ...zoneThreads];
}

/*
 * WHAT: Implements `lastMessage`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
