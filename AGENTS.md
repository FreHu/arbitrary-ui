# arbitrary-ui

Open data file -> read as page: JSON, JSONC, YAML, TOML, CSV, XML, logs, markdown, image + audio files become tables, formatted values, charts, graphs, comparisons.

- hosts: web app, VS Code preview, Orca editor, DeepSeek Harness plugin, browser extension, command line, tag for someone else's page - all show same viewer.

## What the product is

- **A viewer first.** Every host = reading data + asking it questions; text is there to correct or annotate it.
  - doesn't rebuild a code editor's features: whoever wants an editor has one, VS Code preview sits beside it.
- **One viewer everywhere.** Hosts mount same viewer (`packages/viewer`), show same thing same way.
  - feature goes into viewer, not one host.
  - host adds only what only it can do (its files, menus, storage).
- **Code makes the data, never the view.** Aui file (options, labels among them), CSS beside file = settings anyone can write. nothing about seeing a file needs code.

## Ground rules

- **Local-first.** Opening a file fetches nothing. new feature needing network: off until asked for, says what leaves the machine. what loads today, each host's policy and its spec: [docs/security.md](docs/security.md).
- **Other products are named only where the code works with them.** "Excel and Google Sheets paste it as cells", "as pyarrow reads it", "Swagger 2.0" belong; comparisons with tools a reader might use instead (what they lack, what they get wrong) don't, in code, docs, examples or catalogs.
  - Except behavior tested on a named product, which stays named: the example **What tools get wrong** shows what Excel did to the values when tried. A generic "a spreadsheet" would claim more than was tested.
- **One way to do each thing**, above all for rules that decide an answer (masks, dates, options).
  - existing way doesn't fit (sits in a component, behind an import boundary, lacks the new case): open it up so both places use it, as part of your task. would outgrow the task -> write the second, name both in your report.
  - your fix is needed in two places: merge them first, fix once. needed in one: report the other.
  - a merge ends with something that fails on a second way: required field, unexported function, lint rule, spec. line in an `AGENTS.md` only where no check can see it.
- **Generalize from standards and real data, not one sample.**
  - find the convention (format specs, field-name conventions, real files from public repos), test against several files.
- **UI tests are vitest browser specs**, not probes against a running dev server. [docs/testing.md](docs/testing.md), before writing or running specs.
- **Measure before optimizing.** State expected effect, then measure: [docs/testing.md](docs/testing.md#performance).
- **The maintainer decides, not a fix for a failing check:** a license added to the allowlist (`scripts/licenses.ts`), a permission or site in the Chrome extension's manifest.
- **Data from other projects or people isn't checked in**, whatever its license: generate an example of its shape instead.

## Docs

- each doc says on its first lines what it's for: [docs/](docs/), and a README per package + app. how to write one: [docs/wording.md](docs/wording.md#writing-a-doc).
- before styling a component: [docs/styling.md](docs/styling.md). before writing a plugin or a hook for one: [docs/plugins.md](docs/plugins.md).
- **A change leaves no doc stale**, even when that touches files it otherwise wouldn't: search docs for names it removed, renamed or made wrong. same for a stale line come across on the way.
- new feature -> line in the doc of the part it's in ([docs/viewer.md](docs/viewer.md) when every host shows it, a plugin's own README).
- what one host adds -> its doc, and its page in `scripts/examples/where-it-runs.ts`, then `npm run examples`. option -> [docs/aui-file.md](docs/aui-file.md), then `npm run aui-options`. CSS hook -> [docs/css.md](docs/css.md). permission, CSP source, network request -> [docs/security.md](docs/security.md).

## Commands

Every other command: `package.json`, and [docs/development.md](docs/development.md).

