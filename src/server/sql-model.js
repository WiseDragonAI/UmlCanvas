/*
 * WHY: SQL markdown parsing is separate from HTTP and persistence concerns.
 * WHAT: Parses table blocks, columns, foreign keys, domains, and default positions.
 */

const { cardWidth, diagramSize, gridColumns, gridGap } = require("./config");

/*
 * WHAT: Implements `splitSqlBody`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function splitSqlBody(body) {
  /*
   * WHAT: Split a table body by top-level commas.
   * WHY: Column and constraint definitions can contain nested commas.
   */
  const parts = [];
  let current = "";
  let depth = 0;
  let quote = null;
  for (const char of body) {
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (quote) {
      current += char;
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (char === quote) quote = null;
      continue;
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (char === "'" || char === "\"") {
      quote = char;
      current += char;
      continue;
    }
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (char === "(") depth += 1;
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (char === ")") depth = Math.max(0, depth - 1);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/*
 * WHAT: Implements `normalizeSqlLine`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function normalizeSqlLine(line) {
  /*
   * WHAT: Collapse SQL whitespace and trailing commas.
   * WHY: Parsers and UI labels need consistent field text.
   */
  return line.replace(/\s+/g, " ").replace(/,$/, "").trim();
}

/*
 * WHAT: Implements `parseTableBlocks`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function parseTableBlocks(markdown) {
  /*
   * WHAT: Find all supported `CREATE TABLE IF NOT EXISTS` blocks.
   * WHY: The model source is markdown containing SQL fences, not a database dump runner.
   */
  const blocks = [];
  const pattern = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*?)\);/gi;
  let match;
  while ((match = pattern.exec(markdown))) {
    blocks.push({ tableName: match[1], body: match[2], comment: parseTableComment(markdown, match.index) });
  }
  return blocks;
}

/*
 * WHAT: Implements `parseTableComment`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function parseTableComment(markdown, createIndex) {
  /*
   * WHAT: Read contiguous `@what` and `@why` comments above a table.
   * WHY: Card specs should carry local schema intent directly from source.
   */
  const lines = markdown.slice(0, createIndex).split("\n");
  const comment = {};
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!line) continue;
    const match = line.match(/^--\s*@(what|why):\s*(.+)$/i);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!match) break;
    comment[match[1].toLowerCase()] = match[2].trim();
  }
  return comment;
}

/*
 * WHAT: Implements `parseForeignKey`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function parseForeignKey(tableName, line) {
  /*
   * WHAT: Extract foreign-key relationships from a table constraint line.
   * WHY: The canvas draws relationship edges from explicit DDL constraints.
   */
  const match = line.match(/FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]+)\)/i);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!match) return [];
  const fromFields = match[1].split(",").map((value) => value.trim());
  const toTable = match[2].trim();
  const toFields = match[3].split(",").map((value) => value.trim());
  return fromFields.map((fromField, index) => foreignKeyEdge(tableName, fromField, toTable, toFields[index] || toFields[0]));
}

/*
 * WHAT: Implements `foreignKeyEdge`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function foreignKeyEdge(tableName, fromField, toTable, toField) {
  /*
   * WHAT: Build one relationship edge object.
   * WHY: Composite keys need one drawable edge per participating field.
   */
  return {
    from: tableName,
    to: toTable,
    fromField,
    toField,
    label: fromField,
    id: `${tableName}.${fromField}->${toTable}.${toField}`,
  };
}

/*
 * WHAT: Implements `parseColumn`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function parseColumn(line) {
  /*
   * WHAT: Parse a column definition and ignore table constraints.
   * WHY: Field lists should show columns, while constraints are represented through relationship metadata.
   */
  const normalized = normalizeSqlLine(line);
  const keyword = normalized.split(/\s+/)[0].toUpperCase();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (["CONSTRAINT", "FOREIGN", "PRIMARY", "UNIQUE", "CHECK"].includes(keyword)) return null;
  const match = normalized.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!match) return null;
  return { name: match[1], definition: normalized };
}

/*
 * WHAT: Implements `inferDomainId`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function inferDomainId(tableName) {
  /*
   * WHAT: Map a table name to the bundled ecommerce domain taxonomy.
   * WHY: Zone colors and grouping need deterministic domain assignment from the DDL.
   */
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (["store", "sales_channel", "staff_user", "currency_rate"].includes(tableName)) return "platform";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(cart|checkout|customer_order|order_)/.test(tableName)) return "commerce";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(discount|gift_card|campaign|customer_segment)/.test(tableName)) return "marketing";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^customer/.test(tableName)) return "customer";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(product|collection)/.test(tableName)) return "catalog";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(price|tax)/.test(tableName)) return "pricing";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(warehouse|inventory|stock|supplier|purchase)/.test(tableName)) return "inventory";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(payment|refund|dispute|payout)/.test(tableName)) return "payments";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(carrier|fulfillment|shipment|return)/.test(tableName)) return "fulfillment";
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (/^(webhook|audit)/.test(tableName)) return "ops";
  return "platform";
}

/*
 * WHAT: Implements `defaultPosition`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function defaultPosition(index) {
  /*
   * WHAT: Place unpositioned cards in a centered grid.
   * WHY: New tables must appear in a visible, usable area before manual layout.
   */
  const row = Math.floor(index / gridColumns);
  const column = index % gridColumns;
  const layoutWidth = gridColumns * cardWidth + (gridColumns - 1) * gridGap.x;
  const xStart = Math.round(diagramSize.width / 2 - layoutWidth / 2);
  const yStart = Math.round(diagramSize.height / 2 - 1800);
  return {
    x: xStart + column * (cardWidth + gridGap.x),
    y: yStart + row * (260 + gridGap.y),
  };
}

/*
 * WHAT: Implements `buildModelFromMarkdown`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function buildModelFromMarkdown(markdown, positions) {
  /*
   * WHAT: Convert SQL markdown into entity and relationship arrays.
   * WHY: The browser consumes structured JSON, not raw DDL.
   */
  const blocks = parseTableBlocks(markdown);
  const relationships = [];
  const entities = blocks.map((block, index) => tableBlockEntity(block, index, positions, relationships));
  return { entities, relationships };
}

/*
 * WHAT: Implements `tableBlockEntity`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
function tableBlockEntity(block, index, positions, relationships) {
  /*
   * WHAT: Build one table card and collect its relationship edges.
   * WHY: Table parsing and relationship extraction happen from the same SQL body.
   */
  const fields = [];
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  splitSqlBody(block.body).forEach((part) => {
    const line = normalizeSqlLine(part);
    relationships.push(...parseForeignKey(block.tableName, line));
    const column = parseColumn(line);
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (column) fields.push(column);
  });
  const position = positions[block.tableName] || defaultPosition(index);
  return {
    id: block.tableName,
    title: block.tableName,
    comment: block.comment,
    fields,
    domainId: inferDomainId(block.tableName),
    w: cardWidth,
    x: position.x,
    y: position.y,
  };
}

module.exports = { buildModelFromMarkdown };
