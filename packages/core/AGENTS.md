# packages/core

## Rules & boundaries

- **Import boundaries** (workers, plain Node scripts, and lazy loading rely on these):
  - Domain value files (`infer/values/money.ts`, `dates.ts`, etc.) import only _types_ from `infer/values.ts`, never values (`values.ts` imports them).
  - `infer/guards.ts` and `i18n/messages.ts` import nothing; `i18n/` imports nothing from `infer/`.
  - `infer/schema/schema-refs.ts` imports no options or translations (workers import it without UI).
  - `input/file-name.ts` and `license/key.ts` import nothing (plain Node scripts load them directly).
- `infer/sample.svelte.ts` holds how many items a guess reads, as `$state` the display settings set (`setSampleSize`). Read `sampleSize()` or `firstSample` inside a `$derived`, so a view follows the setting; a walk reads it once at its start.
- `infer/file-names.ts` is the single source of truth for data file extensions, readers, and picker types (`readerKindOf`, `isDataName`, `pickerTypes`).
- **A sidecar** (`input/sidecar.ts`, `sidecarNames`, `documentOptions`) is a file of ours beside the data that says how to show it: its aui file, its CSS, its schema, and the folder's `aui.json`.
  - A **companion** is different: another data file joined to it by name (`song.lrc` beside `song.mp3`, `companionName`).
  - **Files opened together** go through `input/open-together.ts` (`openTogether`). It returns the text, the way back to each file, the comparison's own aui file, the `compare` rules that apply and the aui files they come from, the layered options and one problem list. A host reads the files and shows the problems. It doesn't combine or layer them itself.
  - The word is for code only. Users read "the aui file, CSS and schema beside the data"; the CLI's `--data-only` skips them all.
- **`infer/as-shown.ts` turns a parsed document into what the page shows**: markdown block names placed, the `select` query's matches taken on the values as written, masks at each part's place in the document (two texts compared masked as written, through `maskedText` and `masked-text.ts`), then wrappers unwrapped and `$ref`s resolved.
  - Preview, exported pages, zipped files, markdown embeds and every command printing what the page shows go through it. A caller that needs more (Preview's values as written, the CLI's raw paths) builds on its steps; it doesn't copy them.
  - Lint (`scripts/eslint/through-as-shown.js`) lets only it and specs import `maskValue`, `normalize` and `normalizeRefs`.
