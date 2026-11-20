# Development

Running, testing and building arbitrary-ui. What it does for its users is in the [README](../README.md); how the code is laid out, and the rules it follows, is in [AGENTS.md](../AGENTS.md).

## Running

```sh
npm install
npm run examples   # once on a fresh clone: writes the gitignored huge example
npm run dev        # http://localhost:5317: the landing page, the app at /app
```

| Command            | Does                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`         | Every test project: pure TypeScript in node, rendering specs in headless Chromium                                                                                      |
| `npm run check`    | svelte-check over everything, the packages again without Node's types, all at once, each step timed                                                                    |
| `npm run lint`     | prettier, ESLint with type-aware rules and jscpd, at once, each timed: jscpd fails on copied code `.jscpd-baseline.json` doesn't list                                  |
| `npm run audit`    | npm audit, less the advisories `audit-reviewed.json` lists with why each doesn't apply here; fails on any other. Upgrade past a new one, or review it and add it there |
| `npm run format`   | prettier --write over everything                                                                                                                                       |
| `npm run examples` | Rewrites the generated examples                                                                                                                                        |
| `npm run i18n`     | Writes the UI catalogs' JSON from their YAML                                                                                                                           |
| `npm run build`    | The web app, into `apps/web/build/`                                                                                                                                    |

Accessibility: `packages/shipped/src/accessibility.svelte.spec.ts` runs axe (Deque's checker) over every example, in light and dark, and over what a reader opens (menus, dialogs, the searches, the outline), against WCAG 2.2 A and AA. A violation fails it unless its `KNOWN` list names it with why it is still open; colour contrast is reported in the test's annotations (`--reporter=verbose`), not failed. The keyboard flows (a table's menus and filter, the document search, the outline as a tree), each closing with focus back where it was, are in `packages/viewer/src/render/keyboard.svelte.spec.ts`.

```sh
npx vitest run --project browser packages/shipped/src/accessibility
```

The formatting and search benchmark runs on the 100,000-row example:

```sh
npx vitest bench --run packages/core/src/infer/infer.bench.ts
```

Validating 100,000 rows against a JSON Schema, in node and in Chromium (`--reporter=verbose` prints the table):

```sh
npx vitest bench --run --reporter=verbose packages/core/src/infer/validate.bench.ts
```

## The web app's parts

- `apps/web/src/routes/`: the landing page at `/` (prerendered, the viewer live in it; `scripts/og-image.ts` writes its preview image) and the app at `/app`. The main area's layout is `routes/app/pane-layout.ts`, the address's parameters `routes/app/address.ts`.
- `src/web/` (alias `#web/*`), what only the web app uses: `workspace/` (opened folders and files through File System Access, drops in `drop.ts`), `editor/` (Monaco: a document over ~1 MB, or with very long lines, switches to plain text and drops per-bracket decorations, as the JSON worker froze the page for seconds on them), `debug/` (the freeze recorder), `changelog/` (the status bar's version and **What's new**, reading `CHANGELOG.md`; what a browser has shown is kept in `localStorage`, and a first visit marks nothing new).
- `src/export/`: the Export button's standalone page, a viewer host, bundled into `static/export/` (gitignored, built before dev and build) and inlined into each exported page.

## Examples

Every `name.json` or `name.yaml` in a category folder of `packages/examples/src/` is an example in the picker.

- Files beside it load into the other tabs: `name.hints.json` into Hints, `name.css` into CSS, `name.cs.labels.json` into Labels.
- A folder inside a category is one example, its files loaded as if opened together (e.g. `orders-api.v1.json` beside `orders-api.v2.json`).
- `labels.json` words the examples by field name, as a folder's does the files below it: `packages/examples/src/labels.json` every example, a category's own the examples in it. The nearest wins, and an example's own labels win over both. A plugin's examples folder reads its own the same way.
- A leading number (`04-orders-with-hints-and-css.json`) sets the order and is left out of the name shown; unnumbered files follow alphabetically.
- The numbered examples are written by `npm run examples` (`scripts/generate-examples.ts`): edit the script, not the files, and run it again. `07-huge-table.json` (~20 MB) is gitignored.
- **Arbitrary UI files** shows this repo's own files (`package.json`, its lock file, the hints schema, the UI's translations), read from where they live (`packages/examples/src/index.ts`), so they can't go stale. Data from elsewhere isn't checked in: generate an example of its shape instead.
- `scripts/speak-lyrics.ts` writes the **Spoken lyrics** example with Windows' speech engine. Windows only; run it again only to change the words.

