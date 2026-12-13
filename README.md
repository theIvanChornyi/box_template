# HTML Template Editor

Build a **300 × 600 px HTML banner** in the browser. Place text and images, adjust their appearance, and replay image fades directly on the banner. The editor renders ordinary HTML elements and saves your work in the current browser. **Export JSON** downloads an editable template. Standalone HTML export is unavailable.

[Quick start](#quick-start) · [Editor features](#editor-features) · [Keyboard controls](#keyboard-controls) · [Architecture](#architecture) · [Saving and recovery](#saving-and-recovery) · [Checks and build](#checks-and-build) · [How to use the editor](#how-to-use-the-editor)

## Quick start

Use Node.js **26.x** or **24.x from 24.15.0** with npm. The repository pins Node.js [26.12.1](.node-version) and pnpm [11.25.0](package.json). The commands below use `npx` to run that pnpm version. No global Angular CLI, backend, API keys or environment file are required.

If you need a working copy, clone the repository with an account that has access.

```sh
git clone https://github.com/theIvanChornyi/box_template.git
cd box_template
```

From the project root, install the locked dependencies and start the development server.

```sh
npx --yes pnpm@11.25.0 install --frozen-lockfile
npx --yes pnpm@11.25.0 dev
```

Open <http://127.0.0.1:4200/> in a desktop browser. The layout has a minimum width of 1080 px. Use a window wider than 1180 px to see the save indicator. A new browser profile starts with an empty banner. Returning to the same address restores the saved document and history.

<details>
<summary>Optional setup with Make</summary>

Run `make run` from the project root to install dependencies and start the same server. The [Makefile](Makefile) uses the pinned pnpm version through `npx`.

- On macOS, run `xcode-select --install` to install the [Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools/).
- On Ubuntu or Debian, run `sudo apt update` and `sudo apt install make`.
- On Fedora, run `sudo dnf install make`.
- On Windows, use the quick start directly in PowerShell or install Node.js and Make inside [WSL with Ubuntu](https://learn.microsoft.com/en-us/windows/wsl/install) and run the project there.

</details>

## Editor features

The center banner is the live preview. **Layers** and **History** are on the left. **Properties** on the right follows the selected layer. Each panel scrolls independently and keeps its heading visible. Selecting a layer or history step brings its row into view.

### Layers and positioning

- The toolbar buttons **Add image** and **Add text** place a new layer in front at **X = 20, Y = 20** and focus its primary field. You can add multiple layers of either type. New layers can cover earlier ones.
- **Select** one layer by clicking it on the banner or choosing its name in **Layers**. The top row is the frontmost layer. Select covered or off-banner layers from the list and adjust **X** and **Y** to bring them back. Clicking empty space inside the banner clears the selection. Clicking outside keeps it.
- **Reorder** by dragging the dotted handle above or below another row, or use **↑** and **↓** to move one place. The eye button hides or shows a layer. Hidden layers remain editable in **Properties** and stay in history and exports.
- **Delete** a specific row with **×**, or remove the selected layer with **Delete layer** in **Properties** or the `Delete` key.
- **Move** by dragging or entering coordinates. X increases to the right and Y downward from the banner's top-left corner. Negative positions are allowed. The banner clips anything outside its bounds.
- **Snap** a layer's outer edges or center to the matching banner edges or center within 4 px. Pink guides show the active axes. Hold `Alt` / `Option` while dragging for free movement.
- **Resize** with any corner handle or set **Width** and **Height** to at least 1 px. **Rotate** with the round handle above the selection or enter −360° to 360°. Rotation is about the layer center. X and Y refer to the unrotated box.

### Text

| Control                           | Behavior                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Text**                          | Type multiple lines. The initial `New text` is selected for replacement. Spaces and line breaks are preserved. Long words wrap within the block.                          |
| **Width** and **Height**          | The initial block is 240 × 40 px. Changing the text, width or font leaves the height fixed. Increase **Height** to reveal clipped lines. The field retains the full text. |
| **Font family** and **Font size** | Choose Arial, Georgia, Times New Roman, Courier New or Verdana. Sizes range from 8 to 120 px. New text uses Arial at 24 px.                                               |
| **Text style**                    | Toggle bold and italic independently. Choose underline or strikethrough. Press the active decoration again to remove it.                                                  |
| **Color** and **Alignment**       | Choose a color with the picker and read its hex value alongside it. Align text left, center or right within the block. Defaults are `#111111` and left alignment.         |

### Images and animation

| Control                                | Behavior                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Image URL** and **Load URL**         | Enter an absolute HTTP or HTTPS image URL. Press `Enter` or click **Load URL** to replace the 160 × 120 px placeholder or the current image. A failed load leaves the previous source in place.                                                                                                          |
| **Upload image**                       | Choose a local PNG, JPEG or WebP. The browser reads the file as a data URL. The exported template embeds the original file data.                                                                                                                                                                         |
| **Keep aspect ratio**                  | Enabled by default. Resizing either dimension updates the other. Re-enabling the lock preserves the current proportions. Replacing a locked image uses the new source's aspect ratio at the current width, subject to the 1 px minimum. With the lock off, the image stretches to fill the existing box. |
| **Opacity**                            | Adjust from 0% to 100% in 1% steps. The initial value is 100%.                                                                                                                                                                                                                                           |
| **Effect**, **Duration** and **Delay** | Choose **Fade in** to animate from transparent to the chosen opacity. Duration and delay accept whole milliseconds from zero, initially 800 and 0. **None** disables the timing fields and retains their values.                                                                                         |
| **Replay**                             | Changing fade settings restarts that image's effect. **Replay** beside **Live preview** restarts all visible fades together, each with its own delay. It becomes available when at least one visible image has **Fade in** enabled.                                                                      |

### History and files

The **Undo** and **Redo** buttons and the rows in **History** let you revisit up to 200 stored states. The check mark identifies the current step. A new edit from an earlier step replaces all later steps. Selection and animation replay leave history unchanged.

**Export JSON** downloads the current document as `template.json`, including hidden layers, original uploads and external image URLs. History, selection and playback stay in the editor. External images still require a working URL. Use uploads for a portable copy.

**Import JSON** opens a valid Template Editor `.json` file. **New blank** starts with an empty banner. Both actions ask for confirmation when replacing existing work and start a fresh history. **Export a copy first** if you want to keep the current document. A failed import displays an error and leaves the document intact.

## Keyboard controls

**Focus determines what the keys do.** After adding a layer, focus moves to **Text** or **Image URL**. To control the layer from the keyboard, use `Tab` or `Shift+Tab` to focus its name in **Layers**, then press `Enter`. You can also click the layer on the banner.

| Keys                   | Where                                                             | Action                                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Tab` / `Shift+Tab`    | Throughout the editor                                             | Move focus forward or backward through enabled controls and scrollable panels. A blue outline marks keyboard focus.                                     |
| `Enter` / `Space`      | Focused button                                                    | Activate a toolbar action, select a layer, jump to a history step or use a row action. Focus **Move up** or **Move down** to reorder without dragging.  |
| `Space`                | **Keep aspect ratio**                                             | Toggle the checkbox.                                                                                                                                    |
| `Ctrl+Z` / `⌘Z`        | Outside editable controls                                         | Undo one change.                                                                                                                                        |
| `Ctrl+Shift+Z` / `⇧⌘Z` | Outside editable controls                                         | Redo one change.                                                                                                                                        |
| `←` `↑` `↓` `→`        | Layer selected, outside editable controls                         | Move 1 px per key event without modifiers. Holding one direction creates a single history step. Releasing the key or changing direction ends that step. |
| `Delete`               | Layer selected, outside editable controls                         | Delete the selected layer. Use forward delete (`Fn+Delete` on compact Mac keyboards).                                                                   |
| `↑` / `↓`              | Numeric field                                                     | Increase or decrease by one unit within the allowed range, like the field's ▲ and ▼ buttons.                                                            |
| `Enter`                | Numeric field                                                     | Finish editing. A valid value is committed. An invalid value reverts to its original value. Moving focus away does the same.                            |
| `Enter`                | **Image URL** or **Text**                                         | Load the URL in the image field or insert a line break in the text field.                                                                               |
| `Esc`                  | Numeric field or active move, resize or rotation with the pointer | Cancel that edit and restore the original values.                                                                                                       |
| `Esc`                  | Otherwise                                                         | Clear the layer selection.                                                                                                                              |
| `Alt` / `Option`       | While dragging a layer on the banner                              | Suspend snapping. Release to reapply it.                                                                                                                |

Inputs, text areas, dropdowns and editable content keep their native editing shortcuts. For example, arrows adjust the opacity slider and `Delete` edits text. When a scrollable panel itself has focus, arrows scroll the panel. During input method composition, the editor skips document shortcuts.

## Architecture

The application uses Angular 22 and strict TypeScript. The [lockfile](pnpm-lock.yaml) resolves Angular core 22.3.3 and TypeScript 6.0.3. [main.ts](src/main.ts) bootstraps the standalone [App](src/app/app.ts) component, which renders one [Editor](src/app/editor/editor.ts). Each editor provides its own `EditorStore`, `ImageSource` and `HistoryPersistence` instances.

### Code map

| Source                                                                                                   | Responsibility                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Editor](src/app/editor/editor.ts) and [layout](src/app/editor/editor.html)                              | Compose the toolbar, panels and preview. Handle shortcuts, layer sorting, focus and document replacement.                                                       |
| [EditorStore](src/app/editor/editor-store.ts)                                                            | Own the in-memory history, current position, active edit and selected layer ID. Expose the current template and derived views through Angular signals.          |
| [Model](src/app/editor/model/)                                                                           | Define the document types, defaults, validation, immutable layer operations, rotation, resizing and snapping. These functions work independently of the DOM.    |
| [Properties](src/app/editor/properties/)                                                                 | `TextProperties` and `ImageProperties` translate form events into typed edits. `NumberField` manages numeric input and validation.                              |
| [TemplateStage](src/app/editor/ui/template-stage.ts) and [markup](src/app/editor/ui/template-stage.html) | Render visible layers, handle pointer capture and draw the selection frame, handles and guides. [ImageFade](src/app/editor/ui/image-fade.ts) controls playback. |
| [Images](src/app/editor/images/)                                                                         | `ImageSource` coordinates asynchronous replacements. `IMAGE_LOADER` reads and decodes sources. `PreviewImage` creates display-sized renditions.                 |
| [Persistence](src/app/editor/persistence/)                                                               | `HistoryPersistence` schedules saves and recovery. The repository stores history and assets. The backup and JSON helpers read and write individual documents.   |

### Document and edit lifecycle

[TemplateState](src/app/editor/model/template-state.ts) is the serializable document. A blank export has this shape.

```json
{
  "schemaVersion": 1,
  "container": { "width": 300, "height": 600 },
  "components": []
}
```

Each component has a unique `id`, a `type` of `image` or `text`, visibility, position, size and rotation. The type determines which additional properties are valid. Components are stored **back to front**. The DOM follows array order, so the final component paints on top. The **Layers** panel reverses the array for display.

1. A field, pointer gesture or keyboard action sends a command to `EditorStore`. [Layer operations](src/app/editor/model/layer-operations.ts) validate changes and return a new state, reusing untouched layers.
2. The computed `template()` signal reads the active edit when present, otherwise the current history entry. The preview and panels read the same state. The selected layer ID keeps the selection stable across reordering and history navigation while that layer exists.
3. A continuous edit starts with `beginEdit()`. Each valid update appears immediately. `commitEdit()` records a single changed snapshot for the whole field edit, drag, resize, rotation, slider gesture or held arrow key. Cancellation and unchanged results add no step.
4. Undo, Redo and history jumps move the position in the same list. Reopening the page restores the position and any remaining Redo steps. Selection starts empty.

Numeric fields keep raw input locally so a user can type a sign before the digits. Only safe whole numbers in range update the preview. An invalid draft shows an error and restores the values from the start of the edit, including linked dimensions. Fields display rounded values. Rotation gestures and proportional resizing can retain fractions in the document.

### Rendering and image handling

The banner is a fixed, relatively positioned `div` with `overflow: hidden`. Each visible layer becomes one absolutely positioned `img` or `div`, tracked by ID. Text uses `textContent` and CSS wrapping. The selection frame and guides sit in a separate overlay outside the banner content. [Corner resizing](src/app/editor/model/image-geometry.ts) transforms pointer movement into the layer's local axes to keep the opposite corner fixed. [Snapping](src/app/editor/model/snapping.ts) uses the outer bounds after rotation.

Image requests belong to a layer ID and document revision. The editor discards pending results when you replace the same source again, delete the layer or navigate history. A successful load waits for an active edit to finish before applying the source and dimensions together. The image load timeout is 15 seconds.

Large uploads use a temporary preview scaled to fit 600 × 1200 px. A resized animated upload displays a single frame. Unsigned URLs on `images.unsplash.com` and `plus.unsplash.com` request a preview within the same bounds. The document keeps the original source. The Web Animations API runs each fade from zero to the layer opacity. Changing opacity updates the keyframes without restarting the animation.

## Saving and recovery

Local saves belong to **one browser profile and origin**. Switching between `localhost` and `127.0.0.1`, changing the port or using a different browser opens separate storage. Clearing site data removes local work. Use JSON to move a document between devices.

- **Timing.** A valid text or numeric edit saves after 300 ms of inactivity or on commit, whichever comes first. Committing an unchanged saved draft reuses its snapshot. Pointer gestures, arrow moves and opacity adjustments save when the gesture ends. Writes run in sequence, keeping only the latest pending snapshot.
- **IndexedDB.** The `html-template-editor-history` database stores the history and position in `journal`. The `assets` store holds each distinct image data URL once, keyed by SHA-256. A transaction updates the journal and assets together, removing images only after the last history reference disappears. Navigating unchanged history only updates the journal position.
- **Backup.** After a successful journal write, the editor attempts to copy the current document to `localStorage` under `html-template-editor:v1`. A valid journal takes priority. Backup failure alone leaves the journal usable. Browser storage limits can affect either copy.
- **Validation.** Restore and import check the schema version, container dimensions, layer IDs, property types and ranges. Older layers default to visible and older text blocks default to 40 px height and 0° rotation when those fields are missing. The untouched starter example from early builds migrates to a blank document.

| What you see                                | What to do                                                                                                                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Saving…**                                 | Wait for **Saved locally** before closing or reloading. The latest changes may still be in memory.                                                                                                          |
| **Changes not saved**                       | Export JSON to keep the current in-memory document. Resolve the storage issue and select **Retry** to write again.                                                                                          |
| **History unavailable · changes not saved** | Select **Retry** before editing to retry loading the journal. If a valid copy exists, **Restore backup** replaces the history with that document. **Saved document · history reset** confirms the recovery. |
| Another tab has the document open           | Close the first tab and select **Retry** in the second before editing. Web Locks allow one saving tab per origin. Use one tab at a time in browsers without Web Locks.                                      |

If you already edited while history was unavailable, export your work before reloading. The editor blocks recovery over those changes to avoid discarding them.

## Checks and build

Run these scripts from the project root after installation. If pnpm is unavailable globally, replace `pnpm` with `npx --yes pnpm@11.25.0`.

| Command                             | Result                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` / `pnpm format` | Check formatting or apply Prettier changes.                                                                                                              |
| `pnpm typecheck`                    | Check application TypeScript without emitting files.                                                                                                     |
| `pnpm test:ci` / `pnpm test`        | Run the Vitest suite once or in watch mode. Tests cover model rules, components, keyboard handling, animation, history, persistence and JSON validation. |
| `pnpm build`                        | Create the production build in `dist/template-editor/browser/`.                                                                                          |
| `pnpm watch`                        | Rebuild the development bundle on file changes.                                                                                                          |

`make check` installs dependencies and runs formatting checks, type checking and Vitest. `make build` installs dependencies and produces the production build. [GitHub Actions](.github/workflows/ci.yml) runs these checks and the build on pull requests and pushes to `main`.

### Browser tests

```sh
npx --yes pnpm@11.25.0 exec playwright install chromium
npx --yes pnpm@11.25.0 test:e2e
```

[Playwright](playwright.config.ts) starts a separate server at `http://127.0.0.1:48632`. To use installed Google Chrome on macOS or Linux, run `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`. The [browser suite](e2e/editor.e2e.ts) checks keyboard input, clipping, scrolling, rotation, animation timing, upload previews, save frequency, reload, recovery, tab ownership and JSON round trips.

For project background, see the [specification](docs/specification.md), [architecture notes](docs/architecture.md), [acceptance plan](docs/plan.md), [acceptance results](docs/acceptance.md) and [later changes](docs/change-request-2026-12-13.md). These documents record earlier milestones.

## How to use the editor

Build a coastal travel banner with the [included illustration](public/images/amalfi.svg). This walkthrough assumes the default development server.

1. **Start with a blank banner.** Open <http://127.0.0.1:4200/>. If a document is already open, use **Export JSON** to keep a copy before choosing **New blank**. Starting over clears its history.
2. **Load the artwork.** Choose **Add image**, paste `http://127.0.0.1:4200/images/amalfi.svg` into **Image URL** and press `Enter`. Wait for the coastline to appear. Leave **Keep aspect ratio** checked. Set **X** and **Y** to `0` and **Width** to `300`. The height should become `384`.
3. **Animate the image.** Scroll down in **Properties**. Choose **Fade in**, set **Duration** to `800` ms and **Delay** to `200` ms. Click **Replay** below the banner to check the timing.
4. **Add the headline.** Click **Add text** in the toolbar. Once the **Text** field has focus, type `Amalfi` over the selected default text. Set **X** to `24`, **Y** to `400`, **Width** to `252` and **Height** to `64`. Choose **Georgia**, set **Font size** to `52` and enable **Bold**.
5. **Add a subtitle.** Click **Add text** in the toolbar again and type `A guide to the coast`. Set **X** to `24`, **Y** to `478` and **Font size** to `22`. Press `Enter` to finish the numeric edit. The subtitle should appear below the headline.
6. **Try keyboard editing.** Select the subtitle's name in **Layers**. Hold `→` to move it, release the key and press `Ctrl+Z` or `⌘Z` once to return it to its original position. Use **Redo** or click a **History** row to compare positions.
7. **Save and reopen.** Check the final position of the subtitle, wait for **Saved locally** and reload to check that the banner and history return. Click **Export JSON** to download `template.json`. To start a new history from that file, choose **Import JSON**, select the file and confirm replacement. The demo artwork uses a local URL, so keep the development server available when reopening this example.
