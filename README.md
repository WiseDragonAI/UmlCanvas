# UML Canvas

Claude and Codex are good at writing web code, but they are much less reliable when asked to design a clean data model from scratch.

That matters because the data model is the core of most software. If the tables, relationships, ownership boundaries, and invariants are wrong, the rest of the system tends to inherit that confusion.

UML Canvas is a local visual workbench for designing SQL data models with a coding agent.

It is not meant to be a manual diagramming surface. The goal is closer to an Unreal Engine Blueprints-style workspace for database design: a spatial model you can inspect, annotate, discuss, and ask an agent to revise.

This tool was used to design the next evolution of DroidMaster: https://github.com/WiseDragonAI/DroidMaster

![UML Designer ecommerce canvas](docs/assets/uml-designer-ecommerce-canvas.png)

## Problem

1. Large SQL files are hard to reason about as plain text.
2. Foreign-key relationships are easy to miss when reading DDL linearly.
3. Schema design needs local context: what a table means, why it exists, and which boundaries it owns.
4. LLMs often lose track of relationship structure when the model grows.
5. Review notes are usually detached from the exact table, zone, or relationship they refer to.
6. Asking an agent to fix the model works better when notes are attached to concrete schema context.

## Solution

1. Parse SQL-flavored markdown containing `CREATE TABLE IF NOT EXISTS` blocks.
2. Render tables as draggable cards on a large relationship canvas.
3. Highlight relationships so table dependencies are visible spatially.
4. Group tables into colored zones such as catalog, inventory, checkout, payments, and fulfillment.
5. Show spec-oriented context directly in each card using `-- @what:` and `-- @why:` comments.
6. Let the user write notes directly on cards and zones.
7. Keep a unified conversation ledger across all table and zone threads.
8. Support voice notes when transcription is configured.
9. Persist layout and notes as plain repo files so the agent can read and update them.
10. Use the canvas as a shared thinking surface between the human and Claude/Codex.

The bundled example is a complex ecommerce operating model.

## Requirements

1. Node.js 20 or newer.
2. A markdown file containing SQL DDL table blocks.

No npm dependencies are required for the default local server.

## Quick Start

Start the local server from the repository root:

```bash
npm start
```

Open the canvas:

```text
http://localhost:5173
```

The root URL is the product entrypoint and serves the canvas directly.

## Using Another Model File

By default the server reads the bundled ecommerce model:

```text
data/ecommerce-data-model.md
```

To point the designer at another markdown file:

```bash
UML_SOURCE_PATH=/absolute/path/to/model.md npm start
```

`MODEL_SOURCE_PATH` is also accepted as an alias.

The source file must contain fenced SQL with `CREATE TABLE IF NOT EXISTS ...` statements. Table comments written immediately above a table as `-- @what:` and `-- @why:` are shown in the card spec tab.

## Persisted Files

1. `generated/uml-canvas-positions.json`: committed card coordinates, viewport, and annotation geometry.
2. `generated/uml-canvas-notes-ledger.jsonl`: committed append-only note ledger.
3. `generated/uml-canvas-state.json`: ignored runtime state cache regenerated from the model and ledgers.

Commit the position and note ledgers when layout or review history should travel with the repo. Do not commit `uml-canvas-state.json`; it is rebuilt automatically.

## Browser Controls

1. Drag cards to reposition tables.
2. Use the model tabs on a card to inspect specs, fields, keys, and notes.
3. Create canvas annotations with the annotation tools.
4. Select and drag a zone to move the zone, its label, its toolbox, and selected cards together.
5. Add card and zone notes as model-review threads for a coding agent to treat.
6. Open `Conversations` to review every card and zone thread from one ledger.
7. Record voice notes in conversation threads when transcription is configured.
8. Use `?nohmr=1` on the URL to disable hot reload for a session.

## API

1. `GET /api/uml-canvas/state`: parse the markdown and return current diagram state.
2. `POST /api/uml-canvas/refresh`: rebuild state from disk.
3. `PUT /api/uml-canvas/positions`: persist positions, viewport, and annotations.
4. `POST /api/uml-canvas/notes`: append a model note.
5. `DELETE /api/uml-canvas/notes`: append a note deletion marker.
6. `POST /api/uml-canvas/transcribe`: transcribe uploaded audio when `OPENAI_API_KEY` is set.

## Voice Notes

Voice transcription is optional. To enable it:

```bash
OPENAI_API_KEY=... npm start
```

Optional overrides:

```bash
OPENAI_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe npm start
OPENAI_TRANSCRIBE_MOCK_TEXT="example note" npm start
```

## Repository Layout

```text
.
├── src/
│   ├── server.js
│   ├── server/
│   │   └── *.js
│   ├── frontend/
│   │   └── *-canvas-fragment.js
│   ├── styles/
│   │   └── *-uml-canvas.css
│   ├── uml-canvas.html
│   ├── uml-canvas.css
│   ├── uml-canvas.js
│   └── uml-canvas-data.js
├── data/
│   └── ecommerce-data-model.md
├── docs/
│   ├── agent-skills/
│   │   └── database-design-skills.md
│   └── assets/
│       └── uml-designer-ecommerce-canvas.png
├── generated/
│   ├── uml-canvas-notes-ledger.jsonl
│   └── uml-canvas-positions.json
├── index.html
├── AGENTS.md
└── package.json
```

## Development Notes

The server uses Node built-ins only. Source files follow the DroidFleet-style `WHY`/`WHAT` convention and stay under 300 lines. Browser code is kept in small fragments under `src/frontend/` and served as one generated ES module without a build step. CSS is split under `src/styles/` and imported from the stable `src/uml-canvas.css` URL.

The server watches local frontend files for changes and pushes a browser reload event over `/__hmr`. Generated position and note files are intentionally plain JSON/JSONL so they can be committed when layout state matters.
