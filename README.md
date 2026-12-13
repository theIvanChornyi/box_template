# HTML Template Editor

An Angular editor for fixed-size HTML templates. P1–P9 are implemented, with a blank first document. A saved document still loads from IndexedDB on return. Add images and text, select and reorder layers, edit all text properties, clear the document with New blank, undo/redo actions and navigate history. Drag either layer type with center and edge snapping guides; resize and rotate images and text on the canvas. Images also support linked dimensions, position, rotation, opacity, HTTP(S) URLs, local PNG/JPEG/WebP files and live fade-in animation. Completed history steps and the current position survive a reload through IndexedDB. Export JSON downloads the current document, and localStorage keeps a separate document-only backup.

## Setup

Use Node.js 26.x (the local version is recorded in `.node-version`) or Node.js 24.15+, and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:4200. No API keys or environment variables are required.

## Checks

```sh
pnpm format:check
pnpm typecheck
pnpm test:ci
pnpm build
```

`pnpm format` applies formatting. `pnpm test` starts the test runner in watch mode. Production output goes to `dist/template-editor/browser`. The GitHub Actions workflow is prepared; its final check is deferred until the end of development.

## Structure and state

- `src/app/app.ts` hosts the editor.
- `src/app/editor/editor.*` defines the floating toolbar, two stacked document panels, the template workspace and the inspector.
- `src/app/editor/ui/` contains the shared panels, typed SVG icons, native DOM preview with selection overlay and pointer gestures, active-row reveal and per-image animation directive.
- `src/app/editor/model/template-state.ts` defines the serializable document and image/text layer types. Pure immutable operations live in `layer-operations.ts`; `image-geometry.ts` handles rotated corner resizing, while `snapping.ts` calculates alignment to the canvas.
- `src/app/editor/editor-store.ts` owns the history, its current position, an optional continuous edit and selection. The current document, selected layer and reverse layer list are computed signals. Each editor receives its own service instance.
- `src/app/editor/properties/` contains image/text inspectors and a reusable numeric field with a local draft, validation and edit boundaries.
- `src/app/editor/images/` decodes and reads sources locally, manages cancellable requests per layer and ignores stale results. Source changes wait for an active field edit to finish.
- `src/app/editor/persistence/` validates and restores the IndexedDB journal, stores image data by SHA-256 key, and serializes writes of completed steps. One transaction updates the journal, position and referenced assets.
- `src/app/editor/persistence/export-template.ts` downloads the current document as `template.json`. `template-backup.ts` stores only the latest successfully saved document in localStorage.
- `src/app/editor/model/example-template.ts` remains as a test fixture and for compatibility with previously saved documents. Its SVG illustration is bundled in `public/images/amalfi.svg`.
- `src/styles.css` defines the neutral background, glass surfaces and shared visual tokens.
- `docs/` contains the specification, architecture, development prompts, UI concepts and acceptance scenarios. The text specifications take precedence over illustrative screenshots.

The preview is a native `div` sized from the document to 300 × 600 CSS pixels with overflow clipped. Layers and History remain visible together in separate 300 px panels, each with its own scrolling area. The 616 px Properties panel scrolls independently. Desktop layout starts at 1080 px. On shorter viewports, scroll the workspace to reach its contents.

## Current verification

There are 62 tests covering layer operations, rotated resize geometry, snapping thresholds, history grouping and persistence, backup validation, no-op edits, branching, selection, keyboard interactions, image/text properties, fade-in playback, concurrent image requests and the example document. Chrome checks verified native DOM layers, stacking order, selection, Delete, Undo/Redo, history branching and independent overflow. Layout checks cover 1440 × 900 and 1280 × 720. Editor acceptance is recorded in `docs/acceptance.md`; a clean-install check remains for P10.

Use ⌘Z / Ctrl+Z to undo and ⇧⌘Z / Ctrl+Shift+Z to redo outside editable fields. Delete removes the selected layer. Clicking a History row restores that state. A new action after Undo replaces future actions.

Chrome checks also cover literal multi-line text, input cursor preservation, numeric limits, font and style changes, switching layers during invalid input, and undoing New blank.

Chrome checks also cover linked sizes, zero-opacity selection, PNG decoding, repeat file selection, invalid files, routed HTTP image loading and undoing a source replacement.

Chrome checks cover fade-in delay, duration, target opacity, zero duration, disabling the effect and no playback restart after unrelated edits. Duration and delay are nonnegative whole milliseconds. Changing either setting replays the image; changing base opacity updates the running cycle without restarting it.

Chrome checks also cover dragging both layer types, pointer release outside the canvas, rotated image corner resize, one history entry per gesture, Undo/Redo and Escape cancellation. Dragging begins after a 3 px movement. During movement, visible outer bounds snap within 4 px of the canvas edges and center. Hold Alt/Option to bypass snapping; coordinate fields remain exact.

Chrome checks cover a blank first document and persisted edits after reload, a middle history position with Redo, one stored asset across ten image moves, both sources across Undo and reload, and removal of an orphaned asset after branching. Invalid history positions and missing image assets leave the original disk journal untouched. A failed storage read opens a memory-only editor with a visible warning and Retry. A failed write keeps the current session editable and can be retried. “Saved locally” appears after the latest transaction completes. An active field edit is saved when that edit finishes.

Chrome checks cover the downloaded JSON for an empty template and a document with an uploaded PNG. The file contains layers in bottom-to-top order and no editor state. Export still works if IndexedDB is blocked; temporary blob URLs are revoked. After a successful IndexedDB write, localStorage receives the current document. A valid IndexedDB journal always wins over a stale backup. If history cannot be read, Restore backup explicitly replaces the in-memory document with one backup document and begins a new one-step history. Invalid backups remain untouched. A backup write failure does not change a successful IndexedDB status.

Numeric fields show whole values and have visible step buttons. Linked image dimensions retain precise internal ratios, so their CSS sizes and exported values can be fractional. Text boxes have editable height and rotation; entering more text grows the height to fit. Image loading errors preserve the last working source. Replacing a source keeps the current width and derives height from its natural ratio while aspect lock is enabled. With the lock disabled both dimensions are retained. Width may increase to keep height at least 1 px for a very wide source. Uploaded files become data URLs in the document and stay in the browser. External image URLs are fetched by the browser.

Next milestone is P10 (clean-install verification and final README review). AI-assisted layout is deferred until the main editor is complete.