## Deploying

A push to `main` that passes CI is a release: Cloudflare Pages builds the site from that commit and serves it at https://arbitrary-ui.idempotent.space/: the landing page at `/`, the app at `/app`.

- CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs on every push to `main`: `npm run check`, `npm run lint`, `npm test` (the browser specs in Chromium) and `npm run audit`. When all pass, its release job moves the `deploy` branch to that commit. A commit that fails never reaches the site; the next one that passes carries it along.
- Pages builds `deploy`, its production branch, never `main`. In the Pages project's settings: production branch `deploy`, and no preview deployments of `main`.
- Pages runs the build command set in its project settings (`npm run build`) and serves `apps/web/build`, which it reads from `wrangler.jsonc` at the repo's root.
- Nothing uploads a build from this machine. A local build would carry whatever sits in the examples folder, gitignored or not.
- Pages adds Cloudflare's error-reporting headers (`NEL`, `Report-To`) to every response. A Response Header Transform Rule on the `idempotent.space` zone removes them; `arbitrary-ui.pages.dev`, Cloudflare's own domain, still sends them, so link only the custom domain.
- To roll back, promote an earlier deployment in the Pages project's Deployments list, then fix forward on `main`.

## Exported pages

The renderer an exported page carries is built by `npm run build:export` into `apps/web/static/export/` (gitignored). `npm run dev` and `npm run build` run it first; `npm run dev:export` rebuilds it on change.

- `node scripts/check-export.ts` exports an example and opens the file with the network cut off.
- `node scripts/check-export-size.ts` breaks down what the page adds on top of the data.

## Command line

```sh
npm run build:cli   # apps/cli/build/cli.mjs, with the export renderer built in
npm run pack:cli    # the same, and apps/cli/build/arbitrary-ui-cli-<version>.tgz
```

`build:cli` runs `build:export` first, so the command carries the renderer of the commit it was built from. The renderer's own notices and SBOM go into `build/export-renderer/`. Using it: [cli.md](cli.md).

## The `<arbitrary-ui>` tag

```sh
npm run build:element   # apps/element/build/arbitrary-ui.js, with the demo page beside it
npm run demo:element    # the same, then serves the demo at http://localhost:5331/
```

