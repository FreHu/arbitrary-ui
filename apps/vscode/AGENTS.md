# apps/vscode

VS Code extension (`frehu.arbitrary-ui`; workspace package is `arbitrary-ui-vscode` because CLI owns `arbitrary-ui`). `README.md` is the Marketplace page.

## Rules here

- **Packaging & IDs**: `npm run package:vscode` (`scripts/package-vscode.ts`) packs a staged copy as `frehu.arbitrary-ui` with root `CHANGELOG.md` and `LICENSE.md`. Dev runs (F5, UI tests) load as `frehu.arbitrary-ui-vscode`.
- **Host vs. webview bundles**:
  - Host (`vite.host.config.ts` → `build/extension.cjs` + `build/aui.schema.json`) installs `src/install-core.ts`; webview (`vite.config.ts` → `build/webview/`) installs `src/webview/install.ts`. Both take the shipped plugins less those `src/plugins.ts` leaves out (PDF: VS Code shows it in its own preview).
  - Any runes module reached by the host needs the Svelte plugin in `vite.host.config.ts` (`appPlugins({ icons: false, server: true })`), otherwise `host-bundle.spec.ts` fails.
- **Manifest & localization parity** (`manifest.spec.ts` enforces all of these):
  - Commands, settings, menus, activation events, and custom-editor patterns in `package.json` (plus `resourceFilename` patterns matching `core/src/infer/file-names.ts`).
  - `%key%` strings in `package.nls.json` and every `package.nls.<lang>.json`; `vscode.l10n.t` keys/placeholders in every `l10n/bundle.l10n.<lang>.json` (one per viewer language).
  - `engines.vscode` vs `@types/vscode`, build output, and `.vscodeignore` VSIX file list.
- **The page's code ships in `build/export`** (`npm run build:page`). The webview fetches nothing, so the host sends it (`readRuntime`), and `src/webview/exports.ts` hands it to the toolbar's Export.
- **A rename in the data reaches its aui file with the data's save** (`src/data-renames.ts`). VS Code saves, undoes and reverts by itself, so nothing is told by commands: core's `RenamesMade` (`infer/waiting-renames.ts`) keeps the renames in the order they were made, and the text says how many of them it has. Where it can't tell, the options stay under every name.
- **A download in the preview is saved by the host** (`src/save-file.ts`, through the viewer's `useSaver`), so it lands beside the data over SSH too. The webview asks the host through `Questions` (`src/webview/questions.ts`): the host answers every id, on failure too, or the preview waits for ever.
- **The extension's one network request is a schema's** (`src/web-schemas.ts`, through `packages/node`'s `fetch-schema.ts`). `src/schema-sites.ts` says from where: the sites VS Code itself trusts (`src/trusted-domains.ts` reads its setting by its rules; never write it), then `arbitraryUi.webMediaSites`. Another request changes [docs/security.md](../../docs/security.md) and the privacy page.
- **Backward-compatible panel state**: new `PanelState` kinds or fields in `src/protocol.ts` need validation in `PANEL_STATES` so persisted panels restore cleanly after upgrades.

## Testing

- No browser vitest specs here (webview rendering is covered by `packages/viewer`); `host-bundle.spec.ts` runs Vite and is the slowest Node spec.
- **Real VS Code UI tests** (`ui-tests/*.uitest.ts`, `node:test` + Playwright, `--test-concurrency=1`):
  - `npm run test:vscode -- editing` builds, then runs one file; without a name it says what each covers. A new file says it on its first line (`// Covers: …`).
  - Single test after `npm run build:vscode` (from `apps/vscode`): `npm run test:ui:run -- --test-name-pattern="Alt+click" "ui-tests/*.uitest.ts"` (flags must precede file globs; npm on Windows splits the pattern at spaces, so write each space as `.`: `--test-name-pattern="Save.view.on.a.new"`; use `test:ui:run`, not bare `node --test`, so `.vscode-test/ui-test-timings.jsonl` is recorded).
  - `session(name, opts)` shares one VS Code window per file (resets editors/notifications between tests, but files/settings/kept view state carry over — give new tests unique filenames). Use `withVSCode` for isolated profile settings or display language.
  - `web-media.uitest.ts` requires network access.
  - `web-schema.uitest.ts` runs its own server: `ARBITRARY_UI_WEB_STAND_IN` sends every schema request there in place of its site (a development or test run only).
  - **A failed test prints the extension's log** since it started: Output → Arbitrary UI (`src/log.ts`), at debug level in UI tests. The webview writes to it through `logToHost` (`src/webview/host.ts`); each line names its panel.
  - **Keys into a webview:** click into it first. `locator.focus()` loses the keyboard when VS Code takes it back as an editor opens.
  - `ui-tests/markdown-links-walkthrough.ts` is a manual walkthrough script, not a test.
  - `whats-new.uitest.ts` passes the version an earlier install stored in `ARBITRARY_UI_SEEN_VERSION` (`env` in the harness options). The extension reads it only in a development or test run.
