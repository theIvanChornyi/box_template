# HTML Template Editor

A browser-based Angular editor for a 300 × 600 HTML banner. Add text and images, edit their properties, drag, resize and rotate them on the canvas, reorder layers, and move through persistent Undo/Redo history. A new browser profile opens a blank document. Returning to the same origin restores the saved document and history. The checked lockfile resolves Angular 22.3.3 and TypeScript 6.0.3.

## Quick start

With Node.js 26.x or 24.15+ installed, run these commands from the project folder.

```sh
npx --yes pnpm@11.25.0 install --frozen-lockfile
npx --yes pnpm@11.25.0 dev
```

Open <http://127.0.0.1:4200/>. No API keys are required.

## Run locally

Use Git and Node.js **26.x** (`.node-version` records the tested 26.12.1), or **24.15+**. Access to this private repository is required. npm comes with Node.js. The Makefile gets the pinned pnpm 11.25.0 through `npx`; no global pnpm installation is required.

```sh
git clone https://github.com/theIvanChornyi/box_template.git
cd box_template
```

### Install `make` if needed

- **macOS:** run `xcode-select --install` in Terminal and complete the installer dialog. This installs [Apple's Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools/), which include `make`.
- **Ubuntu / Debian:** run `sudo apt update` followed by `sudo apt install make`. See [Ubuntu's package instructions](https://ubuntu.com/os/docs/latest/how-to/software/packages/package-management/).
- **Fedora:** run `sudo dnf install make`. See the Fedora [make package](https://packages.fedoraproject.org/pkgs/make/make/).
- **Windows:** use [WSL with Ubuntu](https://learn.microsoft.com/en-us/windows/wsl/install). In **Administrator PowerShell**, run `wsl --install -d Ubuntu` and restart if prompted. Install a supported Node.js version **inside Ubuntu**, then run `sudo apt update` and `sudo apt install make` there. Clone and run the project inside the Ubuntu terminal. The no-`make` commands below also work directly in PowerShell if Node.js is installed on Windows.

For the Makefile route, check that `node --version`, `npm --version` and `make --version` work before starting.

```sh
make run
```

Open <http://127.0.0.1:4200/>. No API key or server configuration is needed.

## Checks and build

```sh
make check
make build
```

`make check` installs from the lockfile and runs formatting, TypeScript and the Vitest tests. `make build` installs and produces files in `dist/template-editor/browser/`. The underlying scripts are also available through pnpm (`pnpm test` runs in watch mode, `pnpm format` applies Prettier).

For the clean-start procedure, see scenario T15 in [the acceptance plan](docs/plan.md).

### Browser regression checks

```sh
npx --yes pnpm@11.25.0 exec playwright install chromium
npx --yes pnpm@11.25.0 test:e2e
```

Playwright starts its own local server. The scenarios cover signed keyboard input, invalid values, active-field reload, fixed text height, write counts during a drag, missing-journal recovery, tab ownership, replacement confirmation, JSON round trip and continuous rotation. To use installed Google Chrome on macOS or Linux, run `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`.

## Try it

1. Open the editor in a new browser profile. The canvas has no objects; Layers and History have no entries.
2. Select **Add text**; focus moves to the Text field in Properties and selects the default “New text” so typing replaces it. Select **Add image**; focus moves to Image URL. You can also upload a PNG, JPEG or WebP file there.
3. Drag a layer near the canvas center or edge to see snapping guides. Hold **Alt/Option** while dragging to bypass snapping. Use the four corner handles to resize either layer; use the round handle above it to rotate. In Layers, drag the dotted handle to change stacking order, use the ↑/↓ buttons, or click the eye to hide and show a layer. The Properties fields offer exact integer input and visible step buttons.
4. Enable **Fade in** on two visible images and set different delays. Click **Replay** beside **Live preview** to restart both animations together. Each image uses its own delay, duration and opacity. Replay leaves History and selection intact.
5. Use **Undo** and **Redo**, or select any History row. Reload the page after “Saved locally” appears to check that the document, history and current position return. **Export JSON** downloads the current document as `template.json`. **Import JSON** opens that file as a new document.

Outside editable fields, **⌘Z / Ctrl+Z** undoes, **⇧⌘Z / Ctrl+Shift+Z** redoes, **Delete** removes the selected layer, and the arrow keys move it by 1 px per key event. Holding an arrow key creates one History step. Inside an input or text area, the browser handles text editing shortcuts. **Escape** cancels an active pointer gesture or numeric edit. Otherwise it clears the selection. Clicking empty space inside the banner clears the selection; clicks outside it keep the selection. **New blank** asks before replacing existing work and clears the document and its history after confirmation. Import asks before replacing existing work and also starts a fresh history; an invalid file leaves the current document intact and shows an error.

## How the editor is built

| Area                                   | Responsibility                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/app/editor/editor.ts` and `.html` | Toolbar, Layers, History, canvas and Properties composition                        |
| `src/app/editor/properties/`           | Image and text forms, numeric drafts, validation and edit boundaries               |
| `src/app/editor/ui/template-stage.*`   | Native `img` and text `div` elements, selection frame, pointer gestures and guides |
| `src/app/editor/model/`                | `TemplateState`, immutable layer operations, rotated resize geometry and snapping  |
| `src/app/editor/editor-store.ts`       | Angular signals for the current document, selection and one ordered history        |
| `src/app/editor/images/`               | Local file reading, image decoding and protection from stale loads                 |
| `src/app/editor/persistence/`          | IndexedDB journal and assets, localStorage backup, JSON export and import          |

A numeric field keeps its raw string locally, including an intermediate minus sign. Safe integers in range update the preview immediately. An invalid draft restores the layer as it was on focus, including linked dimensions. Blur or Enter clears the invalid input. Escape cancels the edit. A valid change goes to `EditorStore`, which applies a typed immutable operation to `TemplateState`. Computed signals update the native DOM preview and both side panels from the same document. A drag, resize, rotation, slider gesture or field edit becomes one History entry when it finishes. The journal retains the latest 200 entries. Undo/Redo and History navigation select stored document states; a new edit after Undo replaces the future branch.

`TemplateState.components` is ordered **bottom to top**. The last component is the frontmost DOM layer. Layers displays the same collection in reverse, so its top row is visually on top. The selected layer ID, transient guides, form drafts, playback objects and storage status are editor state; they are not part of exported JSON. Selection resets on reload.

Layer visibility is stored with each layer and included in JSON export. A hidden layer remains in Layers and History but is omitted from the preview. Older saved documents without a visibility field open with every layer visible.

## Storage and recovery

Field edits save after 300 ms of inactivity or immediately on commit. The editor reuses a saved draft on blur. Dragging, resizing, rotating, moving with arrow keys and changing opacity save only when the gesture ends. Reloading before “Saved locally” may lose the latest changes.

IndexedDB stores the full History journal, its current position and uploaded image data. Uploaded files are referenced by a content hash, so moving or editing a layer does not duplicate the file. A history snapshot, including any active provisional step, and its required assets are written together. “Saved locally” appears after the latest write succeeds.

After a successful journal write, localStorage receives a separate backup of the **current document only**. A valid IndexedDB journal takes priority. If the journal cannot be read or is missing while a valid backup exists, the editor remains usable in memory, shows an error and offers **Retry**; if a valid backup exists, **Restore backup** starts a new one-entry history from that document. An unreadable backup alone leaves IndexedDB usable. It is replaced on the next successful edit. Export JSON uses the current in-memory document even when saving fails. Older saved text layers are upgraded with height and rotation defaults on read; an untouched example automatically saved by an early build is replaced with a blank first document.

New text blocks are 40 px tall. Change Height or drag a corner to resize them. Editing text, width or typography leaves height unchanged. Overflow is clipped in the preview and the complete text remains editable. The container still clips content outside its 300 × 600 bounds.

Modern browsers use Web Locks to allow one saving tab per origin. A second tab displays a warning and cannot overwrite the journal or restore a backup. Close the first tab and select Retry in the second before making edits. Browsers without Web Locks should be used with one tab only.

## Limits

- This is a desktop layout with a 1080 px minimum width. On shorter viewports, the canvas area scrolls.
- Data stays in this browser and origin. It is not synchronized across devices; clearing browser storage removes saved history and uploads. Browser storage quotas or failures may prevent saving, with a visible warning.
- JSON export contains the current document and embedded uploaded images, not history. Import accepts a valid Template Editor `.json` document in the same format as export. File sizes are limited by available browser memory and storage. There is no downloadable HTML file. The live canvas itself uses ordinary HTML elements.
- External HTTP(S) images depend on the URL remaining available. For unsigned photos on `images.unsplash.com` and `plus.unsplash.com`, the preview requests up to 600 × 1200 px. The saved document and JSON export retain the original URL.
- The browser creates a temporary preview for large PNG, JPEG and WebP uploads within the same 600 × 1200 px bounds. Saved templates and JSON exports keep the original file. A resized preview shows a single frame of an animated file. Layer fade effects still play on the preview.
- Numeric fields display whole values. Linked image dimensions can retain fractional internal CSS/JSON values to preserve the exact aspect ratio.

The [specification](docs/specification.md), [architecture](docs/architecture.md), [acceptance results](docs/acceptance.md) and [post-acceptance changes](docs/change-request-2026-12-13.md) provide the detailed decisions and checks. GitHub Actions run formatting, type checking, unit tests and the production build on pushes to main and pull requests. Browser checks can be run locally with the command above.
