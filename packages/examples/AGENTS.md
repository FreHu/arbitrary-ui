# packages/examples

Built-in example documents the app lists in its picker.

- each with its hints, CSS, labels, schemas
- loader that lists + reads them
- specs that hold them to what they claim
- web app lists them. core's, viewer's, other packages' specs use them as fixtures.

front door: `src/index.ts` (`examples()`, `exampleGroups()`, `loadExample()`).

## Where things are

- **picker's list + how a file becomes an example**: `src/index.ts`.
  - its `import.meta.glob` calls pick files by extension + name.
  - `own` list adds examples that aren't files (UI's translations, `package.json`, its lock file, hints schema) under `09-arbitrary-ui-files`.
  - naming convention (`examplesFrom`, `byOrder`, `displayName`): `packages/core/src/examples.ts`.
- **new example**: file in a category folder, `NN-name.<ext>` (`json`, `yaml`, `csv`, `tsv`, `log`, `jsonl`, `ndjson`, `xml`, `md`). folder of files inside a category = one example, opened as comparison.
  - plugin's binary file read through its kind of file (`.xlsx`): `examplesFrom`'s `opened` glob. `loadExample` reads it as an opened file + gives its document's JSON.
  - beside it: `name.hints.json`, `name.css`, `name.schema.json`, `name.labels.json` (every language), `name.cs.labels.json` (one language).
  - words for fields: `labels.json` beside `src/index.ts` (every example), in a category folder, or in an example's folder. nearest wins; example's own `name.labels.json` wins over all. plugin's examples folder reads its own the same way.
  - a schema's `$ref` targets (`common.schema.json`, `shipping-api.schema.json`) sit in the category, aren't examples.
- **a markdown page's blocks as files**: `blocks/<page>/<name>.<ext>`, with `<name>.hints.json` beside it rooted at the block. the generator writes every named block of a page it builds (`markdownPage`) there, and clears the folder each run. never listed as examples.
  - a spec that needs a tutorial's data reads its block file by itself, or the page with it inside. `blocks.spec.ts` holds each file to read as its block on the page does.
- **new category**: folder `NN-name/`. number orders it, dropped from displayed name (examples too; unnumbered ones follow alphabetically). plugin's category slots in by number when a host passes the plugin's examples (`plugin-examples.spec.ts`).
- **written by hand**: `13-markdown/`, `04-comparisons/19-dependency-upgrade/`, every `labels.json`. everything else generated.

## How the examples are generated

- `npm run examples` runs `scripts/generate-examples.ts` (repo root's `scripts/`). edit the script, not the files it writes.
  - rerun writes identical files: made-up data from `scripts/lib/random-data.ts`, text formats from `scripts/lib/text-formats.ts`.
- script's `examples` array lists each as `{ file, data | text | raw | files, hints, css, labels, schema, schemaFiles, blocks }` (`Example`, `scripts/examples/example.ts`). loop after it writes them through repo's Prettier config. what it lists comes from `scripts/examples/`:
  - `data.ts`: the made-up data, generators + fixed objects.
  - `pages.ts`: the Getting started pages, built with `markdown-page.ts`.
  - `messy-data.ts`: `messyData()` supplies `12-messy-data/`.
  - `core.ts`: core's functions loaded through Vite.
- `HUGE` names 100k-row `01-tables/07-huge-table.json`: written unformatted + gitignored -> fresh clone runs `npm run examples` once.
  - `scripts/repo/huge-example.spec.ts` holds it ignored + uncommitted.
  - `scripts/lib/huge-table.ts` reads it for checks + benchmarks.
- after its own examples, script runs each package's `scripts/generate-examples.ts` (`packages/music/scripts/`) - plugin's examples live in its package.
- core's schema inference + hint formatting load through Vite's `runnerImport` (`scripts/examples/core.ts`) - they use Svelte runes.
- `.prettierignore` skips `12-messy-data/` + `13-markdown/` -> messy data stays messy, each markdown syntax stays as its tools write it.

## Rules here

- **no data from other projects or people**, whatever its licence: generate an example of its shape ([../../AGENTS.md](../../AGENTS.md)).
- **core's + viewer's own code never import this package**, plugins neither; their specs may (`eslint.config.js`). only dependency is core.
- **shared labels word every field in Czech, Slovak, Ukrainian**, in English only where humanized key falls short (`labels.spec.ts`).
- **`labels.json` + schema files that aren't examples never listed** (`labels.spec.ts`, `examples.spec.ts`).

## Testing

All specs here run in node: `npx vitest run --project examples`.

- `examples.spec.ts`: labels by language, folder examples + their `labels.json`, schema files a schema reaches, XML category.
- `labels.spec.ts`: shared labels files.
- `schema-from-data.spec.ts`: schema inferred from each example validates it, except the exceptions it counts.
- `added-fields.spec.ts`: copy with added fields over `65-orders-with-added-columns` + exchange-rates example.
- `messy-data.spec.ts`: `12-messy-data` examples read as they claim.
- `plugin-examples.spec.ts`: plugin's examples listed in their category's place.

Specs elsewhere that read examples (find: `grep -rl "examples/src/index\|@arbitrary-ui/examples" packages apps scripts`):

- viewer's rendering specs in `packages/viewer/src/render/`, `report.svelte.spec.ts`, `xml.svelte.spec.ts`, `themes/accessible.svelte.spec.ts`;
- `packages/shipped/src/accessibility.svelte.spec.ts`, over every example;
- `apps/cli/src/diff-files.spec.ts`, over a comparison folder;
- VS Code UI tests, which copy examples by path (`apps/vscode/ui-tests/harness.ts`);
- `scripts/check-*.ts` files.

renamed or removed example breaks them: grep its id first.
