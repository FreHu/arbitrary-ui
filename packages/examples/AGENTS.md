# packages/examples

Built-in example documents the app lists in its picker.

- each with its aui file (options + labels), CSS, schemas
- loader that lists + reads them
- specs that hold them to what they claim
- web app lists them. core's, viewer's, other packages' specs use them as fixtures.

front door: `src/index.ts` (`examples()`, `exampleGroups()`, `loadExample()`). `loadExample` imports its parsers when it runs: a page that only lists examples (the landing) loads none.

## Where things are

- **picker's list + how a file becomes an example**: `src/index.ts`.
  - its `import.meta.glob` calls pick files by extension + name.
  - `own` list adds examples that aren't files (UI's translations, `package.json`, its lock file, aui schema) under `arbitrary-ui-files`.
  - naming + ordering (`examplesFrom`, `sortExamples`, `displayName`): `packages/core/src/examples.ts`.
- **picker's order**: `src/order.ts` lists the categories, then each category's examples, by id. one it leaves out shows after them, alphabetically.
- **new example**: file in a category folder, `name.<ext>` (`json`, `yaml`, `csv`, `tsv`, `log`, `jsonl`, `ndjson`, `xml`, `md`). folder of files inside a category = one example, opened as comparison.
  - plugin's binary file read through its kind of file (`.xlsx`): `examplesFrom`'s `opened` glob. `loadExample` reads it as an opened file + gives its document's JSON.
  - folder of such files, opened together (two pictures): `openedFolders` glob. each file also goes `beside` the document, so the pictures it names show.
  - beside it: `name.aui.json` (options, labels by language), `name.css`, `name.schema.json`.
  - files a markdown page embeds (`markdown/release-check-report.md`): in a folder beside it, `markdown/<page>/`, read through the `beside` glob, as the web app reads files beside an example. never folder examples or listed.
  - options + words shared by many: `aui.json` beside `src/index.ts` (every example), in a category folder, or in an example's folder, keyed by field name. nearest wins; example's own `name.aui.json` wins over all. plugin's examples folder reads its own the same way.
  - `src/globs.spec.ts` holds the globs to core's `sidecar.ts` names, and every aui file to read without errors.
  - a schema's `$ref` targets (`common.schema.json`, `shipping-api.schema.json`) sit in the category, aren't examples.
- **a markdown page's blocks as files**: `blocks/<page>/<name>.<ext>`, with `<name>.aui.json` beside it rooted at the block. the generator writes every named block of a page it builds (`markdownPage`) there, and clears the folder each run. never listed as examples.
  - a spec that needs a tutorial's data reads its block file by itself, or the page with it inside. `blocks.spec.ts` holds each file to read as its block on the page does.
- **new category**: folder `name/`, listed in `src/order.ts` where it should show. a plugin's category says which category it follows (`examplesFrom`'s `after`), when a host passes the plugin's examples (`plugin-examples.spec.ts`).
- **an example's id is its name**, also its link (`?example=orders`): unique among the app's and every shipped plugin's examples (`packages/shipped/src/plugins.spec.ts`).
- **written by hand**: `markdown/`, `comparisons/dependency-upgrade/`, `aui.json` beside `src/index.ts` and in `tables/`, `aui-schema.aui.json`. everything else generated, the `aui.json` of folder examples under `comparisons/` too.

## How the examples are generated

- `npm run examples` runs `scripts/generate-examples.ts` (repo root's `scripts/`). edit the script, not the files it writes.
  - rerun writes identical files: made-up data from `scripts/lib/random-data.ts`, text formats from `scripts/lib/text-formats.ts`.
- script's `examples` array lists each as `{ file, data | text | raw | files, auiOptions, css, labels, schema, schemaFiles, blocks }` (`Example`, `scripts/examples/example.ts`). loop after it writes them through repo's Prettier config; `auiOptions` + `labels` (wording by language) become one `name.aui.json` (`scripts/examples/aui-file.ts`). what it lists comes from `scripts/examples/`:
  - `data.ts`: the made-up data, generators + fixed objects.
  - `pages.ts`: the Getting started pages, built with `markdown-page.ts`.
  - `messy-data.ts`: `messyData()` supplies `messy-data/`.
  - `core.ts`: core's functions loaded through Vite.
- `HUGE` names 100k-row `tables/huge-table.json`: written unformatted + gitignored -> fresh clone runs `npm run examples` once.
  - `scripts/repo/huge-example.spec.ts` holds it ignored + uncommitted.
  - `scripts/lib/huge-table.ts` reads it for checks + benchmarks.
- after its own examples, script runs each package's `scripts/generate-examples.ts` (`packages/music/scripts/`) - plugin's examples live in its package.
- core's schema inference + option formatting load through Vite's `runnerImport` (`scripts/examples/core.ts`) - they use Svelte runes.
- `.prettierignore` skips `messy-data/` + `markdown/` -> messy data stays messy, each markdown syntax stays as its tools write it.

## Rules here

- **no data from other projects or people**, whatever its license: generate an example of its shape ([../../AGENTS.md](../../AGENTS.md)).
- **core's + viewer's own code never import this package**, plugins neither; their specs may (`eslint.config.js`). only dependency is core.
- **shared `aui.json` labels word every field in Czech, Slovak, Ukrainian**, in English only where humanized key falls short (`labels.spec.ts`).
- **aui files + schema files that aren't examples never listed** (`labels.spec.ts`, `globs.spec.ts`, `examples.spec.ts`).

## Testing

All specs here run in node: `npx vitest run --project examples`.

- `examples.spec.ts`: labels by language, folder examples + their `aui.json`, schema files a schema reaches, XML category.
- `labels.spec.ts`: shared `aui.json` files' labels.
- `globs.spec.ts`: the globs against core's names, every aui file reads.
- `schema-from-data.spec.ts`: schema inferred from each example validates it, except the exceptions it counts.
- `added-fields.spec.ts`: copy with added fields over `65-orders-with-added-columns` + exchange-rates example.
- `messy-data.spec.ts`: `messy-data` examples read as they claim.
- `plugin-examples.spec.ts`: plugin's examples listed in their category's place.

Specs elsewhere that read examples (find: `grep -rl "examples/src/index\|@arbitrary-ui/examples" packages apps scripts`):

- viewer's rendering specs in `packages/viewer/src/render/`, `report.svelte.spec.ts`, `xml.svelte.spec.ts`, `themes/accessible.svelte.spec.ts`;
- `packages/shipped/src/accessibility.svelte.spec.ts`, over every example;
- `apps/cli/src/diff-files.spec.ts`, over a comparison folder;
- VS Code UI tests, which copy examples by path (`apps/vscode/ui-tests/harness.ts`);
- `scripts/check-*.ts` files.

renamed or removed example breaks them: grep its id first.
