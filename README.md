# UML Designer

Standalone browser tool for inspecting and editing a UML-style data model generated from SQL-flavored markdown. The bundled example is a complex ecommerce operating model.

The app parses `CREATE TABLE IF NOT EXISTS ...` blocks, extracts fields and foreign keys, and renders a draggable relationship canvas. Card positions, viewport state, annotations, and notes are persisted under `generated/`.

UML Designer is optimized for working with a Codex/Claude-style coding agent. You can hold conversations inside table cards, add notes directly on cards and zones, then ask the agent to treat the notes. The agent can answer in context because each thread is attached to the part of the model it discusses.

There is also a unified conversation tab for tracking all card and zone threads from one surface. You can work from that global ledger or from the local conversation surface inside each card/zone. Voice notes are supported in the conversation ledger when transcription is configured.

This tool was used to design the next evolution of DroidMaster: https://github.com/WiseDragonAI/DroidMaster

![UML Designer ecommerce canvas](docs/assets/uml-designer-ecommerce-canvas.png)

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
├── uml-canvas.html
├── uml-canvas.css
├── uml-canvas.js
├── uml-canvas-data.js
├── data/
│   └── ecommerce-data-model.md
├── docs/
│   └── assets/
│       └── uml-designer-ecommerce-canvas.png
├── generated/
│   ├── uml-canvas-notes-ledger.jsonl
│   └── uml-canvas-positions.json
├── index.html
├── package.json
└── server.js
```

## Development Notes

The server uses Node built-ins only. It watches local frontend files for changes and pushes a browser reload event over `/__hmr`. Generated position and note files are intentionally plain JSON/JSONL so they can be committed when layout state matters.
