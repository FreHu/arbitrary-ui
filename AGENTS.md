# arbitrary-ui

Open data file -> read as page: JSON, JSONC, YAML, TOML, CSV, XML, logs, markdown, picture + sound files become tables, formatted values, charts, graphs, comparisons.

- hosts: web app, VS Code preview, browser extension, command line, tag for someone else's page - all show same viewer.

## Where things are written down

- [README.md](README.md): what it is, each part in a line, links to each part's doc. short: no feature lists.
- what each part does for its users. name the kind of thing, not every case ("logs", not each log format; "external links in the data", not images and sounds). the cases belong in customizing.md, cli.md or the specs:
  - [docs/viewer.md](docs/viewer.md): what every host shows alike (formats, values, tables, search, comparing, charts).
  - [docs/web-app.md](docs/web-app.md), [apps/vscode/README.md](apps/vscode/README.md) (also the Marketplace page), [docs/browser-extension.md](docs/browser-extension.md), [docs/cli.md](docs/cli.md), [docs/embedding.md](docs/embedding.md): what each host adds.
- [docs/customizing.md](docs/customizing.md): the aui file's options (labels among them), folders' `aui.json`, schema, CSS hooks, themes.
- [docs/development.md](docs/development.md): running, building, loading each extension, deploying.
- [docs/plugins.md](docs/plugins.md): what a plugin may do, how its package is laid out.
- [docs/testing.md](docs/testing.md): kinds of spec, how to run them, helpers, tests that share a setup. read before writing or running specs.
- [docs/security.md](docs/security.md): what each host asks for, what leaves the machine.
- [docs/schema-inference.md](docs/schema-inference.md), [docs/styling.md](docs/styling.md): `infer-schema`, the styling.

Keep in step with code:

- new feature -> line in the doc of the part it's in (viewer.md when every host shows it). README only when a part's one-line summary changes.
- option in the aui file / CSS hook -> line in customizing.md.
- new permission, CSP source, network request -> changes security.md.
- plugin's features -> its own README (`packages/music/README.md`), which README's **Media, formulas and diagrams** links (user-facing docs never say "plugin": the reader always has them all).
- **A change leaves no doc stale**, even when that touches files it otherwise wouldn't.
  - every doc the change makes wrong is fixed in same change (another package's `AGENTS.md`, a README, `docs/`, a catalog's note to translators). same for a stale line come across on the way.
  - removed feature takes its catalog keys with it.
  - `scripts/repo/doc-paths.spec.ts` fails on doc that links to a file, or names a source file, that doesn't exist.
  - what it can't see (feature described that is gone) is the change's to find: search docs for names it removed or renamed.

## What the product is

- **A viewer first.** Every host = reading data + asking it questions; text is there to correct or annotate it.
  - web app gives view the room (preview on top, editor under it). doesn't rebuild a code editor's features: whoever wants an editor has one, VS Code preview sits beside it.
- **One viewer everywhere.** Hosts mount same viewer (`packages/viewer`), show same thing same way.
  - feature goes into viewer, not one host.
  - host adds only what only it can do (its files, menus, storage).
- **Code makes the data, never the view.** Aui file (options, labels among them), CSS beside file = settings anyone can write. nothing about seeing a file needs code.

## Ground rules

- **Local-first.** Data stays on reader's machine by default.
  - no backend holds it. opening a file fetches nothing.
  - anything reaching network happens because reader chose it, knowing what it tells whom.
    - today: images, sounds, CSS that names them - load from web once reader agrees (`WebMedia`, off by default).
  - new feature needing network follows same pattern: off until asked for, says what leaves.
  - what data names otherwise comes from folder reader opened, through host.
  - each host's security policy holds the line. its spec fails on a remote source added without a reason (`apps/web/src/csp.spec.ts`, `apps/vscode/src/csp.spec.ts`, Chrome manifest in `capture.spec.ts`). how each host does it: [docs/security.md](docs/security.md).
- **Generalize from standards and real data, not one sample.**
  - detection fitting one pasted file = overfitting.
  - find the convention (format specs, field-name conventions, real files from public repos), test against several files.