One classic script (it runs from a page opened as a file too), its stylesheet, fonts and workers inside it. The browser spec `apps/element/src/element.svelte.spec.ts` puts the tag in a page with a hostile stylesheet. Using it: [embedding.md](embedding.md#the-arbitrary-ui-tag).

## Browser extension

```sh
npm run build:extension
```

Open `chrome://extensions`, turn on Developer mode, **Load unpacked** and pick `apps/chrome/build/extension`. Click the toolbar button on any site to open the panel.

- What it may read (`apps/chrome/public/manifest.json`): no site at install. Three ways in, each the person's own doing:
  - The click on the toolbar button lends the tab (`activeTab`) until it leaves the site: the panel puts the page scripts in then (`putIn` in `SidePanel.svelte`).
  - A lent tab's scripts go in after its page has started, so a reload can't be read from its first response. **Reload to capture** on such a tab grants its site first (`captureFromStart`), **On for every site** all of them (`optional_host_permissions`, asked with `chrome.permissions.request`). `background.js` registers the page scripts for exactly the granted sites, to run from a page's start.
  - Both prompts are the browser's own: read them by hand after a change to the manifest, in Chrome and in Edge.
- How a capture travels: `public/hook.js`, in the page's own world, wraps `fetch` and XHR and posts what loads (`PageMessage`) to `public/relay.js`, the content script, which keeps the tab's captures and sends them over a port (`WATCH_PORT`, `RelayMessage`) to `src/SidePanel.svelte`. Bodies are read only while a panel watches; before that, what loaded is listed as missed. A tab showing a data file as text is read by `relay.js` from the tab itself. `public/background.js` opens the panel on the button's click, keeps the registered scripts to the granted sites and answers whether a reload was asked for, from `chrome.storage.session`. `src/capture.ts` holds the types and rules the plain scripts mirror; `npm run check` holds the scripts to its types and `capture.spec.ts` runs them on stand-in globals.
- `npm run build:extension:devtools` builds the DevTools tab alone into `apps/chrome/build/extension-devtools`: no side panel, no page scripts, a manifest that asks for nothing.
- While working on it, load the folder once and run `npm run dev:extension`: it rebuilds on every change, and the loaded extension picks the rebuild up by itself.
  - A change to the panel reloads the panel.
  - A change to `apps/chrome/public/` (page scripts, manifest) reloads the whole extension, which closes the panel; open tabs need a reload to get the new page scripts.
- `npm run try:extension` builds it and checks it end to end in Chromium against fake sites: one granted, one not. Playwright can't click the toolbar button or answer the browser's question, so the granted site is written into a copy of the build's manifest (`scripts/lib/extension.ts`), and those two steps are checked by hand.
- `node scripts/check-extension-cost.ts` measures what the extension adds to a page fetching large JSON: on a site that isn't granted and on a granted one without a panel (both should match no extension), and with a panel watching.

## VS Code extension

```sh
npm run build:vscode
```

Press F5 in this repo ("VS Code extension"): a VS Code window opens with it loaded, on the examples: the app's and each built-in plugin's, as the folders of `.vscode/examples.code-workspace`.

To install it in your own VS Code, build a VSIX and install that:

```sh
npm run package:vscode             # builds, then writes apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
code --install-extension apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
```

`apps/vscode/.vscodeignore` decides what the VSIX holds: the build, the manifest, the extension's own README and changelog, and its icon. The workspace packages are bundled into the build, so it packs no `node_modules` (`--no-dependencies`).

### UI tests

```sh
npm run test:ui:vscode             # builds, then runs apps/vscode/ui-tests/*.uitest.ts in a real VS Code
```

They check that the extension works as the web app does, with VS Code in the editor's and the sidebar's place: a file opened from the Explorer or the editor's title shows beside it, the preview follows the active file and its saves, hints and CSS files apply, the cursor and Alt+click point between editor and preview, and files picked or a folder combine into one comparison. The viewer's own behaviour (sorting, filtering, formats) is the component specs' job, not theirs.

`ui-tests/harness.ts` downloads a pinned VS Code into `.vscode-test/` on the first run (`UI_VSCODE_VERSION` tries another), starts it with a fresh profile and the extension from `apps/vscode/build`, on a folder of copies of the examples a test names (`example('01-tables')`), of the tests' own folders in `ui-tests/fixtures/` (`fixture('markdown-folder')`, a made-up markdown project with its own licence) and of the files a test writes, so a test can edit and save them. Playwright drives the window and reads the preview inside its webview (`preview(page)`).

Starting VS Code takes about 5 s, so the tests of a file share one: `session(name, opts)`, called in a node:test `describe`, starts it before the first test and closes it after the last, and each test runs through `session.run(testName, body)`, still its own named test. Between tests the window is reset: editors closed (unsaved ones dropped), notifications cleared, the Explorer folded. The files, the settings and what the extension keeps (the view picked, rows per page) carry over, so a session's tests are ordered read-only first, and one that relies on an earlier test's state says so. A test that needs other profile settings or another display language gets a VS Code of its own with `withVSCode(name, opts, body)`.

Every session is recorded: `.scratch/frederik/vscode-ui-tests/<session>.webm`, with the test and step it is on in a bar at the bottom; a failing test also leaves `<test>.failed.png`. One file at a time (`--test-concurrency=1`): each session is its own VS Code window. Run one test with `npm run test:ui:run -- --test-name-pattern="Alt+click" "ui-tests/*.uitest.ts"` from `apps/vscode`, after `npm run build:vscode`: its session starts for it alone.

`ui-tests/markdown-links-walkthrough.ts` is not a test: it clicks every link of the markdown fixture's `docs/links.md` and screenshots what each opens, for a person to look through (`node ui-tests/markdown-links-walkthrough.ts` from `apps/vscode` after a build).

Every run ends with how long each test, each session (its start-up and resets included) and the whole run took, slowest first, and appends the same as one JSON line to `.vscode-test/ui-test-timings.jsonl` (`ui-tests/timings.ts`, a node:test reporter that `test:ui:run` adds). A change to the tests is measured against the last lines there.

## Plugins

Why they exist, what a plugin may and may not do, and the backlog: [plugins.md](plugins.md). The hooks:

A plugin adds to every host kinds of value (how to recognise them, the `format` hint that asks for them, the component that shows them) and ways to draw a structure (a piano roll of a song's notes, a playlist of rows). Sound, lyrics, note names, piano rolls, waveforms and playlists are one (`music`).

- `packages/core/src/plugins.ts`: `Plugin`, with
  - `ValueKind`: detectors for strings and numbers, a `hinted` formatter, `opensBelow`. What a detector returns is a `Formatted` whose `kind` is the plugin's own, its payload in `data`.
  - `StructureView`: `detect` for data whose hints ask for no view, `hinted` for `"view": name` (its `description` goes into the hints schema), drawn `above` the data or `instead` of it. What either returns is the view's model.
- `packages/viewer/src/plugins.ts`: `ViewerPlugin` adds `components` by kind or view name, given `ValueProps` or `ViewProps` (with the model), `fences` by the language a markdown fenced block names (`mermaid`), given `FenceProps` and mounted in the block's figure with the page's context, and `objectLayout`: it runs as each object view starts, so Svelte context it sets reaches the object's fields, and says which one-line fields take their row whole and which one goes in a column beside them (`.au-aside`). `statusBar` is a component the web app shows in its status bar for as long as the page lives, whatever document is open (music's player, `NowPlaying.svelte`); hosts without a status bar leave it out, so a plugin must work without it.
  - `FileType`: extensions and the MIME type the open dialog offers them under. A text type opens as its text, for the plugin's value kinds to recognise (lyrics); one with `document` opens as what its bytes say (a sound file) and is never saved back. `companion` joins a same-named file's text to it (`song.lrc` by `song.mp3`), `together` gives the hints for several opened at once (a playlist).
- `packages/music/`: the plugin itself, its own package on core and the viewer.
- `packages/shipped/`: the plugins a build ships. Every host's entry imports `@arbitrary-ui/shipped/install` and its stylesheet imports `@arbitrary-ui/shipped/layout.css`, so a build adds its plugin to `plugins.ts`, its core half to `core.ts` (which the VS Code extension's Node side installs for file types; a spec keeps the two alike) its `styles.css` to `layout.css` and its examples to `examples.ts`, which only the web app imports: the exported page and the VS Code webview are single-file builds that would carry every example inlined. The VS Code hints schema is written with them installed (`hints-schema.ts`).
- Specs don't install anything by themselves: a plugin's specs call `install` (and `uninstall` to check the app without it).

Plugins are installed for the whole page, in order: the first one to claim a value has it.

## Checks against the running app

`scripts/` holds Playwright probes against the dev server and the built extension: contrast, scroll, sort timing, nested re-render. They expect the dev server on port 5317. To know a table is up, they wait for its `au:table` performance mark (`tableShown` in `scripts/lib/app.ts`), which carries the row count, not for text on the page; the same marks show on DevTools' Performance timeline.

- `node scripts/check-encodings.ts` measures the encoding detector on its corpus. Short texts fool it: a Czech two-sentence text is guessed right at low confidence, German in Mac Roman wrong at high confidence. DOS code pages (CP852, CP850) can't be read at all: browsers don't decode them.

## Licenses

Every build runs `scripts/licenses.ts`: it fails on a shipped package whose license isn't on its allowlist, and writes `THIRD-PARTY-NOTICES.txt`, `sbom.cdx.json` (a CycloneDX SBOM of what that build ships) and `LICENSE.md` into the output. See [LICENSING.md](../LICENSING.md).
