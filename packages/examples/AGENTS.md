# packages/examples

The built-in example documents the app lists in its picker, with the hints, CSS, labels and schemas that belong to each, the loader that lists and reads them, and the specs that hold them to what they claim. The web app lists them; core's, the viewer's and other packages' specs use them as fixtures. The front door is `src/index.ts` (`examples()`, `exampleGroups()`, `loadExample()`).

## Where things are

- **The picker's list and how a file becomes an example**: `src/index.ts`. Its `import.meta.glob` calls pick files by extension and name. The `own` list adds the examples that aren't files (the UI's translations, `package.json`, its lock file, the hints schema) under `09-arbitrary-ui-files`. The naming convention (`examplesFrom`, `byOrder`, `displayName`) is in `packages/core/src/examples.ts`.
- **A new example**: a file in a category folder, `NN-name.<ext>` (`json`, `yaml`, `csv`, `tsv`, `log`, `jsonl`, `ndjson`, `xml`, `md`). A folder of files inside a category is one example, opened as a comparison.
  - Beside it: `name.hints.json`, `name.css`, `name.schema.json`, `name.labels.json` (every language), `name.cs.labels.json` (one language).
  - Words for fields: `labels.json` beside `src/index.ts` (every example), in a category folder, or in an example's folder. The nearest wins.
  - A schema's `$ref` targets (`common.schema.json`, `shipping-api.schema.json`) sit in the category and aren't examples.
- **A new category**: a folder `NN-name/`. The number orders it and is dropped from the displayed name. A plugin's category slots in by number when a host passes the plugin's examples (`plugin-examples.spec.ts`).
- **Written by hand**: `13-markdown/`, `04-comparisons/19-dependency-upgrade/`, and every `labels.json`. Everything else is generated.

## How the examples are generated

- `npm run examples` runs `scripts/generate-examples.ts` (in `product/scripts/`). Edit the script, not the files it writes. A rerun writes identical files: made-up data comes from `scripts/lib/random-data.ts`, text formats from `scripts/lib/text-formats.ts`.
- The script's `examples` array lists each as `{ file, data | text | raw | files, hints, css, labels, schema, schemaFiles }`. The loop after it writes them through the repo's Prettier config. `damagedData()` supplies `12-damaged-data/`.
- `HUGE` names the 100k-row `01-tables/07-huge-table.json`: written unformatted and gitignored, so a fresh clone runs `npm run examples` once. `scripts/repo/huge-example.spec.ts` holds it ignored and uncommitted; `scripts/lib/huge-table.ts` reads it for the checks and benchmarks.
- After its own examples the script runs each package's `scripts/generate-examples.ts` (`packages/music/scripts/`): a plugin's examples live in its package.
- Core's schema inference and hint formatting load through Vite's `runnerImport`, because they use Svelte runes.
- `.prettierignore` skips `12-damaged-data/` and `13-markdown/`, so damaged data stays damaged and each markdown syntax stays as its tools write it.

## Rules here

- **No data from other projects or people**, whatever its licence: generate an example of its shape ([../../AGENTS.md](../../AGENTS.md)).
- **Core's and the viewer's own code never import this package**, and plugins never do either; their specs may (`eslint.config.js`). Its only dependency is core.
- **Shared labels word every field in Czech, Slovak and Ukrainian**, and in English only where the humanized key falls short (`labels.spec.ts`).
- **`labels.json` and the schema files that aren't examples are never listed** (`labels.spec.ts`, `examples.spec.ts`).
- **Vitest's cache keeps the old list after an example is added, renamed or removed**: delete `node_modules/.vitest-cache/`.

## Testing

All specs here run in node: `npx vitest run --project examples`.

- `examples.spec.ts`: labels by language, folder examples and their `labels.json`, the schema files a schema reaches, the XML category.
- `labels.spec.ts`: the shared labels files.
- `schema-from-data.spec.ts`: a schema inferred from each example validates it, except the exceptions it counts.
- `added-fields.spec.ts`: the copy with added fields over `65-orders-with-added-columns` and the exchange-rates example.
- `damaged-data.spec.ts`: the `12-damaged-data` examples read as they claim.
- `plugin-examples.spec.ts`: a plugin's examples listed in their category's place.

Specs elsewhere that read examples (find them with `grep -rl "examples/src/index\|@arbitrary-ui/examples" packages apps scripts`):

- the viewer's rendering specs in `packages/viewer/src/render/`, `report.svelte.spec.ts`, `xml.svelte.spec.ts` and `themes/accessible.svelte.spec.ts`;
- `packages/shipped/src/accessibility.svelte.spec.ts`, over every example;
- `apps/cli/src/diff-files.spec.ts`, over a comparison folder;
- the VS Code UI tests, which copy examples by path (`apps/vscode/ui-tests/harness.ts`);
- the `scripts/check-*.ts` files.

A renamed or removed example breaks them: grep its id first.
