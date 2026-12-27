# arbitrary-ui

Open data file -> read as page: JSON, JSONC, YAML, TOML, CSV, XML, logs, markdown, image + sound files become tables, formatted values, charts, graphs, comparisons.

- hosts: web app, VS Code preview, Orca editor, DeepSeek Harness plugin, browser extension, command line, tag for someone else's page - all show same viewer.

## Where things are written down

- [README.md](README.md): what it is and what it's for, in a few cases a reader recognizes, each part in a line, links to each part's doc. short: no list of features.
- what each part does for its users. name the kind of thing, not every case ("logs", not each log format; "external links in the data", not images and sounds). the cases belong in aui-file.md and the other customizing docs, cli.md or the specs:
  - [docs/viewer.md](docs/viewer.md): what every host shows alike (formats, values, tables, search, comparing, charts).
  - [docs/web-app.md](docs/web-app.md), [apps/vscode/README.md](apps/vscode/README.md) (also the Marketplace page), [docs/orca.md](docs/orca.md), [docs/dsh.md](docs/dsh.md), [docs/browser-extension.md](docs/browser-extension.md), [docs/cli.md](docs/cli.md), [docs/embedding.md](docs/embedding.md): what each host adds.
- [docs/customizing.md](docs/customizing.md): index of the docs on the files beside the data, and the UI's language:
  - [docs/aui-file.md](docs/aui-file.md): the aui file's options (labels among them), currency conversion, folders' `aui.json`.
  - [docs/comparison-rules.md](docs/comparison-rules.md): `compare` rules, expected changes.
  - [docs/json-schema.md](docs/json-schema.md): what a schema sets, checking the data against it.
  - [docs/css.md](docs/css.md): CSS hooks, color scales, themes.
  - [docs/reading-formats.md](docs/reading-formats.md): how each format is read, what to do when one is read wrong.
- [docs/development.md](docs/development.md): running, building, loading each extension, deploying, releasing.
- [docs/plugins.md](docs/plugins.md): what a plugin may do, how its package is laid out.
- [docs/testing.md](docs/testing.md): kinds of spec, how to run them, helpers, tests that share a setup. read before writing or running specs.
- [docs/security.md](docs/security.md): what each host asks for, what leaves the machine.
- [SECURITY.md](SECURITY.md): how to report a vulnerability, and what counts as one.
- [CONTRIBUTING.md](CONTRIBUTING.md): issues welcome, what a bug report needs; no pull requests.
- [docs/schema-inference.md](docs/schema-inference.md), [docs/styling.md](docs/styling.md): `infer-schema`, the styling.

Writing a doc:

- **A sentence stays only if its reader would do something differently for having read it.**
- start from what the reader wants to do, not from what the feature is.
- cut what the screen says when it happens, how it works inside, limits, numbers that change.
- a surprise stays only if it costs data, work or a wrong conclusion: a warning, at most one per section.
- say what must be on first (**Edit**). name a button exactly as on screen: check it in `en.yaml`.
- one example per feature. one fact in one doc, the others link to it.
- try it in the product before writing it: the code alone misleads.

Keep in step with code:

- new feature -> line in the doc of the part it's in (viewer.md when every host shows it). README only when a part's one-line summary changes.
- what a host adds changes -> its doc and its page among the examples (`scripts/examples/where-it-runs.ts`, then `npm run examples`). `example-commands.spec.ts` holds the command line page's commands to the CLI; `example-links.spec.ts` holds every `?example=` link to an example that exists.
- option in the aui file -> line in aui-file.md (`compare` in comparison-rules.md). CSS hook -> line in css.md. a changed option -> `npm run aui-options` rewrites `docs/aui-options.csv`, which aui-file.md embeds (`aui-options-table.spec.ts` fails while it is behind).
- new permission, CSP source, network request -> changes security.md.
- plugin's features -> its own README (`packages/music/README.md`), which the end of README's **Making it yours** links (user-facing docs never say "plugin": the reader always has them all).
- **A change leaves no doc stale**, even when that touches files it otherwise wouldn't.
  - every doc the change makes wrong is fixed in same change (another package's `AGENTS.md`, a README, `docs/`, a catalog's note to translators). same for a stale line come across on the way.
  - removed feature takes its catalog keys with it.
  - `scripts/repo/doc-paths.spec.ts` fails on doc that links to a file, or names a source file, that doesn't exist.
  - what it can't see (feature described that is gone) is the change's to find: search docs for names it removed or renamed.