```sh
npm run dev                        # http://localhost:5317, the app at /app (scripts/lib/app.ts expects this port); Svelte DevTools at /.svelte-devtools/
# a screenshot of the app, or a file opened in it without the file picker: docs/testing.md#open-a-file-in-the-running-app
npx vitest run --project core      # one package's node specs, project named after its folder (repo: checks on the repo's files)
npx vitest run --project browser packages/viewer   # rendering specs, all packages in one Chromium; a path narrows them
npm run check                      # svelte-check over everything, and the packages again without Node's types (tsconfig.browser.json)
npm run lint                       # formatting (rsvelte), ESLint with type-aware rules, jscpd (copied code)
npm run test:vscode -- editing     # one file of the UI tests, in a real VS Code; without a name: what each file covers, and nothing runs
npm run examples                   # rewrite generated examples, incl. the gitignored huge one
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

- **The suite, `check:export`, `check:element` and `audit` run once per batch of work**, on this machine, by the coordinator, before `next` is pushed. no worker runs them. red -> coordinator hands it to one worker. CI runs them again on a release's tag.
- **A pass counts for everyone** until code it covers changes. version numbers, the changelog, docs, translations don't void it. after a change to specs alone: those specs.
- **A test fails -> rerun its file once.**
  - passes: name it in your report as flaky, go on.
  - fails again: your change touches it -> fix it. else report it, stop.
  - never loop a test, unless the maintainer asks for the cause.
- **A fix's spec is written first and seen failing once.** no second run against the old code later.
- **VS Code UI tests:** worker runs the files whose area changed, once, after the last edit. nobody runs all of them. `npm run test:vscode` says which file covers what.
- **A reviewer** runs only what proves a finding.
- never run again to see the output again: send it to a file the first time, read the file.
- everything in Chromium or VS Code: one at a time, through the browser lock when other agents may run them ([docs/testing.md](docs/testing.md#one-browser-run-at-a-time)).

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

npm workspaces. Dependencies run one way: `core` (reads a document, no components) ← `viewer` (shows it, Svelte 5 runes) ← plugins (`music`, `images`, `video`, `pdf`, `math`, `diagrams`, `spreadsheets`, `parquet`) ← `shipped` (which plugins a build has, every host's stylesheet) ← `apps/`. `examples` beside them. `node` is for the CLI and the VS Code extension's host: nothing that runs in a page imports it.

Packages are imported by name: path under `src/` without `.ts` (`@arbitrary-ui/core/infer/wire`). Svelte modules keep whole name (`@arbitrary-ui/viewer/mount.svelte.ts`).

Open a package's or app's own `AGENTS.md` before changing code there.

Across packages:

- **No Node types in packages**, specs included: a spec reads a file through `?raw` or `import.meta.glob`, a check on the repo's files goes in `scripts/repo/`.
- **Nothing in a package may assume the page it is in**: every host builds own bundle, viewer may sit in a shadow root. What it adds to page goes through `viewer/src/render/shadow.ts`.
- **Work nobody waits on starts through a helper, never `void`**: viewer's `render/in-background.ts`, VS Code host's `inBackground` (`extension.ts`). lint passes `void work().catch(() => {})`, and its failure goes unseen.
- **A value a component loads from what it reads goes through viewer's `AsyncValue`** (`render/async-value.svelte.ts`), not an `$effect` with its own `gone` flag.
- **Feature a build could leave out, or someone else could add, goes behind a plugin** (`core/src/plugins.ts`, `viewer/src/plugins.ts`), not into `values.ts`' chain, `Primitive.svelte`'s or `Value.svelte`'s `{#if}`, or a file-name check.

## The UI's words

Every visible text of the app goes through `t(key, values)` from `@arbitrary-ui/core/i18n/language.svelte`. The site's pages (`apps/web/src/routes/` outside `app/`) are in English only.

- **New messages are written in English only**: `en.yaml` (and `apps/vscode/package.nls.json` / `l10n/bundle.l10n.json`), then `npm run i18n`. The `translate` skill adds the rest before a release.
  - **A change to an English message that is already translated updates its translations in the same change**, and so does a renamed key or select branch (`{format, select, link {…}}`): the later pass can't tell a stale translation from a current one.
  - Key picked at run time = `PlainKey`.
- **A sentence is one ICU message** with placeholders; plurals are ICU plurals. Never glue translated fragments in code, never compare shown text in logic.
- **Counts go in twice**: formatted as `n`, raw number as `count` for the plural.
- **Text only the developer can reach** stays in English, out of catalogs.
- **A plugin's words are its own**: catalogs in its package, every key under its name (`music.play`), `t` from its `i18n/index.ts`.

**Before adding or changing any text a reader sees, read [docs/wording.md](docs/wording.md)**: labels, tooltips, errors, the changelog, the store pages. American spelling holds in names, comments and docs too.

## Svelte pitfalls hit here

- Never move a DOM node Svelte rendered (re-parenting a popup to escape `overflow`): Svelte removes blocks by node range, leaves zombies. Show it in top layer instead (`floating.ts`: `popover` + `showPopover()`).
- Parsed documents are `$state.raw`: deep proxies made walking 100k rows ~100x slower.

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
- internal change names the code: "report reads tables through TableState". the rules in docs/wording.md (no implementation terms) are for what a reader sees, not for commits.

`CHANGELOG.md` is written before a release, not per commit, with the `changelog` skill (`.claude/skills/changelog/SKILL.md`).

Tagging and releasing happen only when the maintainer asks for that release ([docs/development.md](docs/development.md#releasing)).