- **Each aui file option is defined once**, in `OPTIONS` (`infer/aui-options.ts`), with the builders in `aui-option.ts` (`text`, `flag`, `whole`, `oneOf`, `column`, `custom`):
  - The definition gives its reader (readAui's errors come from it), its JSON Schema rules and its type. `WrittenOptions` and `FieldOptions` are mapped from `OPTIONS`, so a new option needs nothing else in `aui.ts`.
  - Its words are in `OPTION_TEXTS` (`aui-schema.ts`), laid out as its rules are. They're typed by option and, for fixed values, by value, so a missing one fails to compile. They stay out of the definitions, so readAui doesn't carry them into every host.
  - `infer/aui-options-table.ts` turns the schema into `docs/aui-options.csv`. `npm run aui-options` writes the file, and `shipped/src/aui-options-table.spec.ts` fails while it is behind.
  - Every option carries examples. `aui-options.spec.ts` runs them through readAui and through the editor's own checker (`vscode-json-languageservice`): both take `valid`, both refuse `invalid`, and only readAui refuses `readerOnly`. Use `readerOnly` only for a check JSON Schema can't express, such as a time zone or a JSONPath query.
- `infer/jsonpath.ts` runs user regexes on a backtracking engine — callers must run it in a stoppable worker.
- `infer/formats/csv.ts` references `papaparse.d.ts` by comment instead of `@types/papaparse`, which would pull Node globals into every bundle.
- **PapaParse is patched** (`patches/papaparse+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - Preview / `delimiterOf` reads only the requested rows instead of splitting the whole text (upstream PR mholt/PapaParse#1196).
  - Greedy `skipEmptyLines` checks cells one by one instead of joining each row (upstream PR #1197).
  - `markQuoted` records quoted field indexes on `row.quoted` (`QuotedRow` in `papaparse.d.ts`) so `parseDelimited` distinguishes `""` from empty and `"NA"` from bare `NA`.
  - `quoteAfterSpaces` reads spaces after a delimiter then a quote as a quoted field (`1, "x,y"`), when the field closes as a quoted one does; else as written.
  - Drop each part once upstream ships it.
- **Formulas** (`infer/formula/`) are a language of our own: a cut-down JavaScript expression with paths into nested data (`lines[qty > 5].total`).
  - `syntax.ts` reads the text into a tree and never throws: a mistake is a problem with its place, a missing part a `missing` node, and what is left open at the end is closed. So a formula still being typed has a tree that completion reads (`complete.ts`).
  - `functions.ts` is the fixed list of functions. `x.f(y)` is `f(x, y)`; whether a call takes a list whole or reads each item depends only on that list.
  - `shapes.ts` guesses what each field holds from its values, nested records and lists included.
  - `compile.ts` turns the tree into nested closures once, so a run walks no tree and compiles no code. What can be refused before any item is refused there (an unknown function, a pattern that could freeze the page); what fails for one item throws a `FormulaFault`, caught per item by `run.ts`.
  - `values.ts` holds days, moments, durations and money. Data writes them as text and objects, so a value is read as one where an operation needs it (`typed`). An empty value spreads through arithmetic and comparisons, as in SQL.
  - Formulas read what the table shows: an amount beside a currency (or a nested one beside the row's) is money, a number column named as a moment (`time`) is moments. `table.ts` does it for the table's columns, `compile.ts` (`nestedField`) for fields inside them. A sum of a list's amounts with none filled is zero in the item's currency (`compile.ts`), so the column stays money.
  - `added-formulas.ts` offers the formulas a column's menu adds (a list's total, count and span, the time since the item before or between two dates). `columns` keeps only nested fields and joined lists (`added-columns.ts`).
  - `check.ts` notes what would go wrong before a formula runs, from what the fields hold (`shapes.ts`): a name no field has, an Excel function, `lines.sku` without `[]`, a condition that isn't true or false, a text that matches a value only in case. A note carries its fix where one is clear. Notes guide; only `compile.ts` refuses.
  - `library.ts` does what each function in `functions.ts` does. A new function goes in both, and in the spec.
  - Keep the fast paths in `compile.ts` (two numbers compared on the spot, a written list built once): `filters-vs-formulas.bench.ts` holds a formula to about 1.5 times the column filter it means.
- `infer/unicode/` is third-party reference data for specs only — nothing ships, and its notice stays beside it.
- **Code is colored by twinkleplop** (`infer/values/syntax.ts`, `twinkle.ts`):
  - Its grammars color the languages `twinkle-languages.ts` names, XML through HTML's, and CSV and TSV by column with a grammar of ours. Any other language shows plain.
  - `syntaxHtml` renders through twinkleplop's renderer (`to_lines` in `twinkleHtml`): a `span.l` per line, each token's `au-syntax-<kind>` class added by a token hook. Marked ranges and lines (its overlays) and line numbers come through `SyntaxRender`. The base64 JSON swap (`highlight.ts`) marks a string token in the hook and replaces its span afterwards.
  - It is about 76 KB gzipped, so it loads on first use (`syntax-loader.svelte.ts`), or when a markdown document with code is read (`prepareSyntax`). Code shows plain until then and colors once it arrives: keep `syntaxHtml` and `syntaxTokens` called inside a `$derived`.
  - In a twinkleplop grammar, `goto` switches state without consuming the character: a state that `goto`s itself on a character loops forever and freezes the page. Give a new grammar a spec of awkward inputs (empty, line breaks of both kinds, an unclosed quote), and run it under `timeout`: a synchronous loop hangs vitest past its own time limit.

## Testing

- Only browser spec here: `input/handoff.svelte.spec.ts` (all others run in Node).
- `infer/formats/csv-hostile.spec.ts` and `infer/formats/csv-conformance.spec.ts` use `it.fails` for known open gaps; fixing one makes `it.fails` fail, at which point it becomes `it`.
- Key test helpers: `infer/infer-testing.ts` (`EN_UTC`, `asTable`, `aliasBomb`), `infer/binary-testing.ts`, `i18n/catalog-testing.ts` (`catalogSpecs`), `license/key-testing.ts`, and `examples-testing.ts` (`hasExample` guards tests needing `huge-table.json` from `npm run examples`).
