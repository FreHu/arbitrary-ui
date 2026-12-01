# packages/core

Part of viewer that reads + understands a document, no components: parsing, detection, formatting, options, search, filters, charts' data, comparisons, schemas, graphs, translations.

- every other package imports it by file (`@arbitrary-ui/core/infer/shape` = `src/infer/shape.ts`; `package.json` exports every `src/*.ts`).
- dependencies run one way: imports nothing above it (`eslint.config.js`).

front door: `src/infer/shape.ts` (`detectShape` decides what a document is: table, tree, pivot, text) + `src/infer/values.ts` (`formatValue` decides how each value reads). Options (`src/infer/aui.ts`, read from the aui file) steer both.

## Where things are

Paths under `src/`. `infer/` is flat; groups below are by concern.

### What a document is

- parsing text into a document: `infer/json.ts` (JSON, JSONC, big integers; `cut-json.ts` closes text that stopped partway), `infer/yaml.ts`, `infer/toml.ts` (TOML by smol-toml, dates kept as written; where a key sits and the comments describing it, line by line: `tomlComments`), `infer/csv.ts` (reading; `csv-field.ts` writes), `infer/xml.ts` (`xml-formats.ts`: the elements common formats always hold as lists), `infer/logs.ts`, `infer/markdown.ts` (`MarkdownDoc`; `markdown-tokens.ts` splits text into micromark's tokens, apart so a worker carries no more; with `markdown-sections.ts`, `callouts.ts`, `callout-containers.ts`; `markdown-options.ts` lets options name a block, ` ```csv #sales ` as `$.blocks.sales`; `markdown-embeds.ts`: which links embed the file beside the document they name, `[Timings](timings.csv "embed")` alone in its paragraph, its size limit, its options moved under its place; `wiki-links.ts` reads note apps' `[[links]]` and `![[embeds]]`, `wiki-links-html.ts` turns them into links, pictures and embeds, and other tools' `[[_TOC_]]` into its text as written; a table of contents marker alone in its paragraph (`[[_TOC_]]`, `[TOC]`, `[[toc]]`) is lifted out as a `contents` block; `heading-anchors.ts`: a heading's anchor as GitHub names it), `infer/graphql.ts`, `infer/openapi.ts`, `infer/aria.ts` (accessibility snapshots), `infer/code.ts` + `infer/highlight.ts` (code in strings, syntax tokens, base64 JSON in code decoded in place; the coloring alone, without the UI's words or a JSON formatter: `infer/syntax.ts`).
- the data an HTML page writes into itself (JSON-LD, SvelteKit's fetched responses, Next.js + Nuxt state, the TanStack Query + Apollo caches in them; Nuxt's devalue payload read back by `infer/nuxt-payload.ts`), and what its markup says about it (`PageHead`, made the Page entry by `headEntry`): `infer/page-data.ts` (`pageEntries`). the browser extension's side panel lists them; the command line's `page` reports them from a saved page.
- a key's words + heading: `infer/keys.ts` (`keyWords`, `humanizeKey`, `keyLabel`; a namespace prefix left out unless a sibling needs it, `prefixNeeded`).
- what OData puts on each record beside its data (`__metadata`, deferred links, `@odata.*` annotations), which a table starts hidden: `infer/odata.ts` (`odataColumns`); with what its v2 records write as text (`isODataRecord`: a decimal, read in `values.ts`; `edmTimeOfDay`, Edm.Time, shared with `xml.ts`'s Atom typing).
- wrappers replaced by what they wrap before anything shows: `infer/normalize.ts` (calls `typed.ts` for MongoDB, DynamoDB, Firestore, protobuf values; `graphql.ts` for connections), `infer/wire.ts` (guards + chunking before JSON), `infer/encoded.ts` + `infer/base64.ts` (base64, JWT, embedded JSON, images a string carries: one signature list for every way bytes arrive - base64, PostgreSQL hex, a character per byte - and Access's OLE wrapper taken off).
- what shape a value has: `infer/shape.ts` (`detectShape`, `ViewShape`, pivots, positional lists, titles, summaries).
- every view a value can take, the one the preview draws first: `infer/views.ts` (`viewsOf`: plugin views, a graph, a comparison, a heatmap, its shape last; each says whether the data shows below, folded or not at all). `shown-table.ts` asks it too.
  - `infer/structure.ts` is a different thing, similar name: outline of whole document, every list's items merged into one box per kind of object, built in one pass for structure panel.
- specialised shapes: `infer/graph.ts` (networks), `infer/axes.ts` (grids with sibling axes), `infer/candles.ts`, `infer/scatter.ts`, `infer/spread.ts` (box plots), `infer/bars.ts`, `infer/buckets.ts` (date buckets), `infer/tree.ts`.
- where a place sits in the text: `infer/locate.ts` (path to text range + back), `infer/markdown-sections.ts` (headings as place names), `infer/duplicates.ts` (repeated keys).

### How a value reads

- kinds, tones, order a value is read in: `infer/values.ts` (`formatValue`, `formatDerived`, formats the options ask for, `guess` = chain of readings, asks files below for each domain's).
- each domain's reading + formatting, beside it:
  - `infer/money.ts`: amount's currency (its key, paired field, row's), stated scales (`price_cents`, Stripe's minor units), money objects (`moneyOf`), token amounts, `formatMoney`.
  - `infer/markets.ts`: price + change keys, row's tick size, digits a price or amount keeps (`digitsFor`), leverages, compact volumes.
  - `infer/dates.ts`: keys that name a moment, epochs in unit a key states, ISO, Microsoft's `/Date(ms)/`, digit + Chinese dates, time zones, `relativeTime`, `toDate`. which text is a date (`ISO_DATE`, `msDateMoment`, `isDateText`): `infer/date-text.ts`, which imports nothing, for `structure.ts` too.
  - `infer/durations.ts`: durations as text (ISO 8601, Go, clocks), keys that name a span or its unit, `durationText`.
  - `infer/bytes-and-rates.ts`: `formatBytes`, bitrates, basis points.
  - `infer/media.ts`: media types, `statedType` + `asFile`, images by link, by path or carried in a string.
  - `infer/links.ts`: maps, sites, phone links, `linkTemplate` options, `shortUrl`.
  - `infer/code.ts`: code in strings (`codeIn`), laying it out.
  - `infer/hidden-chars.ts`: characters a reader can't see or tell apart (invisible, direction-turning, unusual spaces, controls, tag text, look-alike letters), `markHidden` splits text into runs to mark.
  - `infer/too-complex.ts`: a parse that gave up because the file is too complex (`TooComplexError`, `complexityOf`: parts repeating others, or nesting or a loop deeper than the parser follows), thrown by `parseResponse` in place of the parser's own error.
  - `infer/http-status.ts`: keys that hold an HTTP status, its class's tone, its reason phrase (from `statuses`). `values.ts` shows it as a chip, as it does a whole number under a key that names an enum (`ENUM_NUMBER_LAST`).
  - `infer/number-format.ts`: what they share: grouped decimals, digits the options set, percentages, numbers shown as written.
- what else it uses: `i18n/intl.ts` (cached `Intl` formatters), `infer/numerals.ts`, `infer/numeric-dates.ts`, `infer/typed-date.ts` (a day the reader types, in their locale's order or with the month as a word), `infer/periods.ts`, `infer/units.ts` (unit from key's suffix), `infer/convert.ts` (currency conversion), `infer/identifiers.ts` (IBAN, cards, hashes), `infer/semver.ts`, `infer/keys.ts` (field names as labels), `infer/mask.ts`.
- domain file imports only types from `values.ts`, never a value - `values.ts` imports them.
- kinds + file types plugins add are asked through `plugins.ts` (`valueKinds`, `fileTypes`, `pluginViews`).

### Options and labels

- option vocabulary, parsing, layering, labels per language: `infer/aui.ts`.
  - JSON Schema of aui files (`auiSchema()`, each value of an option explained on its own): `infer/aui-schema.ts`.
  - editing an aui file's text: `infer/aui-edit.ts`.
  - what an aui file can name in the data (field names, paths, a field's values) and where the cursor is typing a key: `infer/key-suggestions.ts`.
- what an option becomes in a table: `infer/project.ts` (paths, pulled-up fields, time spans), `infer/added-fields.ts` + `infer/shown-table.ts` (columns the page shows), `infer/data-copy.ts` (file's text again with those columns).
- a table split into its lists' objects (`unnest` option, Split into rows, the diagram's Open as table): `infer/unnest.ts` (`objectsUnder`: the rows, each starting with what it sits under, and where each came from; `placesMatching` walks a path pattern).
- options taken from a schema: `infer/schema.ts`.

### Tables: sort, filter, search, compare

- cells, sorting, aggregates, histograms, grouping, CSV/TSV export: `infer/table.ts`. HTML + Markdown tables a copy carries: `infer/copy-formats.ts`.
- the figures a column of numbers sums up to (count, mean, sample standard deviation, quartiles, p90/p95/p99, the decimals to show), for every place that shows them: `infer/summary.ts`, on d3-array.
- column's filter + its value counts: `infer/filters.ts`. the strip under a heading (shares of its values, or bars of how its numbers or dates spread, over the filter menu's rows): `infer/value-strip.ts`.
- searching rows: `infer/search.ts` (staged index). searching every value of a document: `infer/value-search.ts`. text folding for both: `infer/fold.ts`; number spellings: `infer/spelling.ts`.
- comparing: `infer/compare.ts` (what counts as the same), `infer/diff.ts` (row status), `infer/patch.ts` (JSON Patch + Markdown list of differences).

### JSON Schema

- validate + map errors to paths: `infer/validate.ts`; errors in reader's words: `infer/schema-errors.ts`; `oneOf` branches: `infer/variants.ts`; schema's `$ref`s: `infer/schema-refs.ts`; `$ref`/`@id` in data: `infer/refs.ts`.
- write schema from data: `infer/schema-from-data.ts`; file `infer-schema` + Export write: `infer/schema-file.ts`.

### Small shared helpers

- `infer/sample.ts`: how many rows a guess about the data reads (`SAMPLE_SIZE`: uniqueness, columns that start hidden, the structure's figures) and `firstSample`.
- `infer/guards.ts` (value predicates, branded types, plain-number + boolean patterns, path segments, URL schemes, `messageOf` for a thrown value, JSON Pointer decoding + encoding + walking: `pointerSegments`, `pointerOf`, `valueAtPointer`; own-field `valueAt`), `infer/time-units.ts` (minute, hour, day in ms), `infer/find.ts`, `infer/record.ts` (`recordOf`, `setOwn` safe from `__proto__`), `infer/memo.ts`, `infer/yaml-keys.ts` (property a YAML key names), `infer/children.ts`, `infer/binary.ts` (header reading for plugins).

### Reading files: `input/`

- which names are which data: `infer/file-names.ts`, the one table of data file extensions with their reader + picker type (`readerKindOf`, `isDataName`, `pickerTypes`). the name checks (`isYamlName` …), `isDataFile`, `parseResponse`, `combineData`, the web file picker follow it; VS Code's menu patterns list the same extensions.
- a name's parts: `input/file-name.ts` (`baseName`, `fileStem`, `extensionOf`, `extensionStart`; imports nothing, plain Node scripts load it).
- bytes to text: `input/decode.ts` (encoding detection); text to bytes: `input/encode.ts`.
- files beside the data, by name: `input/sidecar.ts` (naming), `input/read-beside.ts` (which are read, order, per host), `input/sidecar-options.ts` (what they make of the data, errors by file), `input/folder-path.ts`.
- set of files as one document: `input/combine.ts`. web app's document + what lies beside it: `input/work-files.ts`. zip writing: `input/zip.ts`.
- page-level plumbing: `input/handoff.ts` (extension to web app), `input/storage.ts` (guarded `localStorage`), `input/settle.ts`, `input/debounced.svelte.ts`.

### Words: `i18n/`

- `i18n/index.ts` (catalogs, `translator`). `i18n/messages.ts` (the source language, plugins' messages as they install; imports nothing, so installing a plugin or listing examples loads no catalog: `index.ts` joins the messages when it loads).
- `i18n/intl.ts` (numbers, dates, lists, names in reader's locale, through cached `Intl` formatters). `i18n/` imports nothing from `infer/`.
- `i18n/language.svelte.ts` (current language as state, `t`).
- `i18n/catalog-yaml.ts` + `i18n/arguments.ts` (read the YAML, find each message's arguments).
- catalogs = `en.yaml` + other languages' `.yaml`. `.json` beside them + `message-args.ts` written by `npm run i18n`.
- [i18n/README.md](src/i18n/README.md) is for translators.

### Top level

- `plugins.ts`: `Plugin` interface, install + lookup. `examples.ts`: examples list by naming convention. `site.ts`: deployed address.
- `license/key.ts`: license keys (`checkLicenseKey`, offline Ed25519 through Web Crypto), what a key allows (`brandRule`, `brandUnder`, `licensedTo`; `siteAllowed`, the sites only the tag checks), the built-in public keys (`LICENSE_PUBLIC_KEYS`: the one keys are issued with, a spare for when it leaks). specs sign their own keys with `license/key-testing.ts`. imports nothing: `scripts/license-key.ts` (keygen, issue) loads it under Node.

## Rules here

- `infer/guards.ts` imports nothing, `infer/schema-refs.ts` imports no options or translations - a worker imports them without the UI.
- `infer/jsonpath.ts` runs user regexes on backtracking engine -> callers run it in stoppable worker.
- `infer/csv.ts` carries `papaparse.d.ts` by reference comment - `@types/papaparse` would bring Node's globals into every program that includes core.
- PapaParse is patched (`patches/papaparse+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - a preview, and so the delimiter guess, reads only the rows it returns instead of splitting the whole text. `delimiterOf` relies on it. Upstream PR mholt/PapaParse#1196.
  - greedy `skipEmptyLines` checks cells one by one instead of joining each row. Upstream PR #1197.
  - `markQuoted`: a row with quoted fields lists their indexes as `row.quoted` (`QuotedRow` in `papaparse.d.ts`). `parseDelimited` tells `""` from an empty field, and a quoted `"NA"` from a bare one, by it. Not proposed upstream yet.
  - drop each part once upstream ships it.
- `infer/unicode/` = third-party reference data for specs only. nothing ships, its notice stays beside it.

## Testing

- run as [docs/testing.md](../../docs/testing.md) says. only browser spec here: `input/handoff.svelte.spec.ts`.
- `infer/hostile.spec.ts`: time budgets on hostile inputs. `infer/problematic.spec.ts` + `infer/positional.spec.ts`: awkward real-world shapes.
- `infer/csv-hostile.spec.ts`: CSV that tools upstream got wrong, by how hostile it is. `it.fails` marks a gap still open; a fix makes it fail, and becomes `it`.
- `infer/csv-conformance.spec.ts`: CSV against RFC 4180, the public CSV test suites' cases and what exporters write; `it.fails` the same way.
- helpers:
  - `infer/infer-testing.ts`: `EN_UTC` (pinned locale + zone), column/row/label builders, `asTable`, `aliasBomb` (YAML whose aliases expand to 9^9 entries).
  - `infer/binary-testing.ts`: `bytes` builds binary files part by part, `box` an MP4 box.
  - `i18n/catalog-testing.ts`: `catalogSpecs`, checks every package's catalogs pass.
  - `examples-testing.ts`: `exampleText` reads a file from `packages/examples`. huge example exists only after `npm run examples` -> test with `hasExample`.
- benchmarks (`*.bench.ts`): `npx vitest bench --run packages/core/src/infer/infer.bench.ts`; see [docs/development.md](../../docs/development.md).
