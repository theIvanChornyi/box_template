# HTML Template Editor

An Angular editor for fixed-size HTML templates. P1 (the application shell) and P2 (typed layers, pure operations and the editor state service) are implemented. UI editing, history, persistence and export are planned. Toolbar actions are disabled until their implementation lands.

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
- `src/app/editor/ui/` contains the shared panel and typed SVG icon components.
- `src/app/editor/model/template-state.ts` defines the serializable document and image/text layer types. Pure immutable operations live in `layer-operations.ts`.
- `src/app/editor/editor-store.ts` owns the document and selection, with read-only computed signals for the current layer and reverse layer list. Each editor receives its own service instance.
- `src/styles.css` defines the neutral background, glass surfaces and shared visual tokens.
- `docs/` contains the specification, architecture, development prompts, UI concepts and acceptance scenarios. The text specifications take precedence over illustrative screenshots.

The preview is a native `div` sized from the document to 300 × 600 CSS pixels with overflow clipped. Layers and History remain visible together in separate 300 px panels, each with its own scrolling area. The 616 px Properties panel scrolls independently. Desktop layout starts at 1080 px. On shorter viewports, scroll the workspace to reach its contents.

## Current verification

The shell test checks the empty document, the simultaneous document panels and unavailable actions. Chrome checks at 1440 × 900 and 1280 × 720 confirmed the preview dimensions, fixed panel heights and absence of horizontal overflow. Full editor acceptance remains scheduled in `docs/plan.md`.

Next milestone is P2, the typed layer model and pure document operations. AI-assisted layout is deferred until the main editor is complete.