- **UI tests are vitest browser specs**, not probes against a running dev server. only what a host alone shows drives the real program (VS Code UI tests). [docs/testing.md](docs/testing.md).
- **Measure before optimizing.** State expected effect, then measure (`npm run bench`, `scripts/measure-*.ts`; [docs/testing.md](docs/testing.md#performance)). Large data tested on the 100k-row example.
- **What ships is ours to sell.** Every build runs `scripts/licenses.ts`.
  - fails on shipped package whose license isn't on its allowlist.
  - writes notices, an SBOM, `LICENSE.md` into output.
  - a build config takes its plugins from `appPlugins` in `scripts/vite-common.ts`, which puts the license check first: a new one gets it by using it.
  - widening allowlist = owner's decision, not a fix for a failing build.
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
npm run lint:fast                  # the same without the rules that need types (eslint.fast.config.js): ~4x faster cold
npm run audit                      # npm audit less the advisories audit-reviewed.json says don't apply here
npm run format                     # prettier --write over everything, the examples included
npm run build:extension            # apps/chrome/build/extension, loadable unpacked
npm run build:vscode               # apps/vscode/build; F5 ("VS Code extension") opens the examples with it loaded
npm run install:vscode             # packs the extension and installs it into this machine's VS Code (reload its windows after)
npm run test:vscode                # the extension in a real VS Code, each test recorded to screenshots/vscode-ui-tests/
npm run dev:phone                  # dev server on 127.0.0.1, for scripts/phone.ts on a USB phone (skill: phone-testing)
# open a file in the running app by its address, without the file picker (automation can't operate it):
#   http://localhost:5317/app?devfile=../.scratch/claude/orders.json   (repeat devfile= for several)
# dev server only (scripts/dev-files.ts); paths from the repo root, inside .scratch/, ../.scratch/ or packages/examples/
npm run build:cli                  # apps/cli/build/cli.mjs
npm run build:element              # apps/element/build/arbitrary-ui.js, the <arbitrary-ui> tag
npm run examples                   # rewrite generated examples, incl. the gitignored huge one
npm run i18n                       # write the UI catalogs' JSON from their YAML
```

```sh
# iterating: the one spec
npx vitest run --project core packages/core/src/infer/infer.spec.ts

# before a commit: the pair; no test run unless behavior changed
npm run check && npm run lint

# before handover or a push: the suite, once
npm test
```

- `--project browser` + `npm test` share one Chromium: one at a time, through `node scripts/browser-lock.ts -- <command>` when other agents may run them ([docs/testing.md](docs/testing.md)).
- VS Code UI tests + builds = for changes to what they cover, not routine checks.
- fresh clone: run `npm run examples` once - `tables/huge-table.json` (~20 MB) isn't committed.
- jscpd fails on copied block `.jscpd-baseline.json` doesn't list: move copy into one shared function, don't list it.
- ESLint's cache keeps old verdicts on files a changed type affects until they change too. `npm run check` has no cache. CI keeps the cache between pushes, but a tag push (the release's checks) lints from scratch.
- prettier only warns in `npm run lint`: formatting changes nothing that ships. `npm run format` fixes it.
- Vitest's cache keeps old list of examples after one is added, renamed or removed: delete `node_modules/.vitest-cache/`.
- renderer change shows in exported pages after `npm run build:export`.

## Layout

```
text → infer/wire.ts parseResponse   (JSON, JSONC, NDJSON, XML, logs, CSV, else text; YAML, TOML, markdown, code
                                      and text files by name, YAML also by a `%YAML` line)
     → infer/shape.ts detectShape    (table, pivot, keyed table, numbers, chips, list, object, …)
     + infer/aui.ts parseAui         (the aui file's tab; aui-schema.ts's schema drives the editor's validation)
     → infer/views.ts viewsOf        (every view a value can take: a plugin's view, a graph, the diff view,
                                     a heatmap, its shape last)
     → render/Preview.svelte → render/Value.svelte, per value: the first of those it can draw
                               → TableView / ObjectView / ListView / charts by shape
```

npm workspaces. Dependencies run one way, enforced by lint: `core` ← `viewer` ← plugins (`music`, `pictures`, `video`, `math`, `diagrams`, `spreadsheets`) ← `shipped` ← the apps; `examples` beside them.

Packages imported by name (`@arbitrary-ui/core/infer/wire`), ship as TypeScript source: specifier = path under `src/` without `.ts`. Svelte modules keep whole name (`@arbitrary-ui/viewer/mount.svelte.ts`, `…/render/Preview.svelte`).

Each package + app has own `AGENTS.md`: where to start, where each thing lives, own rules, how to test. Open it before changing code there.

- `packages/core/`: reads a document, no components: detection + formatting (`infer/`), opening + combining files (`input/`), UI's words (`i18n/`).
- `packages/viewer/`: shows a document, for any host. Svelte 5, runes only.
- `packages/music/`, `packages/pictures/`, `packages/video/`, `packages/spreadsheets/`, `packages/math/`, `packages/diagrams/`: the plugins. each README says what it does for reader.
- `packages/shipped/`: plugins a build ships, every host's stylesheet.
- `packages/examples/`: app's examples, mostly written by `scripts/generate-examples.ts`.
  - data from other projects or people isn't checked in, whatever its license: generate an example of its shape instead.
- `apps/web/` (app + landing page), `apps/vscode/` (extension), `apps/chrome/` (side panel + DevTools tab that capture a site's JSON), `apps/cli/` (`arbitrary-ui` command), `apps/element/` (the tag).
- `scripts/`: checks against running app + built extension, examples generator, license check, what every build config shares (`vite-common.ts`).

Across packages:

- **No Node types in packages**, specs included.
  - spec reads a file through `?raw` or `import.meta.glob`.
  - check on repo's files goes in `scripts/repo/`.
  - `scripts/repo/node-types.spec.ts` fails if Node's types come back.
- **Nothing in a package may assume the page it is in**: every host builds own bundle, viewer may sit in a shadow root. What it adds to page goes through `viewer/src/render/shadow.ts`.
- **JSON is written with core's `stringify`** (`infer/json.ts`), never `JSON.stringify`: a value read from a file may hold a BigInt (an integer past 2^53), which `JSON.stringify` throws on. lint holds packages' code to it; specs may build fixtures with either.
- **Work nobody waits on starts through a helper, never `void`**: viewer's `render/in-background.ts`, VS Code host's `inBackground` (`extension.ts`). lint's `no-floating-promises` holds it.
- **Feature a build could leave out, or someone else could add, goes behind a plugin** (`core/src/plugins.ts`, `viewer/src/plugins.ts`), not into `values.ts`' chain, `Primitive.svelte`'s or `Value.svelte`'s `{#if}`, or a file-name check.
  - `core` + `viewer` name no plugin; lint holds them to it.

## The UI's words

Every visible text goes through `t(key, values)` from `@arbitrary-ui/core/i18n/language.svelte`.

- **Every catalog gets the message**: `en.yaml`, `cs.yaml`, `sk.yaml`, `uk.yaml`.
  - then `npm run i18n` writes JSON + `message-args.ts`, which `t()` holds every call to.
  - key picked at run time = `PlainKey`.
- **Messages are quoted or blocks**: unquoted, YAML cuts an ICU message at `{` or ` #`.
- **A sentence is one ICU message** with placeholders; plurals are ICU plurals. Never glue translated fragments in code, never compare shown text in logic.
- **Counts go in twice**: formatted as `n`, raw number as `count` for the plural.
- **Text only the developer can reach** stays in English, out of catalogs.
- **A plugin's words are its own**: catalogs in its package, every key under its name (`music.play`), `t` from its `i18n/index.ts`.

Copy, the words themselves:

- **Say what is there and what happens.** "Data files", not "JSON files", when YAML + CSV open too. Tooltip says the consequence: "Saving writes your version over the one on disk".
- **The reader's words, not ours.**
  - no implementation terms ("Project column", "Locale"): say what reader gets ("Show as a column", "Language").
  - formats keep their names, in capitals: JSON, CSV, JWT, URL, HTML.
- **No positions.** Layout moves: "into the editor", never "on the left".
- **Label is short; tooltip adds what it can't**: scope, consequence, shortcut ("Fill the window with this table; Esc restores it").
  - tooltip repeating the label goes.
  - control whose visible text + `aria-expanded` already say everything gets no tooltip.
- **Name the object only where nothing else does**: icon-only button that can appear several times on a page, named by what makes it unique, title quoted: "Close “Area against price”". Elsewhere generic verb.
- **Errors say what went wrong + what to do next**: "Skipped orders.csv: couldn't read it". No "please", no exclamation marks, no "successfully".
- **As written, as shown**: a value "as written" is what the data file says (`1234`, `P`); "as shown" is what the page makes of it (`1,234`, `Paid`). Not "raw", "the value itself", or the term with an actor swapped in ("as the data holds it", "as the file writes it", "as the table shows it"): name the place instead ("as written in the link", "as shown in the preview"). Where options match a value (`values`, `tones`, `filter`, comparisons, `linkTemplate`), a number counts by its value: `1.50` and `1.5` are the same. "Formatted" only for number and date formatting.
- **Items, not rows**: a table shows its items as rows or as cards, so a record is an "item". "Row" only where it means a line: a CSV file's lines, a heatmap's or Markdown table's rows, the Rows display and what only it has (a `"detail"` column's line).
- **American spelling** in UI text, docs, comments and names ("color", "center", "analyze"). Third-party names keep theirs (`AnalyserNode`, chardet's `analyse`). Matching keys in other people's data takes both spellings (`colour` and `color`).
- **Final period** on a full sentence or several: banners, toasts, notes, errors, empty states, a tooltip that explains, the aui file's schema's descriptions. None on labels, buttons, menu items, headings, chips, placeholders, counts, screen-reader names, a one-phrase tooltip ("Hide this column") or a caption's facet. A translation ends as the English does.
- **Typography:** sentence case; straight apostrophes; quotation marks as each language prints them (“Other”, „Ostatní“); `…` (one character) ends a label that opens a picker or asks for more; `·` separates facets of a caption ("Piano roll · 12 notes · 0:30").
- **Each language reads as written in it**, not translated word for word. When Czech says it better, English follows.

## Svelte pitfalls hit here

- Never move a DOM node Svelte rendered (re-parenting a popup to escape `overflow`): Svelte removes blocks by node range, leaves zombies. Show it in top layer instead (`floating.ts`: `popover` + `showPopover()`).
- Parsed documents are `$state.raw`: deep proxies made walking 100k rows ~100x slower.
- `$derived` declarations must come before their first use in the script.

## Commits

One commit per change, on main. Subject = what user now sees, short, one clause ("Several cells stay open at once"); the detail goes in the body. Body says why + what was measured.

The changelog:

- change a reader sees (feature, fix to what they saw, new format or example) -> line in [CHANGELOG.md](CHANGELOG.md) in same commit.
- a line is what a user notices, in their words, one short sentence. not the mechanism, not every case: the commit body holds those.
  - "Scrollbars now show thin and faint", not where and when each box shows its bar.
  - "On a narrow page, a markdown file's Contents is now sticky", not how picking a heading folds it.
  - "Fixed broken images in marketplace page", not which views show the pictures.
  - several small fixes to one thing = one line naming the thing: "Tables in selection mode now have things properly aligned (checkbox, header)", not a sentence per checkbox, row and heading.
  - say what got better, with the old state when that's what explains it: "Simplified column configuration in the aui file", "(used to show the alphabetically first value)".
  - an everyday example beats a precise definition: "a file too complex to read (eg yaml bomb)".
  - plain words: "split second", "sticky", "duplicate key", "clears the view".
- goes under `## [Unreleased]` at top (added when the first change after a release has none).
- under its part's heading, in this order: `### Everywhere` (more than one part: the viewer, the aui file, comparisons), `### Web app`, `### VS Code`, `### Browser extension`, `### Command line`, ``### `<arbitrary-ui>` tag``, `### Site`. a part with no lines has no heading. the line doesn't name its part again ("In VS Code, …"). `CHANGELOG_PARTS` in `apps/web/src/web/changelog/changelog.ts` holds the list; `changelog.spec.ts` holds the file to it.
- refactors, specs, scripts, docs, lint changes get none.
- small wording gets none: copy edits, punctuation, a message that says the same thing better, a term used more consistently. a rewrite a reader would notice gets one ("The aui file schema was reworded to something more readable"), and so does a name the reader types or looks for: an option, a setting, a command, a theme id.
- a renamed or removed option: the line says what to use now. the migration details are for the aui file's own error, not the changelog.
- one line per feature, not per commit or per host: a later change to a feature rewrites its line under Unreleased instead of adding another. a change to several parts = one line under Everywhere.
- never write a version heading: `npm run release -- <1.2.3>` turns Unreleased into `## [1.2.3] - <date>`. web app's **What's new**, the GitHub Release notes + Marketplace changelog all read those.
- `changelog.spec.ts` holds file to newest first, newest release = `package.json` version, bullets under the parts.

A `v*` tag releases everything at one version, in two commands the owner runs: `npm run release -- <1.2.3>` (version, commit, then CI's checks: audit, examples, check, lint, suite; then tag. nothing leaves the machine), then `npm run ship` (push, wait for the tag's checks, then the release workflow: GitHub Release with the VSIX, Chrome zips + CLI tarball, `production`, the branch Cloudflare Pages serves, moved to the tag, then the extensions to each store that is set up). push to main only builds a preview + runs CI ([docs/development.md](docs/development.md), "Deploying", "Releasing"). agents never tag or release.