## What the product is

- **A viewer first.** Every host = reading data + asking it questions; text is there to correct or annotate it.
  - web app leads with the reader's files and gives the view the room: a first visit opens on Files, a file adds the preview, the text editor is a pane the reader adds. doesn't rebuild a code editor's features: whoever wants an editor has one, VS Code preview sits beside it.
- **One viewer everywhere.** Hosts mount same viewer (`packages/viewer`), show same thing same way.
  - feature goes into viewer, not one host.
  - host adds only what only it can do (its files, menus, storage).
- **Code makes the data, never the view.** Aui file (options, labels among them), CSS beside file = settings anyone can write. nothing about seeing a file needs code.

## Ground rules

- **Local-first.** Data stays on reader's machine by default.
  - no backend holds it. opening a file fetches nothing. one exception: in VS Code, the JSON Schema it or an aui file beside it names, from sites VS Code's own settings trust.
  - anything else reaching network happens because reader chose it, knowing what it tells whom.
    - today: images, sounds, CSS that names them (`WebMedia`, off by default); in VS Code, schemas from other sites - load from web once reader agrees, one list of sites for both.
  - new feature needing network follows same pattern: off until asked for, says what leaves.
  - what data names otherwise comes from folder reader opened, through host.
  - each host's security policy holds the line. its spec fails on a remote source added without a reason (`apps/web/src/csp.spec.ts`, `apps/vscode/src/csp.spec.ts`, Chrome manifest in `capture.spec.ts`). how each host does it: [docs/security.md](docs/security.md).
- **Other products are named only where the code works with them.** "Excel and Google Sheets paste it as cells", "as pyarrow reads it", "Swagger 2.0" belong; comparisons with tools a reader might use instead (what they lack, what they get wrong) don't, in code, docs, examples or catalogs.
  - Except behavior tested on a named product, which stays named: the example **What tools get wrong** shows what Excel did to the values when tried. A generic "a spreadsheet" would claim more than was tested.
- **Generalize from standards and real data, not one sample.**
  - detection fitting one pasted file = overfitting.
  - find the convention (format specs, field-name conventions, real files from public repos), test against several files.
