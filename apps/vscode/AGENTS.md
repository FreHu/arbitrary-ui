# apps/vscode

The VS Code extension `frehu.arbitrary-ui`: a preview panel (and an editor for sound, picture and markdown files) that shows the shared viewer (`packages/viewer`). Two bundles come out of it: the extension host (Node, `src/extension.ts`) and the webview that runs the viewer (`src/webview/main.ts`). They talk through the messages in `src/protocol.ts`. Open `package.json` first for what the extension contributes (commands, settings, menus, file patterns), then `src/extension.ts`. `README.md` is the Marketplace page: it is not a developer doc.

Running, building and the VSIX: [docs/development.md](../../docs/development.md). Product rules: [AGENTS.md](../../AGENTS.md).

## Where things are

- A new command, setting, menu item or file pattern
  - `package.json` declares it; the code that registers it is in `activate` in `src/extension.ts`.
  - Its words go in `package.nls.json` and the other `package.nls.*.json`, one key per `%key%`.
- What the host does
  - `src/extension.ts`: `Panel` (abstract: watching files, sending them, handling the webview's messages), `Following` (the one preview that follows the active file; also each custom-editor tab), `Comparison` (several files or a folder as one document).
  - Reading files and sidecars (hints, CSS, labels, schema), writing hints: the functions after the classes in the same file. A data file is decoded as the other hosts decode it (core's `decodeBytes`: BOM, UTF-8, else the likeliest encoding); sidecars as UTF-8.
  - A file's name and whether it exists: `src/files.ts` (`fileName`, `exists`), for `extension.ts` and `schema-command.ts`.
  - The `arbitraryUi.*` settings are read by `themeSetting`, `savesViewSetting`, `webMediaSetting`.
  - Restoring panels after a restart: `deserializeWebviewPanel` in `activate`, with `PanelState` and `isPanelState` in `src/protocol.ts`.
  - "Make JSON Schema from the Data": `src/schema-command.ts`.
- What the webview does
  - `src/webview/main.ts`: mounts the viewer, applies VS Code's theme and language, turns host messages into a `ViewerDoc` and the viewer's events into messages.
  - `src/webview/Toolbar.svelte`: the top line (view picker, display settings menu).
  - `src/webview/kept.ts`: the reader's picks, stored by the host in global state.
  - `src/webview/sources.ts`: where an Alt+clicked value of a comparison sits in its file.
  - `src/webview/webview.css`: the webview's stylesheet (imports `@arbitrary-ui/shipped/layout.css`).
- A new message between host and webview: `src/protocol.ts` (`ToWebview`, `ToHost`), handled in `Panel.receive` (host) and `main.ts` (webview).
- Security policy of the webview: `src/csp.ts`.
- What the build produces
  - `vite.host.config.ts` writes `build/extension.cjs` and `build/hints.schema.json` (what `*.hints.json` is validated against).
  - `vite.config.ts` writes `build/webview/`.
  - `.vscodeignore` decides what the VSIX holds.
- Words shown by the host (`vscode.l10n.t(...)`): `l10n/bundle.l10n*.json`, one bundle per language. Words inside the webview come from core's catalogs, as in every host.
- `CHANGELOG.md` here is the Marketplace changelog; `manifest.spec.ts` checks it has an entry for the `package.json` version.

## Rules here

- **The host build installs `@arbitrary-ui/shipped/install-core`, the webview `install`.** Specs keep the two plugin lists alike. A runes module the host reaches needs the Svelte plugin in `vite.host.config.ts`; `host-bundle.spec.ts` fails at load otherwise.
- **No `@arbitrary-ui/shipped/examples`** in `src/`: the webview is a single-file build (`product/eslint.config.js`).
- **Promises must be handled**: `showInformationMessage` and its siblings are exempt from `no-floating-promises`; anything else gets `await`, `.catch`, or `inBackground(...)` from `extension.ts`.
- **The webview fetches nothing**: `csp.spec.ts` fails on a remote source added to `src/csp.ts`. Images and sounds from HTTPS load only when the reader agrees (`arbitraryUi.loadWebMedia`).
- **`package.json` and the code must agree**: `manifest.spec.ts` holds commands, settings, menus, activation events, custom-editor patterns, `%key%` words in every `package.nls.*.json`, every `l10n.t` message in every bundle (same placeholders), `engines.vscode` against `@types/vscode`, the build output and the VSIX file list. A new command or setting fails it until each part is in place.
- **Languages**: one `package.nls.<lang>.json` and one `l10n/bundle.l10n.<lang>.json` per language the viewer's words come in.
- **Panel state read back after a restart may come from an older version**: a new `PanelState` kind or field needs its check in `PANEL_STATES` (`src/protocol.ts`).

## Testing

- Specs in `src/` are node specs: `npx vitest run --project vscode` (a file path narrows it). `host-bundle.spec.ts` builds the host with Vite, so it takes longest.
- No browser specs live here; the webview's rendering is covered by the viewer's.
- `ui-tests/*.uitest.ts` drive a real VS Code with Playwright (`node:test`, one file per area: a data file's preview, compare, editing, markdown, schema, sound, web media, language). Take the browser lock from the parent `AGENTS.md` when running them.
  - All: `npm run test:ui:vscode` (builds first).
  - One: after `npm run build:vscode`, from `apps/vscode`, `npm run test:ui:run -- --test-name-pattern="Alt+click" "ui-tests/*.uitest.ts"`. Flags go before the files: `node --test` ignores what follows them.
  - Every run prints each test's time and the total, and appends them to `.vscode-test/ui-test-timings.jsonl` (`ui-tests/timings.ts`). Run them through `test:ui:run`, not bare `node --test`, so the times are kept; say the before and after when a change is meant to make them faster.
  - `web-media.uitest.ts` needs the network.
- `ui-tests/harness.ts` starts a pinned VS Code with a fresh profile and the extension from `build/`, on a folder of copies of the examples (`example('01-tables')`, `musicExample`), of `ui-tests/fixtures/` (`fixture('markdown-folder')`) and of the files a test writes.
  - Most tests share one VS Code per file: `session(name, opts)` called in a `describe` starts it before the first test and closes it after the last; each test runs its body through `session.run(testName, body)`. Between tests the window is reset (editors closed, unsaved ones dropped, notifications cleared, the Explorer folded); files, settings and what the extension keeps (the view, rows per page) carry over, so a session's tests are ordered read-only first, and a test that relies on an earlier one's state says so in a comment. Give a new test's files names no other test of the session uses.
  - `withVSCode(name, opts, body)` gives a test a VS Code of its own: for other profile settings or a display language (`language.uitest.ts`).
  - Helpers: `openFile`, `runCommand`, `explorerMenu`, `pickContextMenu`, `openWithArbitraryUi`, `closeAllEditors`, `clickOpenPreview`, `preview(page)` (the webview's frame), `previewText`, `previewShows`, `headings`, `selectsLineWith`, `cursorStatus`, `activeTab`.
- `ui-tests/markdown-links-walkthrough.ts` is no test: it clicks every link of the markdown trial folder's `docs/links.md` and screenshots each (`node ui-tests/markdown-links-walkthrough.ts` after a build).
