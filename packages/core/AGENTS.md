# packages/core

The part of the viewer that reads and understands a document, with no components: parsing, detection, formatting, hints, search, filters, charts' data, comparisons, schemas, graphs, translations. Every other package imports it by file (`@arbitrary-ui/core/infer/shape` is `src/infer/shape.ts`; `package.json` exports every `src/*.ts`). Its dependencies run one way: it imports nothing above it (`eslint.config.js`).

The front door is `src/infer/shape.ts` (`detectShape` decides what a document is: table, tree, pivot, text) with `src/infer/values.ts` (`formatValue` decides how each value reads). Hints (`src/infer/hints.ts`) steer both.

## Where things are

Paths are under `src/`. `infer/` is flat; the groups below are by concern.

### What a document is

- Parsing text into a document: `infer/json.ts` (JSON, JSONC, big integers; `cut-json.ts` closes text that stopped partway), `infer/yaml.ts`, `infer/csv.ts` (reading; `csv-field.ts` writes), `infer/xml.ts`, `infer/logs.ts`, `infer/markdown.ts` (`MarkdownDoc`, with `markdown-sections.ts`, `callouts.ts`, `callout-containers.ts`), `infer/graphql.ts`, `infer/openapi.ts`, `infer/aria.ts` (accessibility snapshots), `infer/code.ts` and `infer/highlight.ts` (code in strings, syntax tokens).
- Wrappers replaced by what they wrap before anything shows: `infer/normalize.ts` (calls `typed.ts` for MongoDB, DynamoDB, Firestore and protobuf values, and `graphql.ts` for connections), `infer/wire.ts` (guards and chunking before JSON), `infer/encoded.ts` and `infer/base64.ts` (base64, JWT, embedded JSON).
- Which view a value gets: `infer/shape.ts` (`detectShape`, `ViewShape`, pivots, positional lists, titles, summaries). `infer/structure.ts` is a different thing with a similar name: the outline of a whole document with every list's items merged into one box per kind of object, built in one pass for the structure panel.
- Specialised shapes: `infer/graph.ts` (networks), `infer/axes.ts` (grids with sibling axes), `infer/candles.ts`, `infer/scatter.ts`, `infer/spread.ts` (box plots), `infer/bars.ts`, `infer/buckets.ts` (date buckets), `infer/tree.ts`.
- Where a place sits in the text: `infer/locate.ts` (path to text range and back), `infer/markdown-sections.ts` (headings as place names), `infer/duplicates.ts` (repeated keys).

### How a value reads

