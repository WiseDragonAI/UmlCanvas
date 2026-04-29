# UML Designer

Standalone browser tool for inspecting and editing a UML-style data model generated from SQL-flavored markdown. The bundled example is a complex ecommerce operating model.

The app parses `CREATE TABLE IF NOT EXISTS ...` blocks, extracts fields and foreign keys, and renders a draggable relationship canvas. Card positions, viewport state, annotations, and notes are persisted under `generated/`.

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
data/CONTENT_MCP_DATA_MODEL.md
```

To point the designer at another markdown file:

```bash
UML_SOURCE_PATH=/absolute/path/to/model.md npm start
```

`MODEL_SOURCE_PATH` is also accepted as an alias.

The source file must contain fenced SQL with `CREATE TABLE IF NOT EXISTS ...` statements. Table comments written immediately above a table as `-- @what:` and `-- @why:` are shown in the card spec tab.

## Persisted Files

1. `generated/content-mcp-model-positions.json`: committed card coordinates, viewport, and annotation geometry.
2. `generated/content-mcp-model-notes-ledger.jsonl`: committed append-only note ledger.
3. `generated/content-mcp-model-state.json`: ignored runtime state cache regenerated from the model and ledgers.

Commit the position and note ledgers when layout or review history should travel with the repo. Do not commit `content-mcp-model-state.json`; it is rebuilt automatically.

## Browser Controls

1. Drag cards to reposition tables.
2. Use the model tabs on a card to inspect specs, fields, keys, and notes.
3. Create canvas annotations with the annotation tools.
4. Select and drag a zone to move the zone, its label, its toolbox, and selected cards together.
5. Use notes to retain operator/model review history.
6. Use `?nohmr=1` on the URL to disable hot reload for a session.

## API

1. `GET /api/content-mcp-model/state`: parse the markdown and return current diagram state.
2. `POST /api/content-mcp-model/refresh`: rebuild state from disk.
3. `PUT /api/content-mcp-model/positions`: persist positions, viewport, and annotations.
4. `POST /api/content-mcp-model/notes`: append a model note.
5. `DELETE /api/content-mcp-model/notes`: append a note deletion marker.
6. `POST /api/content-mcp-model/transcribe`: transcribe uploaded audio when `OPENAI_API_KEY` is set.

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
├── content-mcp-model.html
├── content-mcp-model.css
├── content-mcp-model.js
├── content-mcp-model-data.js
├── data/
│   └── CONTENT_MCP_DATA_MODEL.md
├── docs/
│   └── assets/
│       └── uml-designer-ecommerce-canvas.png
├── generated/
│   ├── content-mcp-model-notes-ledger.jsonl
│   └── content-mcp-model-positions.json
├── index.html
├── package.json
└── server.js
```

## Development Notes

The server uses Node built-ins only. It watches local frontend files for changes and pushes a browser reload event over `/__hmr`. Generated position and note files are intentionally plain JSON/JSONL so they can be committed when layout state matters.
