# HTML Template Editor

An Angular editor for fixed-size HTML templates. P1–P3 are implemented. Add images and text, select and reorder layers, delete them, undo/redo actions and navigate the session history. Property editing, file loading, gestures, persistence and export are upcoming. History currently lasts for the open session only. New blank and Export JSON remain disabled.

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

`pnpm format` applies formatting. `pnpm test` starts the test runner in watch mode. Production output goes to `dist/template-editor/browser`. GitHub Actions runs the checks above on pushes to main and pull requests.

## Structure and state

- `src/app/app.ts` hosts the editor.
- `src/app/editor/editor.*` defines the floating toolbar, two stacked document panels, the template workspace and the inspector.
- `src/app/editor/ui/` contains the shared panels, typed SVG icons, native DOM preview with selection overlay, and active-row reveal directive.
- `src/app/editor/model/template-state.ts` defines the serializable document and image/text layer types. Pure immutable operations live in `layer-operations.ts`.
- `src/app/editor/editor-store.ts` owns the history, its current position, an optional continuous edit and selection. The current document, selected layer and reverse layer list are computed signals. Each editor receives its own service instance.
- `src/styles.css` defines the neutral background, glass surfaces and shared visual tokens.
- `docs/` contains the specification, architecture, development prompts, UI concepts and acceptance scenarios. The text specifications take precedence over illustrative screenshots.

The preview is a native `div` sized from the document to 300 × 600 CSS pixels with overflow clipped. Layers and History remain visible together in separate 300 px panels, each with its own scrolling area. The 616 px Properties panel scrolls independently. Desktop layout starts at 1080 px. On shorter viewports, scroll the workspace to reach its contents.

## Current verification

There are 21 tests covering layer operations, history grouping, no-op edits, branching, selection and keyboard interactions. Chrome checks verified native DOM layers, stacking order, selection, Delete, Undo/Redo, history branching and independent overflow. Layout checks cover 1440 × 900 and 1280 × 720. Full editor acceptance remains scheduled in `docs/plan.md`.

Use ⌘Z / Ctrl+Z to undo and ⇧⌘Z / Ctrl+Shift+Z to redo outside editable fields. Delete removes the selected layer. Clicking a History row restores that state. A new action after Undo replaces future actions.

Next milestones are P3b (the example document) and P4 (text properties). AI-assisted layout is deferred until the main editor is complete.
