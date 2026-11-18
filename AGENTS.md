# arbitrary-ui

Open a data file and read it as a page: JSON, JSONC, YAML, CSV, XML, logs, markdown, picture and sound files become tables, formatted values, charts, graphs and comparisons. It runs as a web app, a VS Code preview, a browser extension, a command line and a tag for someone else's page, all showing the same viewer.

## Where things are written down

- [README.md](README.md): what it does for its users.
- [docs/customizing.md](docs/customizing.md): hints, schema, labels, CSS hooks, themes.
- [docs/development.md](docs/development.md): running, building, and the parts of each app.
- [docs/plugins.md](docs/plugins.md): what a plugin may do.
- [docs/security.md](docs/security.md): what each host asks for, and what leaves the machine.
- [docs/embedding.md](docs/embedding.md), [docs/cli.md](docs/cli.md), [docs/schema-inference.md](docs/schema-inference.md), [docs/styling.md](docs/styling.md): the tag, the command line, `infer-schema`, the styling.

Keep them in step with the code:

- A new feature gets a README bullet.
- A hint option or CSS hook gets a line in customizing.md.
- A new permission, CSP source or network request changes security.md.
- A plugin's features go in its own README (`packages/music/README.md`), which the README's **Built-in plugins** links.

## What the product is

- **A viewer first.** Every host is for reading the data and asking it questions; the text is there to correct or annotate it. The web app gives the view the room (preview on top, editor under it) and doesn't rebuild a code editor's features: whoever wants an editor has one, and the VS Code preview sits beside it.
- **One viewer everywhere.** The hosts mount the same viewer (`packages/viewer`) and show the same thing the same way. A feature goes into the viewer, not into one host; a host adds only what only it can do (its files, its menus, its storage).
- **Code makes the data, never the view.** Hints, labels and CSS beside the file are settings anyone can write; nothing about seeing a file needs code.

## Ground rules

- **Local-first.** The data stays on the reader's machine by default.
  - No backend holds it, and opening a file fetches nothing.
  - Anything that reaches the network happens because the reader chose it, knowing what it tells whom. Today that is images, sounds and the CSS that names them, which load from the web once the reader agrees (`WebMedia`, off by default).
  - A new feature that needs the network follows the same pattern: off until asked for, and saying what leaves.
  - What the data names otherwise comes from the folder the reader opened, through the host.
  - Each host's security policy holds the line, and its spec fails on a remote source added without a reason (`apps/web/src/csp.spec.ts`, `apps/vscode/src/csp.spec.ts`, the Chrome manifest in `capture.spec.ts`). How each host does it is in [docs/security.md](docs/security.md).
- **Generalize from standards and real data, not from one sample.** Detection that fits one pasted file is overfitting: find the convention (format specs, field-name conventions, real files from public repos) and test against several files.
- **UI tests are vitest browser specs** (`*.svelte.spec.ts`) rendering `Preview`/`TableView` through `packages/viewer/src/render/table-testing.ts`, not probes against a running dev server. The exception is what only a host shows: the VS Code UI tests (`apps/vscode/ui-tests/`) drive a real VS Code.
- **Measure before optimizing.** State the expected effect, then measure (`scripts/check-*.ts`, `packages/core/src/infer/infer.bench.ts`). Large data is tested on the 100k-row example.
- **What ships is ours to sell.** Every build runs `scripts/licenses.ts`: it fails on a shipped package whose licence isn't on its allowlist and writes the notices, an SBOM and `LICENSE.md` into the output. A new build config gets the plugin too. Widening the allowlist is the owner's decision, not a fix for a failing build.
- **The Chrome extension asks for no site at install** (no `content_scripts`, no `host_permissions`; `capture.spec.ts` holds the manifest to it). A hostile update can reach only the sites a person granted: don't widen the manifest to make something easier.

## Commands

