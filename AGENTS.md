# arbitrary-ui

Paste or open any JSON, JSONC or YAML and get a readable page: tables, formatted values, charts, graphs, comparisons. What it does for its users is in [README.md](README.md); hints, schema, labels, CSS hooks and themes in [docs/customizing.md](docs/customizing.md), running and building in [docs/development.md](docs/development.md), why plugins exist, what they may do and what is still missing in [docs/plugins.md](docs/plugins.md), what each host asks for and what leaves the machine, for a security reviewer, in [docs/security.md](docs/security.md), putting the viewer in someone else's page and the line under it in [docs/embedding.md](docs/embedding.md), what `infer-schema` writes, an example per rule, in [docs/schema-inference.md](docs/schema-inference.md), how the code is styled in [docs/styling.md](docs/styling.md). Keep them in step (a new permission, CSP source or network request changes security.md): a new feature gets a bullet in the README, a hint option or CSS hook a line in customizing.md; a plugin's go in its own README (`packages/music/README.md`), which the README's **Built-in plugins** links.

## Ground rules

- **Local-first.** No backend, no network calls with the user's data. The CSP in `apps/web/src/csp.ts` enforces it (`connect-src` is self, data URIs and blobs; `csp.spec.ts` fails on any remote source but images' and media's), and the VS Code preview's in `apps/vscode/src/csp.ts` the same way (no `connect-src`; `https:` for images and media only). Opening a file fetches nothing either: images and sounds on the web load only when the reader asks, as loading one tells its site who opened the file. The host keeps the reader's choice (`WebMedia`, `viewer/src/render/web-media.ts`; off by default, never in a document; VS Code keeps it in the `arbitraryUi.loadWebMedia` setting): off, an image link shows as a link and a sound asks in a dialog before it plays; on, both load unasked. Images inside the data (base64, data URIs) show, and so do sounds and images the data names by a path within its opened folder (`localPath`, markdown's images as GitHub resolves them; each host resolves the path with core's `folderPath` and the viewer reads it through `localFile` as a `blob:` URL, never from the page's address). Hints and CSS live beside the data file (`orders.hints.json`, `orders.css`; see `packages/core/src/input/sidecar.ts`). The web app runs in any current browser; keeping files listed between visits, opening a folder and saving back to a file need Chrome or Edge on a computer (File System Access API, `supported()` in `apps/web/src/web/workspace/workspace.svelte.ts`).
- **Generalize from standards and real data, not from one sample.** Detection that fits one file someone happened to paste is overfitting: look for the convention (file format specs, field-name conventions, real files from public repos) and test against several files.
- **UI tests are vitest browser specs** (`*.svelte.spec.ts`) that render `Preview`/`TableView` through the helpers in `packages/viewer/src/render/table-testing.ts`, not probes against a running dev server. The exception is what only a host shows: the VS Code extension's UI tests (`apps/vscode/ui-tests/`, `npm run test:ui:vscode`) drive a real VS Code for its menus, editors and webview.
- **Measure before optimizing.** State the expected effect, then measure (`scripts/check-*.ts`, `packages/core/src/infer/infer.bench.ts`). Large-data behaviour is tested on the 100k-row example.
- **What ships is ours to sell.** The code is source-available ([LICENSE.md](LICENSE.md), [LICENSING.md](LICENSING.md)), so every build runs `scripts/licenses.ts`: it fails on a shipped package whose license isn't on its allowlist, and writes `THIRD-PARTY-NOTICES.txt`, `sbom.cdx.json` (a CycloneDX SBOM of what that build ships) and `LICENSE.md` into the output. A new build config gets the plugin too. Widening the allowlist is the owner's decision, not a fix for a failing build.

## Commands

