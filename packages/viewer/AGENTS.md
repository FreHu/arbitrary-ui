# packages/viewer

## Rules & gotchas

- **`document/` is the shared document layer** used by `Viewer.svelte` (VS Code, `<arbitrary-ui>`), the web app, and the Chrome extension:
  - `read.ts`: `DocumentReader` (pure, safe in `$derived`, keeps last good read until another document opens) and `DocumentState` (state wrapper).
  - `DocumentBars.svelte` (read errors, CSV warnings, token and framing notes, host notices, `PartBar`, Save view and auto-save), `DocumentBody.svelte` (faded while broken, Discard, empty, Alt+click), `DocumentViews.svelte` (preview, outline, structure).
  - `view-choices.svelte.ts`: `ViewChoices` per document in `ViewEdits` drives `settings.auiOptions` and Save view edits. Views set choices via `settings.choices` (never local state); choices matching saved options are cleared. Grouped tables, pivots, and nested cell tables use isolated, unsaved scopes.
  - Hosts extend via props and snippets rather than copying.

- **`preview-page/` is the page of a host that shows one file in a frame of its own** (VS Code's preview, Orca's editor, DeepSeek Harness's tab): the toolbar (`toolbar.ts`; Export on it, `ExportTool.svelte`, where the host gives `exports`), the reader's settings it keeps (`kept.ts`; nothing is saved after a failed read), and what a file and the files beside it show as (`doc-shown.ts`). Its stylesheet is `shipped/src/preview-page.css`; `doc-shown`'s specs are in `shipped`, which has every plugin.
- **`export/export-document.ts` is the one way a document goes out** (a page, a zip, a copy with the added columns): the masks, what is refused and what is said are decided there. A host gives it a `DocumentToExport`, the page's code and, where it saves its own way, a saver (`useSaver`, `render/download.ts`). `refusesExport` comes first: nothing is saved while the document, a file compared or an aui file doesn't read. `document/to-export.ts` makes that document of what `Viewer.svelte` shows, from `ViewerDoc.files` and `original`, which `docShown` fills.
- **An exported page says what is wrong with its files** (core `file-warnings.ts`): a host hands `exportParts` what reading told (`PageSource.read`), and `export/page-warnings.ts` words it under the masks. A new kind of warning gets a file in `shipped/src/warning-samples-testing.ts`. What breaks a schema is counted as the page is made, on the value exported (`checkOnce`, `EmbeddedRead.checked`), never taken from the preview's check, which may be of an older text.
- **`TableState` (`render/table/table-state.svelte.ts`)**: builds `ColumnModel` and `RowView` without rendering (used by `TableView`, CLI `report.ts`, and Node specs via `settingsApart` in `table-state.spec.ts`). Starts no effect; callers must call `RowView.dispose`.
- **Changing a value in place** is decided in one place for cells, cards, object fields and list items: `changeOf` (`render/value-field.ts`) refuses with words, flips a yes or no, or opens a field; `Clicks.starts` (`render/table/clicks.ts`) says which click asks for it; `followValue` (`render/field-edits.svelte.ts`) keeps an open field on its value when the text changes. `FieldEdits` uses them outside tables, `CellEditing` (`render/table/cell-editing.svelte.ts`) in one.
- **A field that keeps what is typed until it is left** notes itself with `noteField` (`render/open-fields.ts`), so a host can ask before the page or the document goes. Where the host's document is the reader's draft (`ViewerDoc.asTyped`, VS Code's Open With… tab), `AsTyped` (`render/as-typed.ts`) writes what is typed into it at each pause, and each write takes the place of the one before, so a field is one undo step. The host shows no new text until the field is done.
- **Nothing writes the document while Edit is off.** `settings.edit` is there only while it is on, so a control finds nothing to write with; `settings.canEdit` says the document could be changed, for a hint. Every change goes through `ValueEdits` (`document/value-edits.svelte.ts`), which refuses too. A new way in: `document/edit-gate-testing.ts` walks over the page and finds it; a new method of `ValueEditing` is listed in `value-edits.spec.ts`.
- **A field open on the document registers with it** (`ValueEditing.opened`), so another opens through `whenFree` (`render/when-free.ts`), and Edit goes off, only once its text is written.
- **A markdown list open for editing** (`render/markdown/`): `list-text.ts` reads the lists line by line, `list-keys.ts` and `list-paste.ts` hold what each key does as pure functions from text and selection to those after (a new one gets rows in `list-keys.spec.ts`), and `live-markdown.ts` binds them. Ctrl+B, Ctrl+I and Ctrl+K are `markdown-marks.ts`, the same way (rows in `markdown-marks.spec.ts`). `list-drawing.ts` draws marks where the page has them: the two insets in `hooks.css` are shared, and `list-drawing.svelte.spec.ts` fails where a word moves as a list opens.
- **A key handler that reads Enter or Esc, or Tab or the arrows in a field, asks `composing(e)` first** (`render/typing.ts`): while an input method composes a word, those keys are its own. A popup or panel around a field asks too, as the key reaches it next. `scripts/repo/composing-keys.spec.ts` lists the files excused, each with why.
- **Nothing closes or moves a popup on a bare `resize`**: a phone's keyboard sends one and leaves the window as it was. `render/viewport.ts` has `onWindowResize`, and what follows the visible area above the keyboard. A popup with a field stays through a turn, a resize and a window switch (`floating.ts`); one that would lose typed text on a press outside gives `onleave`. A spec of what a finger's screen shows starts with `touchScreen()` (`render/touch-testing.ts`).
- **A popup is placed by `popupPlace`** (`render/popup-place.ts`, arithmetic with a Node spec): a menu through `openFloating`, a field’s list of options through `followField` (`floating.ts`), which opens it below or above the field, keeps it there as anything scrolls and closes it once the field leaves the view.
- **What a find or a jump shows is scrolled to with `bringIntoView`** (`render/bring-into-view.ts`), not `scrollIntoView`: under a finger's keyboard that one takes the field the reader types in off the screen. `keyboardShows()` (`render/touch-testing.ts`) stands in for the keyboard in a spec.
- `HiddenText.svelte` exports a `hiddenText` snippet rather than a component (a component per table cell cost ~20 µs).
- `render/async-value.svelte.ts`: `new AsyncValue(() => work or undefined, { dispose, keep, report })` in a component.
  - `start` runs in an effect: what it reads before its first `await` loads it again. Read what shouldn't through `untrack`.
  - `dispose` frees each value no longer shown (`ImageBitmap.close`, `URL.revokeObjectURL`). A failure is said as `inBackground` does.
  - `current` empties when the inputs change; `keep` holds the last value until the next arrives.
  - `report: false` where the component shows `error` itself (a thumbnail that couldn't be decoded, `FileBeside.failed`).
  - Doesn't fit work whose result is drawn and freed at once (a video frame onto a canvas) or that caches by its own result (`ImageCompare`).
- `lazy.ts` / `Lazy.svelte`: create once per file in `<script module>`, wait in specs with `expect.poll`, and never wrap a component that uses `bind:`.
- `copyText`, `copyFormats`, and `copyImage` (`render/clipboard.ts`) are the only promise-returning calls ESLint exempts from `no-floating-promises`.
- Inline workers (`search.worker.ts`, `select.worker.ts`, `validate.worker.ts`) are bundled into every host's single-file build — keep `select-work.ts` free of UI imports.
- Links from user data never target app routes — those components disable `svelte/no-navigation-without-resolve` with an explanatory comment.

## Testing

- Key helpers:
  - `render/table-testing.ts`: `show(value, auiOptions, format, more?)` (1400×1000 window, polls for `.au-table`), `showMarkdown`, `withPlugin`, `openHeadingMenu`, `rightClick`, `closeMenu`, `downloadChoices`, `settled`, `fromMore`.
  - `render/render-once.svelte.ts` (`renderOnce` + `renderView` so per-test cleanup preserves the shared render).
  - `render/keyboard-testing.ts` (`tabTo`, `focused`), `render/clipboard-testing.ts`, `render/schema-check-testing.svelte.ts` (`proxied`), and `render/*Testing.svelte`.
- Snapshots live in `render/__snapshots__/`.
