# Database Design Agent Skills

These skills give coding agents a concrete review checklist when treating notes or proposing schema changes in UML Canvas.

## Skill 1: Normalize Before Optimizing

Trigger this skill when notes mention duplicated columns, repeating groups, inconsistent ownership, unclear boundaries, or "this table does too much."

Procedure:

1. Identify the fact being stored.
2. Identify the entity that owns the fact.
3. Check whether repeated attributes should become child rows.
4. Check whether a many-side is stored inside a one-side table.
5. Separate data that depends on different keys.
6. Stop at the simplest normalized shape that removes redundancy and inconsistent dependency.
7. Document intentional denormalization explicitly in `-- @why:`.

Reference:

1. Microsoft Learn, "Description of the database normalization basics": normalization organizes tables and relationships to protect data, improve flexibility, and reduce redundancy/inconsistent dependency. It also states that one-to-many data should not be stored in one table.
   https://learn.microsoft.com/en-us/troubleshoot/microsoft-365-apps/access/database-normalization-description

## Skill 2: Make Integrity Executable

Trigger this skill when notes mention missing relationships, orphan rows, invalid states, ownership, mandatory vs optional links, or lifecycle rules.

Procedure:

1. Every table needs a primary key unless there is a deliberate reason.
2. Every real parent-child dependency should have a foreign key.
3. Use `NOT NULL` when a relationship is mandatory.
4. Use `UNIQUE` on a child foreign key only when the relationship is one-to-one.
5. Use explicit `CHECK` constraints for local state/domain rules.
6. Prefer declarative constraints over application-only comments for hard invariants.
7. Name the invariant in `-- @why:` when it is business-critical.

References:

1. PostgreSQL documentation, "Constraints": primary keys uniquely identify rows; foreign keys maintain referential integrity between related tables.
   https://www.postgresql.org/docs/current/ddl-constraints.html

2. Oracle Database documentation, "Maintaining Data Integrity in Database Applications": foreign keys enforce referential integrity, and `NOT NULL` / `UNIQUE` on the foreign key distinguish optional, mandatory, one-to-many, and one-to-one relationships.
   https://docs.oracle.com/database/121/ADFNS/adfns_constraints.htm

## Skill 3: Review Relationship Cardinality and Join Tables

Trigger this skill when notes mention many-to-many, polymorphic references, reusable groups, lists, memberships, assignments, line items, or "can this have multiple?"

Procedure:

1. Decide whether the relation is one-to-one, one-to-many, or many-to-many.
2. Model many-to-many relationships with a junction table.
3. Give junction tables their own `-- @what:` and `-- @why:` when they carry business meaning.
4. Put relationship attributes on the junction table, not on either parent.
5. Use composite uniqueness to prevent duplicate links.
6. Add indexes on foreign-key columns when the relationship will be joined or when parent updates/deletes must find child rows efficiently.

Reference:

1. PostgreSQL documentation, "Foreign Keys": many-to-many relationships are represented with a table containing foreign keys to both sides, and indexing referencing columns is often useful because foreign key declarations do not automatically create indexes on them.
   https://www.postgresql.org/docs/current/ddl-constraints.html

## Skill 4: Treat Notes as Schema Review Inputs

Trigger this skill when the operator says `treat the notes`, `notes`, `review notes`, `answer the notes`, or asks about comments in cards/zones.

Procedure:

1. Read `generated/uml-canvas-notes-ledger.jsonl`.
2. Read `generated/uml-canvas-positions.json` to map zones and table positions.
3. Read the current model in `data/ecommerce-data-model.md`.
4. Group notes by table, zone, and unresolved theme.
5. For each note, answer:
   1. What table/zone does this concern?
   2. What relationship or invariant is implicated?
   3. Which database design skill applies?
   4. Is the right response explanation only, schema edit, layout edit, or a follow-up question?
6. Apply requested edits narrowly.
7. Report which notes were treated and which remain open.

Output format:

1. `Treated`
2. `Changes`
3. `Open Questions`
4. `Validation`