```sh
npm run dev                        # http://localhost:5317, the app at /app (scripts/lib/app.ts expects this port)
npm test                           # every project: node specs, and rendering specs in headless Chromium
npx vitest run --project core      # one package's node specs (core, viewer, music, shipped, examples, web, vscode, chrome, cli, element; repo: checks on the repository's files)
npx vitest run --project browser packages/viewer   # rendering specs, all packages in one Chromium; a path narrows them
npm run check                      # svelte-check over everything and each package on its own tsconfig
npm run lint                       # prettier, ESLint with type-aware rules, jscpd (copied code)
npm run audit                      # npm audit less the advisories audit-reviewed.json says don't apply here
npm run format                     # prettier --write over everything, the examples included
npm run build:extension            # apps/chrome/build/extension, loadable unpacked
npm run build:vscode               # apps/vscode/build; F5 ("VS Code extension") opens the examples with it loaded
npm run install:vscode             # packs the extension and installs it into this machine's VS Code (reload its windows after)
npm run test:ui:vscode             # the extension in a real VS Code, each test recorded to .scratch/frederik/vscode-ui-tests/
npm run build:cli                  # apps/cli/build/cli.mjs
npm run build:element              # apps/element/build/arbitrary-ui.js, the <arbitrary-ui> tag
npm run examples                   # rewrite generated examples, incl. the gitignored huge one
npm run i18n                       # write the UI catalogs' JSON from their YAML
```

```sh
# iterating: the one spec, the touched package's types, the files' style
npx vitest run --project core packages/core/src/infer/infer.spec.ts
npx tsc -p packages/core/tsconfig.json --noEmit
npx eslint packages/core/src/infer/values.ts && npx prettier --check packages/core/src/infer/values.ts

# before a commit: the pair; no test run unless behaviour changed
npm run check && npm run lint

# before handover or a push: the suite, once
npm test
```

- `--project browser` and `npm test` share one Chromium: one at a time. The VS Code UI tests and the builds are for changes to what they cover, not routine checks.
- On a fresh clone run `npm run examples` once: `01-tables/07-huge-table.json` (~20 MB) isn't committed.
- jscpd fails on a copied block `.jscpd-baseline.json` doesn't list: move the copy into one shared function instead of listing it.
- ESLint's cache keeps old verdicts on files a changed type affects until they change too; `npm run check` has no cache, and CI lints from scratch. Vitest's cache keeps the old list of examples after one is added, renamed or removed: delete `node_modules/.vitest-cache/`.
- A renderer change shows in exported pages after `npm run build:export`.

## Layout

```
text → infer/wire.ts parseResponse   (JSON, JSONC, NDJSON, XML, else YAML; markdown by file name)
     → infer/shape.ts detectShape    (table, pivot, keyed table, numbers, chips, list, object, …)
     + infer/hints.ts parseHints     (the Hints tab; HINTS_SCHEMA also drives the editor's validation)
     → render/Preview.svelte → render/Value.svelte, per value: a plugin's view, a graph, the diff view,
                               a heatmap, else by shape → TableView / ObjectView / ListView / charts
```

npm workspaces. Dependencies run one way, enforced by lint: `core` ← `viewer` ← plugins (`music`, `pictures`, `math`, `diagrams`) ← `shipped` ← the apps; `examples` beside them. Packages are imported by name (`@arbitrary-ui/core/infer/wire`) and ship as TypeScript source: a specifier is the path under `src/` without `.ts`.