```sh
npm run dev                        # http://localhost:5317, the app at /app (scripts/lib/app.ts expects this port)
npm test                           # every project: pure TS specs in node, rendering specs in headless Chromium
npx vitest run --project core      # one package's node specs: core, viewer, music, shipped, examples, web, vscode, chrome, cli, element; repo: checks on the repository's files (scripts/repo/)
npx vitest run --project browser packages/viewer   # rendering specs, every package's in one Chromium; a path narrows them
npm run check                      # svelte-check over everything and each package on its own tsconfig (as the editor reads it), all at once, each timed
npm run lint                       # prettier, ESLint with type-aware rules and jscpd (copied code), at once, each timed
npm run audit                      # npm audit less the advisories audit-reviewed.json says don't apply here, and why; fails on any other
npm run format                     # prettier --write over everything, the examples included
npm run build:extension            # apps/chrome/build/extension, loadable unpacked
npm run build:vscode               # apps/vscode/build; F5 ("VS Code extension") opens the examples with it loaded
npm run package:vscode             # the same, packed as apps/vscode/vsix/*.vsix for `code --install-extension`
npm run install:vscode             # the same, installed into this machine's VS Code over the copy there (reload its windows after)
npm run test:ui:vscode             # the extension in a real VS Code, each test recorded to .scratch/frederik/vscode-ui-tests/
npm run build:cli                  # apps/cli/build/cli.mjs: `export <file>` writes the page Export saves; pack:cli makes the tarball
npm run build:element              # apps/element/build/arbitrary-ui.js, the <arbitrary-ui> tag; demo:element serves its demo page on :5331
npm run examples                   # rewrite generated examples, incl. the gitignored huge one
npm run i18n                       # write the UI catalogs' JSON from their YAML
```

### What to run when

```sh
# iterating: the one spec, the touched package's types, the files' style
npx vitest run --project core packages/core/src/infer/infer.spec.ts
npx tsc -p packages/core/tsconfig.json --noEmit
npx eslint packages/core/src/infer/values.ts
npx prettier --check packages/core/src/infer/values.ts

# before a commit: the pair, and no test run unless behaviour changed
npm run check && npm run lint

# before handover or a push: the suite, once
npm test
```

`--project browser` and `npm test` share one Chromium: run one at a time. `test:ui:vscode`, `screenshots` and the builds are for changes to what they cover, not routine checks.

Run `npm run examples` once on a fresh clone: `01-tables/07-huge-table.json` (~20 MB) is not committed.

jscpd fails on a copied block `.jscpd-baseline.json` doesn't list. Move the copy into one shared function instead of listing it; after removing a listed clone, `npx jscpd --update-baseline` drops it from the list.

ESLint's cache (`node_modules/.cache/eslint/`) keys on each file's own content: after a change to a type other files use, the type-aware rules keep their old verdicts on those files until they change too. Keep it anyway: a cold run takes half a minute, type errors come from `npm run check`, which has no such cache, and CI lints from scratch before anything deploys. Vitest's (`node_modules/.vitest-cache/`) does the same with `import.meta.glob`: after adding, renaming or removing an example, delete it, or `examples()` lists the old files.

A web build (`npm run build`) writes `apps/web/build/`, the extension build `apps/chrome/build/`: neither clears the other.

## Layout

```
text → infer/wire.ts parseResponse   (JSON, JSONC, guarded/chunked/NDJSON bodies, XML (infer/xml.ts), else YAML; markdown by file name, infer/markdown.ts)
     → infer/shape.ts detectShape    (table, pivot, keyed table, numbers, chips, list, object, …)
     + infer/hints.ts parseHints     (Hints tab; HINTS_SCHEMA also drives Monaco validation)
     → render/Preview.svelte         → render/Value.svelte, per value: a plugin's view (structureViewOf),
                                       a graph (infer/graph.ts graphOf), the diff view (rowLists), a grid
                                       as a heatmap (infer/axes.ts gridAxes), else by shapeFor's kind
                                     → TableView / ObjectView / ListView / charts / GraphView
```