- Kinds, tones and the order a value is read in: `infer/values.ts` (`formatValue`, `formatDerived`, the hinted formats, and `guess`, the chain of readings, which asks the files below for each domain's).
- Each domain's reading and formatting, beside it:
  - `infer/money.ts`: an amount's currency (its key, a paired field, the row's), stated scales (`price_cents`, Stripe's minor units), money objects (`moneyOf`), token amounts, `formatMoney`.
  - `infer/markets.ts`: price and change keys, a row's tick size, the digits a price or amount keeps (`digitsFor`), leverages and compact volumes.
  - `infer/dates.ts`: keys that name a moment, epochs in the unit a key states, ISO, digit and Chinese dates, time zones, `relativeTime`, `toDate`.
  - `infer/durations.ts`: durations as text (ISO 8601, Go, clocks), keys that name a span or its unit, `durationText`.
  - `infer/bytes-and-rates.ts`: `formatBytes`, bitrates, basis points.
  - `infer/media.ts`: media types, `statedType` and `asFile`, images by link, by path or carried in a string.
  - `infer/links.ts`: maps, sites and phone links, `linkTemplate` hints, `shortUrl`.
  - `infer/code.ts`: code in strings (`codeIn`), and laying it out.
  - `infer/number-format.ts`: what they share: grouped decimals, hinted digits, percentages, numbers shown as written.
- What else it uses: `i18n/intl.ts` (cached `Intl` formatters), `infer/numerals.ts`, `infer/numeric-dates.ts`, `infer/periods.ts`, `infer/units.ts` (unit from a key's suffix), `infer/convert.ts` (currency conversion), `infer/identifiers.ts` (IBAN, cards, hashes), `infer/semver.ts`, `infer/keys.ts` (field names as labels), `infer/mask.ts`.
- A domain file imports only types from `values.ts`, never a value: `values.ts` imports them.
- Kinds and file types that plugins add are asked through `plugins.ts` (`valueKinds`, `fileTypes`, `structureViews`).

### Hints and labels

- The hint vocabulary, parsing, layering and labels per language: `infer/hints.ts`. The JSON Schema of hints files (`hintsSchema()`, each value of an option explained on its own): `infer/hints-schema.ts`. Editing a hints file's text: `infer/hints-edit.ts`.
- What a hint becomes in a table: `infer/project.ts` (paths, pulled-up fields, time spans), `infer/added-fields.ts` and `infer/shown-table.ts` (the columns the page shows), `infer/data-copy.ts` (the file's text again with those columns).
- Hints taken from a schema: `infer/schema.ts`.

### Tables: sort, filter, search, compare

- Cells, sorting, aggregates, histograms, grouping, CSV/TSV export: `infer/table.ts`.
- A column's filter and its value counts: `infer/filters.ts`.
- Searching rows: `infer/search.ts` (staged index). Searching every value of a document: `infer/value-search.ts`. Text folding for both: `infer/fold.ts`; number spellings: `infer/spelling.ts`.
- Comparing: `infer/compare.ts` (what counts as the same), `infer/diff.ts` (row status), `infer/patch.ts` (JSON Patch and Markdown list of differences).

### JSON Schema

- Validate and map errors to paths: `infer/validate.ts`; errors in the reader's words: `infer/schema-errors.ts`; `oneOf` branches: `infer/variants.ts`; a schema's `$ref`s: `infer/schema-refs.ts`; `$ref`/`@id` in data: `infer/refs.ts`.
- Write a schema from data: `infer/schema-from-data.ts`; the file that `infer-schema` and Export write: `infer/schema-file.ts`.

### Small shared helpers

- `infer/guards.ts` (value predicates, branded types, the plain-number and boolean patterns, path segments and URL schemes, `messageOf` for a thrown value), `infer/time-units.ts` (a minute, an hour and a day in ms), `infer/find.ts`, `infer/record.ts` (`recordOf`, `setOwn` safe from `__proto__`), `infer/memo.ts`, `infer/yaml-keys.ts` (the property a YAML key names), `infer/children.ts`, `infer/binary.ts` (header reading for plugins).

### Reading files: `input/`

- Bytes to text: `input/decode.ts` (encoding detection); text to bytes: `input/encode.ts`.
- Files beside the data, by name: `input/sidecar.ts` (naming), `input/read-beside.ts` (which are read, in what order, per host), `input/sidecar-hints.ts` (what they make of the data, with errors by file), `input/folder-path.ts`.
- A set of files as one document: `input/combine.ts`. The web app's document with what lies beside it: `input/work-files.ts`. Zip writing: `input/zip.ts`.
- Page-level plumbing: `input/handoff.ts` (extension to web app), `input/storage.ts` (guarded `localStorage`), `input/settle.ts`, `input/debounced.svelte.ts`.

### Words: `i18n/`

- `i18n/index.ts` (catalogs, `translator`), `i18n/intl.ts` (numbers, dates, lists and names in the reader's locale, through cached `Intl` formatters; `i18n/` imports nothing from `infer/`), `i18n/language.svelte.ts` (the current language as state, `t`), `i18n/source.ts` and `i18n/arguments.ts` (read the YAML, find each message's arguments). Catalogs are `en.yaml` and the other languages' `.yaml`; the `.json` beside them and `message-args.ts` are written by `npm run i18n`. [i18n/README.md](src/i18n/README.md) is for translators.

### Top level

- `plugins.ts`: the `Plugin` interface, install and lookup. `examples.ts`: the examples list by naming convention. `site.ts`: the deployed address.

## Rules here

- `infer/guards.ts` imports nothing, and `infer/schema-refs.ts` imports no hints or translations: a worker imports them without the UI.
- `infer/jsonpath.ts` runs user regexes on a backtracking engine: callers run it in a stoppable worker.
- `infer/csv.ts` carries `papaparse.d.ts` by a reference comment: `@types/papaparse` would bring Node's globals into every program that includes core.
- `infer/unicode/` holds third-party reference data for specs only; nothing ships, and its notice stays beside it.

## Testing

- `*.spec.ts` run in Node. Specs that render or use the page (`*.svelte.spec.ts`, here only `input/handoff.svelte.spec.ts`) run in Chromium with `--project browser`.
- `infer/hostile.spec.ts` holds time budgets on hostile inputs; `infer/problematic.spec.ts` and `infer/positional.spec.ts` cover awkward real-world shapes.
- Helpers: `infer/testing.ts` (`EN_UTC` pinned locale and zone; column, row and label builders; `asTable`), `infer/binary-testing.ts` (`bytes` builds binary files part by part), `i18n/catalog-testing.ts` (`catalogSpecs`, the checks every package's catalogs pass), `testing.ts` (`exampleText` reads a file from `packages/examples`; the huge example exists only after `npm run examples`, test with `hasExample`).
- Benchmarks (`*.bench.ts`): `npx vitest bench --run packages/core/src/infer/infer.bench.ts`; see [docs/development.md](../../docs/development.md).
- This folder's node specs: `npx vitest run --project core`.