- `packages/core/`: reads a document, no components: detection, formatting (`infer/values.ts`), tables, dates, units (`infer/`); opening and combining files, sidecars, decoding bytes (`input/`); the UI's words (`i18n/`).
- `packages/viewer/`: shows a document, for any host.
  - Svelte 5 components (runes only) and their browser specs in `render/`; built-in themes in `themes/`.
  - `Viewer.svelte` takes a `ViewerDoc` and a `ViewerHost`; `mountViewer` is the handle for hosts that aren't Svelte apps (`update`, `reveal`, `search`, `destroy`).
  - Work that would hold the page goes through `render/worker-channel.ts` (a worker, or the page where a host's policy refuses workers).
  - The reader's display settings live in `settings.svelte.ts` (`DisplaySettings`) with their menu `render/DisplaySettingsMenu.svelte`: a new setting goes there, not into a host.
- Plugins: `packages/music/` (sounds, lyrics, notes, playlists), `packages/pictures/` (picture files and their metadata, the gallery), `packages/math/` (formulas in markdown), `packages/diagrams/` (Mermaid's diagrams and charts in markdown); each README says what it does and what's inside. `packages/shipped/` lists the plugins a build ships and holds every host's stylesheet.
- `packages/examples/`: the app's examples, one file or one folder each, in `NN-category/` folders.
  - Numbered files are written by `scripts/generate-examples.ts` (made-up data through `scripts/lib/random-data.ts`): edit the script, not the output.
  - The markdown examples are written by hand.
  - Data from other projects or people isn't checked in, whatever its licence: generate an example of its shape instead.
- `apps/web/` (the SvelteKit app and landing page), `apps/vscode/` (the preview, its top line, comparisons), `apps/chrome/` (the side panel and DevTools tab that capture a site's JSON), `apps/cli/` (the `arbitrary-ui` command), `apps/element/` (the tag): what each holds is in [docs/development.md](docs/development.md).
- `scripts/`: checks against the running app and the built extension, the examples generator, the licence check.

Across packages:

- **No Node types in the packages**, their specs included: a spec reads a file through `?raw` or `import.meta.glob`; a check on the repository's files goes in `scripts/repo/`. `scripts/repo/node-types.spec.ts` fails if Node's types come back.
- **Nothing in a package may assume the page it is in**: every host builds its own bundle, and the viewer may sit in a shadow root. What it adds to the page goes through `viewer/src/render/shadow.ts`.
- **A feature a buyer could add or remove goes behind a plugin** (`core/src/plugins.ts`, `viewer/src/plugins.ts`), not into `values.ts`' chain, `Primitive.svelte`'s or `Value.svelte`'s `{#if}`, or a file-name check. `core` and `viewer` name no plugin; lint holds them to it.

## The UI's words

Every visible text goes through `t(key, values)` from `@arbitrary-ui/core/i18n/language.svelte`.

- **Every catalog gets the message**: `en.yaml`, `cs.yaml`, `sk.yaml`, `uk.yaml`. Then `npm run i18n` writes the JSON and `message-args.ts`, which `t()` holds every call to. A key picked at run time is a `PlainKey`.
- **Messages are quoted or blocks**: unquoted, YAML cuts an ICU message at `{` or ` #`.
- **A sentence is one ICU message** with placeholders, and plurals are ICU plurals. Never glue translated fragments in code or compare shown text in logic.
- **Counts go in twice**: formatted as `n`, the raw number as `count` for the plural.
- **Text only the developer can reach** stays in English, out of the catalogs.
- **A plugin's words are its own**: catalogs in its package, every key under its name (`music.play`), `t` from its `i18n/index.ts`.

Copy, the words themselves:

- **Say what is there and what happens.** "Data files", not "JSON files", when YAML and CSV open too. A tooltip says the consequence: "Saving writes your version over the one on disk".
- **The reader's words, not ours.** No implementation terms ("Project column", "Locale"): say what the reader gets ("Show as a column", "Language"). Formats keep their names, in capitals: JSON, CSV, JWT, URL, HTML.
- **No positions.** The layout moves: "into the editor", never "on the left".
- **A label is short; a tooltip adds what it can't**: scope, consequence, a shortcut ("Fill the window with this table; Esc restores it"). A tooltip that repeats the label goes. A control whose visible text and `aria-expanded` already say everything gets no tooltip.
- **Name the object only where nothing else does**: an icon-only button that can appear several times on a page, named by what makes it unique, its title quoted: "Close “Area against price”". Elsewhere the generic verb.
- **Errors say what went wrong and what to do next**: "Skipped orders.csv: couldn't read it". No "please", no exclamation marks, no "successfully".
- **Typography:** sentence case; straight apostrophes; quotation marks as each language prints them (“Other”, „Ostatní“); `…` (one character) ends a label that opens a picker or asks for more; `·` separates the facets of a caption ("Piano roll · 12 notes · 0:30").
- **Each language reads as written in it**, not translated word for word. When the Czech says it better, the English follows.

## Svelte pitfalls hit here

- Never move a DOM node Svelte rendered (re-parenting a popup to escape `overflow`): Svelte removes blocks by node range and leaves zombies. Show it in the top layer instead (`floating.ts`: `popover` + `showPopover()`).
- Parsed documents are `$state.raw`: deep proxies made walking 100k rows ~100x slower.
- `$derived` declarations must come before their first use in the script.

## Commits

One commit per change, on main. The subject is a sentence describing what the user now sees ("Cells open in several rows at once: opening one leaves the others open"), the body says why and what was measured.

The changelog:

- A change a reader sees (a feature, a fix to what they saw, a new format or example) adds a line to [CHANGELOG.md](CHANGELOG.md) in the same commit, worded as the commit subject.
- It goes under today's heading (`## YYYY-MM-DD`, added at the top when it's the first of the day).
- Refactors, specs, scripts, docs and lint changes get none.
- A heading is a release: the web app shows its date as the version and its lines under **What's new**. `changelog.spec.ts` holds the file to newest first, one heading per date, bullets only.

A push to main releases once CI passes: `.github/workflows/ci.yml` runs check, lint, the tests and the audit, then moves the `deploy` branch, which Cloudflare Pages builds ([docs/development.md](docs/development.md), "Deploying").