npm workspaces. Dependencies run one way, enforced by lint: `core` ← `viewer` ← plugins (`music`, `pictures`, `math`, `diagrams`) ← `shipped` ← the apps; `examples` sits beside them (on `core`, and the viewer's specs on it). Packages are imported by name (`@arbitrary-ui/core/infer/wire`) and ship as TypeScript source: each `package.json` maps `./*` to `src/*`, so a specifier is the path under `src/` without `.ts` (`.svelte` and `.svelte.ts` keep theirs where the package says so).

- `packages/core/`: reads a document, no components. Pure TypeScript apart from two runes modules (`i18n/language.svelte.ts`, `input/debounced.svelte.ts`). Specs run in node; a `*.svelte.spec.ts` (the extension handoff) in Chromium, in the `browser` project.
  - `infer/`: detection, formatting (`values.ts`), tables (`table.ts`), graphs, dates, units.
  - `input/`: combining several opened files (`combine.ts`), sidecar naming (`sidecar.ts`), decoding bytes (`decode.ts`), debounced parsing, storage.
  - `i18n/`: the UI's words.
- `packages/viewer/`: shows a document, for any host.
  - `render/`: Svelte 5 components (runes only) and their browser specs; `layout.css` is every host's stylesheet. How to style (cascade layers, the tokens in `tokens.css`, the reset in `reset.css`, a component's `<style>`, the shared classes): [docs/styling.md](docs/styling.md).
  - `themes/`: the built-in `*.theme.css`.
  - The entry: `Viewer.svelte` takes a `ViewerDoc` (text, hints, theme, language…) and a `ViewerHost` (`showInSource` for Alt+click), keeps the last good rendering up while text is mid-edit; `mountViewer` is the handle for hosts that aren't Svelte apps (a webview): `update`, `reveal`, `destroy`. `followColorScheme` sets light or dark.
  - Work that would hold the page goes through `render/worker-channel.ts`: one handler, run in a worker (`serve` in the `*.worker.ts`) or on the page where a host's CSP refuses workers (no page handler: it doesn't run there); `send` with transfers, `restart` drops the work under way (a runaway regex with it), `toPage` for what a worker can't be sent. Search, select, the schema check and the music quality check use it.
  - The reader's display settings (light or dark, the theme, fonts, language, number and date format, headings, web media): `settings.svelte.ts` holds and keeps them (`DisplaySettings`, `apply()` from the host's component, or only `keep()` where the host draws the page; in the page's storage, or a `SettingsStore` the host gives it), `render/DisplaySettingsMenu.svelte` is their button and menu (`omit` leaves out what a host sets in its own place). The web app, the browser extension's panels and the VS Code preview use the same two; a new setting goes there, not into a host.