- **UI tests are vitest browser specs**, not probes against a running dev server. only what a host alone shows drives the real program (VS Code UI tests). [docs/testing.md](docs/testing.md).
- **Measure before optimizing.** State expected effect, then measure (`npm run bench`, `scripts/measure-*.ts`; [docs/testing.md](docs/testing.md#performance)). Large data tested on the 100k-row example.
- **What ships is ours to sell.** Every build runs `scripts/licenses.ts`.
  - fails on shipped package whose license isn't on its allowlist.
  - writes notices, an SBOM, `LICENSE.md` into output.
  - a build config takes its plugins from `appPlugins` in `scripts/vite-common.ts`, which puts the license check first: a new one gets it by using it.
  - widening allowlist = the maintainer's decision, not a fix for a failing build.
- **Chrome extension asks for no site at install** (no `content_scripts`, no `host_permissions`; `capture.spec.ts` holds manifest to it).
  - hostile update can reach only sites a person granted: don't widen manifest to make something easier.

## Commands

```sh
npm run dev                        # http://localhost:5317, the app at /app (scripts/lib/app.ts expects this port); Svelte DevTools at /.svelte-devtools/
npm test                           # every project: node specs, and rendering specs in headless Chromium
npm run test:node                  # node specs only: fast, no Chromium
npm run test:browser               # rendering specs only
npm run test:a11y                  # accessibility specs: axe over every example, theme contrast, keyboard flows
npm run bench                      # every *.bench.ts; prints timings, never fails
npx vitest run --project core      # one package's node specs, project named after its folder (repo: checks on the repo's files)
npx vitest run --project browser packages/viewer   # rendering specs, all packages in one Chromium; a path narrows them
npm run check                      # svelte-check over everything, and the packages again without Node's types (tsconfig.browser.json)
npm run lint                       # prettier, ESLint with type-aware rules, jscpd (copied code)
npm run check:export               # an exported page opens offline, shows the app's rows, sorts (CI runs it)
npm run audit                      # npm audit less the advisories audit-reviewed.json says don't apply here
npm run format                     # prettier --write over everything, the examples included
npm run build:extension            # apps/chrome/build/extension, loadable unpacked
npm run build:vscode               # apps/vscode/build; F5 ("VS Code extension") opens the examples with it loaded
npm run install:vscode             # packs the extension and installs it into this machine's VS Code (reload its windows after)
npm run test:vscode -- editing     # one file of the UI tests, in a real VS Code; without a name: what each file covers, and nothing runs
npm run dev:phone                  # dev server on 127.0.0.1, for scripts/phone.ts on a USB phone (skill: phone-testing)
# open a file in the running app by its address, without the file picker (automation can't operate it):
#   http://localhost:5317/app?devfile=../.scratch/claude/orders.json   (repeat devfile= for several; &layout=, &panes= pick the panes)
# dev server only (scripts/dev-files.ts); paths from the repo root, inside .scratch/, ../.scratch/ or packages/examples/
npm run build:cli                  # apps/cli/build/cli.mjs
npm run build:element              # apps/element/build/arbitrary-ui.js, the <arbitrary-ui> tag
npm run examples                   # rewrite generated examples, incl. the gitignored huge one
npm run big-orders                 # 1M orders (or `-- 300k`) as JSON + CSV in .scratch/big-orders/, with the link that opens each
npm run i18n                       # write the UI catalogs' JSON from their YAML
npm run aui-options                # write docs/aui-options.csv, every option of the aui file, from their definitions
```

### Which check runs when

These rules hold for everyone: worker, reviewer, whoever hands out the work (the coordinator), a session working alone. No brief or doc adds a list of its own.

```sh
# while working: the specs of what you change, by file. no check, no lint between edits, unless types are the work
npx vitest run --project core packages/core/src/infer/infer.spec.ts

# before a commit, after the last edit: both once, side by side. one fails -> fix, run that one again, not both
npm run check
npm run lint
```

- **The suite, `check:export`, `check:element` and `audit` are CI's**, once per batch of work, started by the coordinator. nobody runs them locally. red -> coordinator hands it to one worker.
- **A pass counts for everyone** until code it covers changes. version numbers, the changelog, docs, translations don't void it. after a change to specs alone: those specs.
- **A test fails -> rerun its file once.**
  - passes: name it in your report as flaky, go on.
  - fails again: your change touches it -> fix it. else report it, stop.
  - never loop a test, unless the maintainer asks for the cause.
- **A fix's spec is written first and seen failing once.** no second run against the old code later.
- **VS Code UI tests:** worker runs the files whose area changed, once, after the last edit. nobody runs all of them. `npm run test:vscode` says which file covers what.
- **A reviewer** runs only what proves a finding.
- **A release** needs CI's pass on the commit it starts from: `npm run release` asks for it, then runs only what CI leaves out. the tag's own CI run decides whether it's published.
- never run again to see the output again: send it to a file the first time, read the file.
- everything in Chromium or VS Code: one at a time, through the browser lock when other agents may run them ([docs/testing.md](docs/testing.md#one-browser-run-at-a-time)).
- fresh clone: run `npm run examples` once - `fixtures/huge-table.json` (~20 MB) isn't committed.
- jscpd fails on a copied block: move the copy into one shared function, don't list it in the baseline ([docs/development.md](docs/development.md#two-checks-that-fail-on-more-than-your-change)).
- ESLint's cache keeps old verdicts on files a changed type affects until they change too. `npm run check` has no cache. CI keeps the cache between pushes, but a tag push lints from scratch, and so does `npm run lint -- --fresh`.
- prettier only warns in `npm run lint`: formatting changes nothing that ships. `npm run format` fixes it.
- an example added, renamed or removed isn't seen by the specs: [docs/testing.md](docs/testing.md#when-the-specs-fail-and-the-code-is-right).
- renderer change shows in exported pages after `npm run build:export`.

## Layout

```
text → infer/wire.ts parseResponse   (JSON, JSONC, NDJSON, XML, logs, CSV, else text; YAML, TOML, markdown, code
                                      and text files by name, YAML also by a `%YAML` line)
     → infer/shape.ts detectShape    (table, pivot, keyed table, numbers, chips, list, object, …)
     + infer/aui.ts parseAui         (the aui file's tab; each option defined once in aui-options.ts, the editor's
                                      schema built from it with aui-schema.ts's words)
     → infer/views.ts viewsOf        (every view a value can take: a plugin's view, a graph, the diff view,
                                     a heatmap, its shape last)
     → render/Preview.svelte → render/Value.svelte, per value: the first of those it can draw
                               → TableView / ObjectView / ListView / charts by shape
```

npm workspaces. Dependencies run one way, enforced by lint: `core` ← `viewer` ← plugins (`music`, `images`, `video`, `pdf`, `math`, `diagrams`, `spreadsheets`, `parquet`) ← `shipped` ← the apps; `examples` beside them. `node` (Node only) is for the CLI and the VS Code extension's host: nothing that runs in a page imports it.

Packages imported by name (`@arbitrary-ui/core/infer/wire`), ship as TypeScript source: specifier = path under `src/` without `.ts`. Svelte modules keep whole name (`@arbitrary-ui/viewer/mount.svelte.ts`, `…/render/Preview.svelte`).

Each package + app has own `AGENTS.md`: where to start, where each thing lives, own rules, how to test. Open it before changing code there.

- `packages/core/`: reads a document, no components: detection + formatting (`infer/`), opening + combining files (`input/`), UI's words (`i18n/`).
- `packages/viewer/`: shows a document, for any host. Svelte 5, runes only.
- `packages/music/`, `packages/images/`, `packages/video/`, `packages/pdf/`, `packages/spreadsheets/`, `packages/parquet/`, `packages/math/`, `packages/diagrams/`: the plugins. each README says what it does for reader.
- `packages/shipped/`: plugins a build ships, every host's stylesheet.
- `packages/node/`: Node-only code the CLI and the VS Code host share: files on disk (a change written in place in a large file), the download of a schema (VS Code alone: the CLI makes no network requests).
- `packages/examples/`: app's examples, mostly written by `scripts/generate-examples.ts`.
  - data from other projects or people isn't checked in, whatever its license: generate an example of its shape instead.
- `apps/web/` (app + landing page), `apps/vscode/` (extension), `apps/orca/` (Orca editor, on the VS Code preview's page), `apps/dsh/` (DeepSeek Harness plugin), `apps/chrome/` (side panel + DevTools tab that capture a site's JSON), `apps/cli/` (`arbitrary-ui` command), `apps/element/` (the tag).
- `plugins/arbitrary-ui/`: the agent skill for the CLI, as a Claude Code plugin (listed by `.claude-plugin/marketplace.json`), with its evals ([docs/testing.md](docs/testing.md#evals-of-the-agent-skill)).
- `scripts/`: checks against running app + built extension, examples generator, license check, what every build config shares (`vite-common.ts`).

Across packages:

- **No Node types in packages**, specs included.
  - spec reads a file through `?raw` or `import.meta.glob`.
  - check on repo's files goes in `scripts/repo/`.
  - `scripts/repo/node-types.spec.ts` fails if Node's types come back.
- **Nothing in a package may assume the page it is in**: every host builds own bundle, viewer may sit in a shadow root. What it adds to page goes through `viewer/src/render/shadow.ts`.
- **Work nobody waits on starts through a helper, never `void`**: viewer's `render/in-background.ts`, VS Code host's `inBackground` (`extension.ts`). lint's `no-floating-promises` holds it.
- **A value a component loads from what it reads goes through viewer's `AsyncValue`** (`render/async-value.svelte.ts`), not an `$effect` with its own `gone` flag: a thumbnail, a file's bytes, an embedded document. It shows only the newest load's result, frees each value no longer shown through `dispose` (`ImageBitmap.close`, `URL.revokeObjectURL`), and says a failure as `inBackground` does.
- **Feature a build could leave out, or someone else could add, goes behind a plugin** (`core/src/plugins.ts`, `viewer/src/plugins.ts`), not into `values.ts`' chain, `Primitive.svelte`'s or `Value.svelte`'s `{#if}`, or a file-name check.
  - `core` + `viewer` name no plugin; lint holds them to it.

## The UI's words

Every visible text goes through `t(key, values)` from `@arbitrary-ui/core/i18n/language.svelte`.

- **New messages are written in English only**: update `en.yaml` (and `apps/vscode/package.nls.json` / `l10n/bundle.l10n.json`) and run `npm run i18n`, which writes `en.json` + `message-args.ts`.
  - Non-English translations (`cs`, `sk`, `uk`) of new messages are added before release via the `translate` skill (`.claude/skills/translate/SKILL.md`); cross-language parity checks run when `VITE_CHECK_TRANSLATIONS=1` (`npm run release`, `npm run tag`, tag CI).
  - **A change to an English message that is already translated updates its translations in the same change**, and so does a renamed key or select branch (`{format, select, link {…}}`). The translation pass only fills in what was never translated; it can't tell a stale translation from a current one.
  - Key picked at run time = `PlainKey`.
- **Messages are quoted or blocks**: unquoted, YAML cuts an ICU message at `{` or ` #`.
- **A sentence is one ICU message** with placeholders; plurals are ICU plurals. Never glue translated fragments in code, never compare shown text in logic.
- **Counts go in twice**: formatted as `n`, raw number as `count` for the plural.
- **Text only the developer can reach** stays in English, out of catalogs.
- **A plugin's words are its own**: catalogs in its package, every key under its name (`music.play`), `t` from its `i18n/index.ts`.

Copy, the words themselves (also applies to `CHANGELOG.md`, not commit subjects):

- **Say what is there and what happens.** "Data files", not "JSON files", when YAML + CSV open too. Tooltip says the consequence: "Saving writes your version over the one on disk".
- **The reader's words, not ours.**
  - no implementation terms ("Project column", "Locale"): say what reader gets ("Show as columns", "Language").
  - formats keep their names, in capitals: JSON, CSV, JWT, URL, HTML.
- **No positions.** Layout moves: "into the editor", never "on the left".
- **Label is short; tooltip adds what it can't**: scope, consequence, shortcut ("Find in document (Ctrl+F)"). A shortcut goes in parentheses: a touch screen drops it there ([packages/core/AGENTS.md](packages/core/AGENTS.md)).
  - tooltip repeating the label goes. text that may be cut takes `{@attach whenCut()}` (`tooltip.svelte.ts`): its whole, only while it is cut.
  - control whose visible text + `aria-expanded` already say everything gets no tooltip.
- **Name the object only where nothing else does**: icon-only button that can appear several times on a page, named by what makes it unique, title quoted: "Close “Area against price”". Elsewhere generic verb.
- **Errors say what went wrong + what to do next**: "Skipped orders.csv: couldn't read it". No "please", no exclamation marks, no "successfully".
- **As written, as shown**: a value "as written" is what the data file says (`1234`, `P`); "as shown" is what the page makes of it (`1,234`, `Paid`). Not "raw", "the value itself", or the term with an actor swapped in ("as the data holds it", "as the file writes it", "as the table shows it"): name the place instead ("as written in the link", "as shown in the preview"). A file or a text never acts: not "a key the file writes twice" or "written back as the file does", but "a key written twice in the file", "written back in the file's spelling". Where options match a value (`values`, `tones`, `filter`, comparisons, `link`), a number counts by its value: `1.50` and `1.5` are the same. "Formatted" only for number and date formatting.
- **Items, not rows**: a table shows its items as rows or as cards, so a record is an "item". "Row" only where it means a line: a CSV file's lines, a heatmap's or Markdown table's rows, the Table display's rows and what only it has (a `"detail"` column's line).
- **American spelling** in UI text, docs, comments and names ("color", "center", "analyze"). Third-party names keep theirs (`AnalyserNode`, chardet's `analyse`). Matching keys in other people's data takes both spellings (`colour` and `color`).
- **Final period** on a full sentence or several: banners, toasts, notes, errors, empty states, a tooltip that explains, the aui file's schema's descriptions. None on labels, buttons, menu items, headings, chips, placeholders, counts, screen-reader names, a one-phrase tooltip ("Hide this column") or a caption's facet. A translation ends as the English does.
- **Typography:** sentence case; straight apostrophes; quotation marks as each language prints them (“Other”, „Ostatní“); `…` (one character) ends a label that opens a picker or asks for more; `·` separates facets of a caption ("Piano roll · 12 notes · 0:30").
- **Each language reads as written in it**, not translated word for word. When Czech says it better, English follows.

## Svelte pitfalls hit here

- Never move a DOM node Svelte rendered (re-parenting a popup to escape `overflow`): Svelte removes blocks by node range, leaves zombies. Show it in top layer instead (`floating.ts`: `popover` + `showPopover()`).
- Parsed documents are `$state.raw`: deep proxies made walking 100k rows ~100x slower.
- `$derived(expr)` must come after everything `expr` reads: svelte-check types it as a call that runs on the spot, though Svelte compiles it lazily.
  - `$derived.by(() => …)` may read what is declared later (a const further down, a field the constructor sets). That's why `svelte/prefer-derived-over-derived-by` is off: its fix breaks those.

## Commits

One commit per piece of work, on `next`; tweaks to the same screen are one. `main` moves only with a release. Body says why + what was measured.

- never edit a file with someone else's uncommitted changes. need one -> say so, do the rest.
- stage files by name, never `git add -A` or `.`.
- write the commit message to a file of your own, never a shared one.

Subject: what changed, in plain words, at most 60 characters.

- user-facing change: the thing first, then what it does now ("Several cells stay open at once").
- plain compound nouns: "table search", "column settings". not "a table's search", "a column's settings".
- one clause. no ", which …", no colon chains: the rest goes in the body.
- a fix may say what was wrong ("SKUs no longer show as SK Us").
- internal change names the code: "report reads tables through TableState". UI copy rules (no implementation terms) are for the UI, not for commits.
- older subjects in the log break these rules. don't copy them:

| In the log                                                                         | Instead                                        |
| ---------------------------------------------------------------------------------- | ---------------------------------------------- |
| A table's search finds an amount only whole, and never true or false               | Table search matches whole numbers only        |
| Esc closes the search from its list of matches, which shows five before it scrolls | Esc closes search from its match list          |
| arbitrary-ui report totals a percent column on the scale the page shows            | report totals percent columns as the page does |
| A mask, Show as code and a split outlive the document's text read again            | Masks and splits survive a reload of the text  |

`CHANGELOG.md` follows the UI copy rules above (American spelling, exact `en.yaml` labels, active voice, and anti-personification — not terse commit-subject style). It is drafted from commit history before release, not per commit, using [`.claude/skills/changelog/SKILL.md`](.claude/skills/changelog/SKILL.md) (for both Claude and non-Claude agents; `changelog.spec.ts` enforces its structure).

Agents never tag or release: the maintainer does ([docs/development.md](docs/development.md#releasing)).
