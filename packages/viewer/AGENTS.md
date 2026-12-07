# packages/viewer

## Rules & gotchas

- **`document/` is the document layer every host shows a document through**: `Viewer.svelte` (VS Code, the tag), the web app's page and the Chrome extension.
  - `read.ts`: reading the text, with the last good read kept until another document opens (`DocumentReader`, pure, so a `$derived` may call it; `DocumentState` wraps it as state for a host that reads when it chooses).
  - `DocumentBars.svelte` (why it doesn't read, CSV warnings, the framing note, the host's notices, PartBar, Save view and saving at once), `DocumentBody.svelte` (faded while broken, Discard, empty, Alt+click), `DocumentViews.svelte` (preview, outline or structure).
  - `view-choices.svelte.ts`: what the reader chose in the view, by path and option (`ViewChoices`), one per document, held by `ViewEdits`. It gives the options as shown (Preview's `settings.auiOptions`) and the edits Save view writes. A view reads its options there and sets a choice through `settings.choices`; it keeps no choice of its own. A choice the files' options come to say (Save view wrote it) is forgotten, so the aui file is the source again. A grouped table's or a pivot's choices, and those of a table opened in one of its cells, go in a scope of their own, never saved.
  - A host adds its own through their props and snippets; it doesn't copy them.

- **A table's state is built apart from drawing it**: `render/table/table-state.svelte.ts` (`TableState`) makes its columns (`ColumnModel`) and the rows it shows (`RowView`) from its rows, options, format and the reader's choices. TableView draws one; `report.ts` reads one for the CLI's `report`; a Node spec builds one with `settingsApart` (`table-state.spec.ts`). It starts no effect: whatever draws it lets it go (`RowView.dispose`).
- `HiddenText.svelte` exports a `hiddenText` snippet rather than a component (a component per table cell cost ~20 µs).
- `lazy.ts` / `Lazy.svelte`: create once per file in `<script module>`, wait in specs with `expect.poll`, and never wrap a component that uses `bind:`.
- `copyText`, `copyFormats`, and `copyImage` (`render/clipboard.ts`) are the only promise-returning calls ESLint exempts from `no-floating-promises`.
- Inline workers (`search.worker.ts`, `select.worker.ts`, `validate.worker.ts`) are bundled into every host's single-file build — keep `select-work.ts` free of UI imports.
- Links from user data never target app routes — those components disable `svelte/no-navigation-without-resolve` with an explanatory comment.

## Testing

- Key helpers:
  - `render/table-testing.ts`: `show(value, auiOptions, format, more?)` (1400×1000 window, polls for `.au-table`), `showMarkdown`, `withPlugin`, `openHeadingMenu`, `closeMenu`, `settled`, `fromMore`.
  - `render/render-once.svelte.ts` (`renderOnce` + `renderView` so per-test cleanup preserves the shared render).
  - `render/keyboard-testing.ts` (`tabTo`, `focused`), `render/clipboard-testing.ts`, `render/schema-check-testing.svelte.ts` (`proxied`), and `render/*Testing.svelte`.
- Snapshots live in `render/__snapshots__/`.