- `packages/music/`: a plugin: sounds, lyrics, note names, piano rolls, waveforms, playlists, sound and lyrics files. `core.ts` its core half (for a host without the viewer), `viewer.ts` the whole of it, `styles.css` its global rules, `examples/` its examples (listed where `packages/shipped/src/examples.ts` names them), `scripts/` what writes them: `generate-examples.ts` (run by `npm run examples`), `sound.ts` (notes, WAV and waveform peaks), `speak-lyrics.ts` (the Spoken lyrics example, read aloud by Windows' speech engine with the words timed where it said them; Windows only, run it again only to change the words).
- `packages/pictures/`: a plugin: picture files as the picture and their metadata. `core.ts` its file type, `viewer.ts` the plugin (no components: the viewer shows the image), `infer/` the headers and the EXIF (exifr, declared in `exifr.d.ts` without Node's types). Binary header readers both plugins share are in core (`infer/binary.ts`; `binary-testing.ts` builds files in specs).
- `packages/math/`: a plugin: formulas in markdown (`$x^2$`, `$$…$$`, math blocks). `syntax.ts` the micromark constructs (a plugin adds markdown syntax through `Plugin.markdown`), `Formula.svelte` draws one with Temml as MathML, for `ViewerPlugin.fences` and `inlineCode`.
- `packages/diagrams/`: a plugin: Mermaid's flowcharts, sequence and state diagrams in markdown. `flowchart.ts`/`sequence.ts` read one (`states.ts` reads a state diagram into a flowchart) (a line they can't read leaves the block code), `layout.ts` (dagre)/`sequence-layout.ts` place it, `Flowchart.svelte`/`SequenceDiagram.svelte` draw it in `Diagram.svelte`, the frame they share (menu, SVG, arrowheads, look); `viewer.ts` claims the `mermaid` blocks it reads (`FenceDrawing.draws`).
- `packages/shipped/`: the plugins this build ships. `plugins.ts` the list, `core.ts` their core halves, `install.ts` what every host's entry imports, `layout.css` every host's stylesheet (the viewer's and the plugins'), `examples.ts` their examples (the web app's library only: single-file builds would inline them), `hints-schema.ts` for build steps.
- `packages/examples/`: the app's own examples, and the list that adds the installed plugins' (`examples()`, `exampleGroups()`; the file conventions are core's `examples.ts`). `NN-category/` folders. A file is one example; a folder inside a category is a multi-file example, loaded as if opened together. `labels.json` beside the categories words every example in the reader's language, a category's its own (nearest wins). Numbered files are written by `scripts/generate-examples.ts`: edit the script, not the output. The **Markdown** category's (`13-markdown`) are written by hand: each shows a syntax as its tools write it. The **Arbitrary UI files** category (`09-arbitrary-ui-files`) has no folder: its examples (`package.json`, the lock file, the hints schema, the UI's translations) are read from where they live, in `index.ts`. Data from other projects or people isn't checked in, whatever its license: generate an example of its shape instead. The exception is a standard's own conformance data that a spec checks against (`packages/core/src/infer/unicode/`), kept with its license and a README saying where it came from.
- `apps/web/`: the SvelteKit app. `src/routes/` the landing page at `/` (prerendered as HTML, the viewer live in it; `scripts/og-image.ts` writes its preview image), `src/routes/app/` the app at `/app`, `src/web/` (alias `#web/*`) what only it uses: `workspace/` (opened folders and files, File System Access), `editor/` (Monaco wrapper: documents over ~1 MB, or with very long lines, switch to plaintext and drop per-bracket decorations; the JSON worker froze the page for seconds on them), `debug/` (the freeze recorder).
  - `src/web/changelog/`: the status bar's version and **What's new** dialog (`ChangelogButton.svelte`), reading `CHANGELOG.md` at the root (`?raw`) through `changelog.ts`; what the browser has shown the reader is kept in `localStorage`, and a first visit marks nothing new.
  - `src/export/`: the Export button's standalone page, a viewer host. `vite.export.config.ts` bundles it into `static/export/` (gitignored, built before dev and build); the page inlines it with the document. A renderer change shows in exports after `npm run build:export`.
- `apps/chrome/`: Chromium extension: a side panel and a DevTools tab that capture a site's JSON responses and render them with the viewer. The DevTools tab reads DevTools' own network log (`DevtoolsPanel.svelte`); `npm run build:extension:devtools` builds it alone, with a manifest that asks for nothing. The side panel's path runs through plain scripts no import leads to:
  - **No site at install.** The manifest has no `content_scripts` and no `host_permissions` (`capture.spec.ts` holds it to that). The page scripts get into a page three ways, each the person's doing: a click on the toolbar button lends the tab (`activeTab`) and the panel puts them in (`putIn`); **Reload to capture** on a lent tab grants its site (a lent tab can't be read from a reload's first response) and **On for every site** all (`optional_host_permissions`), and `background.js` registers the scripts for exactly the granted sites, from a page's start. A hostile update can reach the granted sites, not every site: don't widen the manifest to make something easier.
  - `public/hook.js`, in the page's own world, wraps `fetch` and XHR → `window.postMessage` (`PageMessage`) → `public/relay.js`, the content script, keeps the tab's captures → a port named `WATCH_PORT` (`RelayMessage`) → `src/SidePanel.svelte`. Bodies are read only while a panel watches; before that, `hook.js` posts what loaded as missed. A tab that shows a file as text and not an HTML page (`package.json` opened by its address) is read by `relay.js` from the tab itself, for each panel (`PageDocument`); `documentCapture` lists it when its content type or its name says data.
  - `public/background.js`, the worker, opens the panel on the button's click and tells an open one the tab is lent (`PanelMessage`), keeps the registered scripts to the granted sites, and answers `relay.js`'s `watched?` (`BackgroundMessage`) from `chrome.storage.session`, where the panel sets `watchKey(tab)`: a reload the panel asked for is read from its first response.
  - `src/capture.ts` holds the types and the rules the plain scripts mirror (`KEEP`, `MAX_STORED`, `withCapture`, `withMissed`); `npm run check` holds the three scripts to its types and `capture.spec.ts` runs them on stand-in globals.
- `scripts/`: Playwright probes and checks against the dev server and the built extension (contrast, scroll, sort timing, nested re-render, extension end to end), and the examples generator.
  - `lib/random-data.ts`: made-up data for examples. `random(seed)` is seeded, so regenerating doesn't churn the files, and leans the way real data does (`pick` favours the start of a list, `small` many small amounts); draw through its helpers (`int`, `between`, `chance`, `person`, `time`, `walk`…) rather than spelling out `r()` arithmetic. `text-formats.ts`: CSV, logfmt and log timestamps as their standards write them.
- `apps/vscode/`: VS Code extension. "Open Arbitrary UI Preview to the Side" follows the active data file and the cursor in it, with its `.hints.json`, `.css`, labels and schema (`core/input/sidecar-hints.ts` lays them together as the web app does); "Compare in Arbitrary UI" (Explorer multi-select, or a folder) combines files as the web app does with dropped ones. `src/extension.ts` (extension host, Node) sends saved text; `src/webview/main.ts` shows it with `mountViewer`, combining there (`combine.ts` needs the runes module), and maps an Alt+click in a comparison back to its file (`sources.ts`); `webview/Toolbar.svelte` is the preview's top line (the view, as `ViewPicker` picks it, and the display settings), and what it picks for the next preview is kept in the extension's global state (`kept.ts`, `KEPT_STATE`), not the webview's storage; `src/protocol.ts` is what they say to each other. Two Vite builds: `vite.config.ts` the webview, `vite.host.config.ts` the host. `src/manifest.spec.ts` holds `package.json` to the code: commands, settings and their defaults, the menus' file-name patterns (against core's `isDataFile`), the build output it names, and that every `%key%` in it is worded in each `package.nls.*.json` (English, then one per language the viewer ships), and the host's `vscode.l10n.t` messages in each `l10n/bundle.l10n.*.json`; a contribution changes in both, or that spec fails.
- `apps/cli/`: the `arbitrary-ui` command ([docs/cli.md](docs/cli.md)). `src/export-file.ts` reads a data file and its sidecars from disk into the `ExportedDoc` the Export button builds, with the caller's hints laid over (`overHints`) and CSS after; `src/cli.ts` parses flags, writes the page with `exportHtml`, opens it. `vite.config.ts` bundles it into one `build/cli.mjs` with the export renderer and the hints schema as text (`virtual:cli-assets`).
- `apps/element/`: `<arbitrary-ui>`, the viewer as a tag for someone else's page ([docs/embedding.md](docs/embedding.md)). `src/element.ts` the class around `mountViewer`, in a shadow root; `src/styles.ts` rewrites the stylesheet's `:root` to the element inside it and lifts out the rules only the document honours (`@font-face`). Its build injects components' CSS (`css: 'injected'`) so it lands in the shadow root; `demo/` is copied beside the script.
- The packages have no Node types, their specs included: a spec reads a file through `?raw` or `import.meta.glob`, and a check on the repository's files goes in `scripts/repo/`. A dependency whose types reference Node's gets a declaration of its own in the package instead (`core/src/infer/papaparse.d.ts`); `scripts/repo/node-types.spec.ts` fails if Node's types come back.
- Nothing in a package may assume the page it is in: every host builds its own bundle of the viewer. It may sit in a shadow root: what the viewer adds to the page goes through `viewer/src/render/shadow.ts` (styles, overlays, the focused element), and the colour scheme goes on the element `mountViewer` was given there.
- Plugins (`core/src/plugins.ts`, `viewer/src/plugins.ts`, `packages/shipped/`; see [docs/development.md](docs/development.md#plugins)): a feature a buyer could add or remove goes behind one, not into `values.ts`' chain, `Primitive.svelte`'s or `Value.svelte`'s `{#if}`, or a file-name check. `core` and `viewer` name no plugin; lint holds them to it.

The UI's words (`packages/core/src/i18n/`): every visible text goes through `t(key, values)` from `@arbitrary-ui/core/i18n/language.svelte`, with the message in every catalog (`en.yaml`, `cs.yaml`, `sk.yaml`, `uk.yaml`), then `npm run i18n` to write the JSON the app reads and `message-args.ts`, the arguments each English message takes, which `t()` holds every call to (a test checks they match their YAML, and have the same keys and arguments). A key picked at run time is a `PlainKey`, a message without arguments. Messages are quoted or blocks: unquoted, YAML cuts an ICU message at `{` or ` #`. A sentence is one ICU message with placeholders, plurals are ICU plurals: never glue translated fragments in code or compare shown text in logic. Counts go in formatted as `n`, with the raw number as `count` for the plural. Text only the developer can reach stays in English, out of the catalogs: the extension's switch between the deployed app and the local dev server shows only when the extension is loaded unpacked. A plugin's words are its own: catalogs in its package (`packages/music/src/i18n/`), every key under its name (`music.play`), `t` from its `i18n/index.ts` (`translateFor`, typed by its own `message-args.ts`); installing it joins them to the app's, and `npm run i18n` writes every package's.

Copy, the words themselves:

- **Say what is there and what happens.** "Data files", not "JSON files", when YAML and CSV open too. A tooltip says the consequence: "Saving writes your version over the one on disk".
- **The reader's words, not ours.** No implementation terms ("Project column", "Locale"): say what the reader gets ("Show as a column", "Language"). Formats keep their names, in capitals: JSON, CSV, JWT, URL, HTML, badges included.
- **No positions.** The layout moves (editor beside, above, hidden): "into the editor", never "on the left".
- **A label is short; a tooltip adds what it can't**: scope, consequence, a shortcut ("Fill the window with this table; Esc restores it"). A tooltip that repeats the label, or that only restates it with a prefix ("Pin: keep…"), goes. A control whose visible text and `aria-expanded` already say everything gets no tooltip.
- **Name the object only where nothing else does**: an icon-only button that can appear several times on a page, since its `aria-label` is all a screen reader's list of buttons shows. Name it by what makes it unique, usually the title next to it: "Close “Area against price”", not "Close" or "Close scatter plot". A title or name goes in quoted, so no language has to inflect it. Elsewhere the generic verb.
- **Errors say what went wrong and what to do next**: "Skipped orders.csv: couldn't read it", "if it's garbled, pick another encoding". No "please", no exclamation marks, no "successfully".
- **Typography:** sentence case; straight apostrophes; quotation marks as each language prints them (“Other”, „Ostatní“); `…` (one character) ends a label that opens a picker or asks for more; `·` separates the facets of a caption ("Piano roll · 12 notes · 0:30").
- **Each language reads as written in it**, not translated word for word. When the Czech says it better, the English follows.

## Svelte pitfalls hit here

- Never move a DOM node Svelte rendered (e.g. re-parenting a popup to escape `overflow`): Svelte removes blocks by node range and leaves zombies behind. To escape `overflow` and stacking contexts, show it in the top layer instead (`floating.ts`: `popover` + `showPopover()`); raising an ancestor's z-index also lifts the rest of it over sticky headers.
- Parsed documents are `$state.raw`: deep proxies made walking 100k rows ~100x slower.
- `$derived` declarations must come before their first use in the script.

## Commits

One commit per change, on main. The subject is a sentence describing what the user now sees ("Cells open in several rows at once: opening one leaves the others open"), the body says why and what was measured.

A change a reader sees (a feature, a fix to what they saw, a new format or example) adds a line to [CHANGELOG.md](CHANGELOG.md) in the same commit, under today's heading (`## 2026-11-17`, added at the top when it's the first of the day), worded as the commit subject is: one bullet, what the reader now sees. Refactors, specs, scripts, docs and lint changes get none. The web app's status bar shows the newest heading's date as the version and lists the entries under **What's new**, so a heading is a release: the date is the version, and `changelog.spec.ts` holds the file to newest first, one heading per date, bullets only.

A push to main releases once CI passes: `.github/workflows/ci.yml` runs check, lint, the tests and the audit, then moves the `deploy` branch, which Cloudflare Pages builds (docs/development.md, "Deploying").
