/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 07 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `fieldDefinition`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function fieldDefinition(field) {
  return field.definition || String(field);
}

/*
 * WHAT: Implements `fieldName`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function fieldName(field) {
  return field.name || fieldDefinition(field).split(/\s+/)[0];
}

/*
 * WHAT: Implements `fieldType`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function fieldType(field) {
  const definition = fieldDefinition(field);
  const name = fieldName(field);
  const remainder = definition.slice(name.length).trim();
  const type = remainder.split(/\s+/)[0] || "UNKNOWN";
  return type.replace(/[^a-z0-9_]/gi, "").toUpperCase() || "UNKNOWN";
}

/*
 * WHAT: Implements `fieldTypeClass`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function fieldTypeClass(field) {
  const type = fieldType(field).toLowerCase();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (["text", "integer", "real", "blob", "numeric", "boolean", "json"].includes(type)) {
    return `type-${type}`;
  }
  return "type-other";
}

/*
 * WHAT: Implements `isPrimaryKeyField`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function isPrimaryKeyField(field) {
  return /\bprimary\s+key\b/i.test(fieldDefinition(field));
}

/*
 * WHAT: Implements `outboundForeignKeys`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function outboundForeignKeys(entity, field) {
  const name = fieldName(field);
  return modelRelationships.filter((relationship) => relationship.from === entity.id && relationship.fromField === name);
}

/*
 * WHAT: Implements `keyMetaForField`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function keyMetaForField(entity, field) {
  const keys = [];
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (isPrimaryKeyField(field)) keys.push({ kind: "PK", target: null });
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  outboundForeignKeys(entity, field).forEach((relationship) => {
    keys.push({ kind: "FK", target: `${relationship.to}.${relationship.toField}` });
  });
  return keys;
}

/*
 * WHAT: Implements `cardFieldRows`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function cardFieldRows(entity) {
  const activeTab = activeEntityCardTab(entity);
  return entity.fields
    .map((field) => ({ field, keys: keyMetaForField(entity, field) }))
    .filter((row) => (activeTab === "keys" ? row.keys.length > 0 : row.keys.length === 0));
}

/*
 * WHAT: Implements `relationIsSelected`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function relationIsSelected(relationship) {
  return (
    relationship.from === selectedEntityId ||
    relationship.to === selectedEntityId ||
    selectedEntityIds.has(relationship.from) ||
    selectedEntityIds.has(relationship.to)
  );
}

/*
 * WHAT: Implements `entityPosition`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function entityPosition(entity) {
  return entityPositions[entity.id] || { x: entity.x, y: entity.y };
}
