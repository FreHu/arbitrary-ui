# apps/vscode

VS Code extension `frehu.arbitrary-ui`: preview panel (+ editor for sound, picture, markdown files) showing shared viewer (`packages/viewer`).

- two bundles: extension host (Node, `src/extension.ts`) + webview running viewer (`src/webview/main.ts`). They talk through messages in `src/protocol.ts`.
- read `package.json` first for what extension contributes (commands, settings, menus, file patterns), then `src/extension.ts`.
- `README.md` = Marketplace page, not a developer doc.

running, building, VSIX: [docs/development.md](../../docs/development.md). product rules: [AGENTS.md](../../AGENTS.md).

## Where things are

- New command, setting, menu item or file pattern
  - `package.json` declares it. Code registering it: `activate` in `src/extension.ts`.
  - the menus' `resourceFilename` patterns list the data extensions of core's `infer/file-names.ts`: one added there gets added here.
  - its words go in `package.nls.json` + other `package.nls.*.json`, one key per `%key%`.
- What host does
  - `src/extension.ts`:
    - `Panel` (abstract: watching files, sending them, handling webview's messages)
    - `Following` (the one preview that follows active file; also each custom-editor tab)
    - `Comparison` (several files or a folder as one document)
  - reading files + sidecars (aui file, folders' `aui.json`, CSS, schema), writing the aui file: functions after the classes in same file.
    - data file decoded as other hosts decode it (core's `decodeBytes`: BOM, UTF-8, else likeliest encoding). sidecars as UTF-8.
  - file's name + whether it exists: `src/files.ts` (`fileName`, `exists`), for `extension.ts` + `schema-command.ts`.
  - `arbitraryUi.*` settings read by `themeSetting`, `savesViewSetting`, `webMediaSetting`.
  - the license badge in the status bar while a preview is open, and `arbitraryUi.licenseKey` checked in the host: `src/license.ts` (`LicenseBadge`).
  - restoring panels after restart: `deserializeWebviewPanel` in `activate`, with `PanelState` + `isPanelState` in `src/protocol.ts`.
  - "Make JSON Schema from the Data": `src/schema-command.ts`.
- What webview does
  - `src/webview/main.ts`: mounts viewer, applies VS Code's theme + language, turns host messages into `ViewerDoc` + viewer's events into messages.
  - `src/webview/Toolbar.svelte`: top line (view picker, display settings menu).
  - `src/webview/kept.ts`: reader's picks, stored by host in global state.
  - `src/webview/sources.ts`: where an Alt+clicked value of a comparison sits in its file.
  - `src/webview/webview.css`: webview's stylesheet (imports `@arbitrary-ui/shipped/layout.css`).
- New message between host + webview: `src/protocol.ts` (`ToWebview`, `ToHost`), handled in `Panel.receive` (host) + `main.ts` (webview).
- Webview's security policy: `src/csp.ts`.
- What build produces
  - `vite.host.config.ts` writes `build/extension.cjs` + `build/aui.schema.json` (what `*.aui.json` and a folder's `aui.json` are validated against).
  - `vite.config.ts` writes `build/webview/`.
  - `.vscodeignore` decides what VSIX holds.
- Words shown by host (`vscode.l10n.t(...)`): `l10n/bundle.l10n*.json`, one bundle per language. Words inside webview come from core's catalogs, as in every host.
- Marketplace changelog + license = root `CHANGELOG.md` + `LICENSE.md`. `license` field is the SPDX expression.
- **Published as `frehu.arbitrary-ui`**, while the workspace package is `arbitrary-ui-vscode` (the CLI's npm package holds `arbitrary-ui`). `scripts/package-vscode.ts` (`npm run package:vscode`) packs a staged copy with the published name, the root's changelog and license. The ID is permanent on the stores. Dev runs (F5, UI tests) load the build as `frehu.arbitrary-ui-vscode`.

## Rules here

- **Host build installs `@arbitrary-ui/shipped/install-core`, webview `install`.** Specs keep the two plugin lists alike. Runes module host reaches needs Svelte plugin in `vite.host.config.ts` (`appPlugins({ icons: false, server: true })` gives it); `host-bundle.spec.ts` fails at load otherwise.
- **No `@arbitrary-ui/shipped/examples`** in `src/` - webview is a single-file build ([shipped's rule](../../packages/shipped/AGENTS.md#rules-here)).
- **Promises must be handled**: `showInformationMessage` + siblings exempt from `no-floating-promises`; anything else gets `await`, `.catch`, or `inBackground(...)` from `extension.ts`.
- **Webview fetches nothing**: `csp.spec.ts` fails on remote source added to `src/csp.ts`. Images + sounds from HTTPS load only when reader agrees (`arbitraryUi.loadWebMedia`).
- **`package.json` + code must agree**: `manifest.spec.ts` holds:
  - commands, settings, menus, activation events, custom-editor patterns
  - `%key%` words in every `package.nls.*.json`
  - every `l10n.t` message in every bundle (same placeholders)
  - `engines.vscode` against `@types/vscode`
  - build output + VSIX file list
  - new command or setting fails it until each part is in place.
- **Languages**: one `package.nls.<lang>.json` + one `l10n/bundle.l10n.<lang>.json` per language viewer's words come in.
- **Panel state read back after restart may come from older version**: new `PanelState` kind or field needs its check in `PANEL_STATES` (`src/protocol.ts`).

## Testing

- Specs in `src/` = node specs: `npx vitest run --project vscode` (file path narrows it). `host-bundle.spec.ts` builds host with Vite -> takes longest.
- No browser specs here - webview's rendering covered by viewer's.
- `ui-tests/*.uitest.ts` drive real VS Code with Playwright (`node:test`, one file per area: data file's preview, compare, editing, markdown, schema, sound, web media, language).
  - All: `npm run test:vscode` (builds first). one file at a time (`--test-concurrency=1`) - each session is its own VS Code window.
  - every session recorded to `screenshots/vscode-ui-tests/<session>.webm` (bar shows test + step); failing test also leaves `<test>.failed.png`.
  - One: after `npm run build:vscode`, from `apps/vscode`, `npm run test:ui:run -- --test-name-pattern="Alt+click" "ui-tests/*.uitest.ts"`. Flags go before files - `node --test` ignores what follows them. its session starts for it alone.
  - every run prints each test's time + total, appends them to `.vscode-test/ui-test-timings.jsonl` (`ui-tests/timings.ts`).
    - run through `test:ui:run`, not bare `node --test`, so times are kept.
    - say before + after when a change is meant to make them faster.
  - `web-media.uitest.ts` needs network.
- `ui-tests/harness.ts` starts pinned VS Code (downloaded into `.vscode-test/` on first run; `UI_VSCODE_VERSION` tries another) with fresh profile + extension from `build/`, on a folder of copies of:
  - examples (`example('tables')`, `musicExample`)
  - `ui-tests/fixtures/` (`fixture('markdown-folder')`, a made-up markdown project with its own license)
  - files a test writes
  - VS Code takes ~5 s to start -> most tests share one per file: `session(name, opts)` called in a `describe` starts it before first test, closes it after last. Each test runs its body through `session.run(testName, body)`.
    - between tests window is reset: editors closed, unsaved ones dropped, notifications cleared, Explorer folded.
    - files, settings, what extension keeps (view, rows per page) carry over -> test order: [docs/testing.md](../../docs/testing.md#tests-that-share-one-setup).
    - give a new test's files names no other test of the session uses.
  - `withVSCode(name, opts, body)` gives a test its own VS Code: for other profile settings or a display language (`language.uitest.ts`).
  - Helpers: `openFile`, `runCommand`, `explorerMenu`, `pickContextMenu`, `openWithArbitraryUi`, `closeAllEditors`, `clickOpenPreview`, `preview(page)` (webview's frame), `previewText`, `previewShows`, `headings`, `selectsLineWith`, `cursorStatus`, `activeTab`.
- `ui-tests/markdown-links-walkthrough.ts` is no test: clicks every link of markdown trial folder's `docs/links.md`, screenshots each (`node ui-tests/markdown-links-walkthrough.ts` after a build).
