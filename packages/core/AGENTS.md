# packages/core

## Rules & boundaries

- **Import boundaries** (workers, plain Node scripts, and lazy loading rely on these):
  - Domain value files (`infer/values/money.ts`, `dates.ts`, etc.) import only _types_ from `infer/values.ts`, never values (`values.ts` imports them).
  - `infer/guards.ts` and `i18n/messages.ts` import nothing; `i18n/` imports nothing from `infer/`.
  - `infer/schema/schema-refs.ts` imports no options or translations (workers import it without UI).
  - `input/file-name.ts`, `license/key.ts` and `changelog/changelog.ts` import nothing (plain Node scripts load them directly).
- `i18n/touch-words.ts`: under a finger (`pointer: coarse`) `translator` drops the keys a message names: in parentheses, as a later sentence starting with a chord, or as a last `· Esc …` facet. A new message writes its key in one of those places; a key drawn on its own takes the viewer's `.keys-only`.
- `infer/sample.svelte.ts` holds how many items a guess reads, as `$state` the display settings set (`setSampleSize`). Read `sampleSize()` or `firstSample` inside a `$derived`, so a view follows the setting; a walk reads it once at its start.
- `infer/file-names.ts` is the single source of truth for data file extensions, readers, and picker types (`readerKindOf`, `isDataName`, `pickerTypes`).
- **Sidecars & companions**:
  - Sidecars (`input/sidecar.ts`, `sidecarNames`, `documentOptions`): our files beside the data (`*.aui.json`, CSS, schema, folder `aui.json`). Users read "the aui file, CSS and schema beside the data"; `--data-only` skips them.
  - Companions: data files joined by name (`song.lrc` beside `song.mp3`, `companionName`).
  - `input/open-together.ts` (`openTogether`): combines files opened together, returning text, the lone data file's name, file links, comparison aui file, `compare` rules + sources, layered options, and problems; hosts do not combine or layer them.
- **`infer/as-shown.ts`**: turns a parsed document into what the page shows (`blocks` -> masks -> `select` -> unwrap -> `$ref`, so a query compares the mask text; `masked-text.ts` and, for JSON and YAML, `masked-values.ts` write the masks into a text as written, for diffs and the files an export holds).
  - Preview, exports, zip, markdown embeds, and CLI print commands all go through it; callers needing more build on its steps.
  - ESLint (`scripts/eslint/through-as-shown.js`) restricts `maskValue`, `normalize`, and `normalizeRefs` to it and specs.
- `input/file-warnings.ts`: what is wrong with a data file as read, in the page's words. The page's CSV strips and key marks take theirs from it, and so do the command line and an exported page: a new warning about a file goes there.
- **Aui file options** (`OPTIONS` in `infer/aui-options.ts`, builders in `aui-option.ts`: `text`, `flag`, `whole`, `oneOf`, `column`, `custom`):
  - **A new setting goes inside `"$"`, never beside it.** Every other key of an aui file, and of an entry of its `files`, names a field, whatever its value is. An option of the document alone takes `root: true`. One about the file, not how the data shows (`files`, `match`, `schema`), goes in `infer/file-settings.ts`, and `readAui` keeps it out of the options. `aui.spec.ts` ("a key outside "$"") and `aui-schema.spec.ts` hold both to it.
  - Single source for reader errors, JSON Schema rules, and mapped types (`WrittenOptions`, `FieldOptions` in `aui.ts`).
  - `OPTION_TEXTS` (`aui-schema.ts`) holds editor descriptions separately so `readAui` doesn't bundle them; typed by option/value.
  - `npm run aui-options` (`infer/aui-options-table.ts`) updates `docs/aui-options.csv` (checked by `shipped/src/aui-options-table.spec.ts`).
  - `aui-options.spec.ts` checks every option's examples against both `readAui` and `vscode-json-languageservice` (`valid`, `invalid`, and `readerOnly` for checks JSON Schema can't express like time zones or JSONPath).
- `infer/json-columns/` packs JSON text by column, for an exported page (`viewer/src/export/page.ts`). `format.ts` describes the format; change it freely, as each page carries its own `unpack.ts`. Text in, the same text out: the random documents in its spec hold it to that.
- `infer/jsonpath.ts` runs user regexes on a backtracking engine — callers must run it in a stoppable worker.
- **`json-p3` is patched** (`patches/json-p3+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)) so a filter compares integers past 2^53 exactly: an integer literal past 2^53 reads as a BigInt, and `==`, `<` and `>` take a BigInt beside a number. Unpatched, `?@.id == 12345678901234567890` also found every id rounding to the same double, and ordering such ids was off by up to 2048. Both of its builds are patched: the default one and the one its `browser` field names. The patch stays local: RFC 9535 builds on I-JSON, whose numbers are doubles, so json-p3 behaves as its spec says. Don't propose it upstream; re-apply it when json-p3 is upgraded.
- **PapaParse is vendored** (`src/vendor/papaparse/`, from 5.7.2, MIT; [docs/development.md](../../docs/development.md#vendored-code)): only its string parser is used, and our changes are ours to make, not patches waiting on upstream. What differs from upstream:
  - Preview / `delimiterOf` reads only the requested rows instead of splitting the whole text (also proposed upstream, mholt/PapaParse#1196).
  - Greedy `skipEmptyLines` checks cells one by one instead of joining each row (proposed upstream, #1197).
  - `markQuoted` records quoted field indexes on `row.quoted` (`QuotedRow` in `vendor/papaparse/papaparse.ts`) so `parseDelimited` distinguishes `""` from empty and `"NA"` from bare `NA`.
  - `quoteAfterSpaces` reads spaces after a delimiter then a quote as a quoted field (`1, "x,y"`), when the field closes as a quoted one does; else as written.
  - `fieldPositions` gives each row where its fields sit (`ranges`). `delimitedLayout` hands them on as each row's `fields`, which editing a cell and Alt+click use: core keeps no second tokenizer to find fields in the text.
  - The delimiter guess reads the first 256 KB only; a closing quote followed by spaces up to the end of the text closes the field (upstream PR #1178).
  - A quote not doubled at a quoted value's end (`"Smart Tv 43"";"4201"`) is the value's own, the next quote closing the field, where a quote that opens text follows the delimiter or line break: no writer that doubles quotes writes that.
  - Upstream's fixes don't reach it by themselves: check PapaParse's `CHANGELOG.md` ("Security Fixes") before a release. Its own test cases for the options kept run in `papaparse.spec.ts` (`upstream-cases.json`, written by `scripts/papaparse-cases.ts`).
  - `papaparse-oracle.spec.ts` compares it with PapaParse as it was before vendoring (`oracle-5.7.2.js`, specs only) on random text. A change on purpose goes in its `intended` list.
- **`micromark` is held at 4.0.2** ([docs/development.md](../../docs/development.md#held-back-versions)). 4.0.3 made block quotes and nested lists quadratic: a 39 KB file of block quotes takes 2.5 s to read under 4.0.3, past the worker's 2 s limit, and 0.17 s under 4.0.2 ([micromark#246](https://github.com/micromark/micromark/issues/246)).
  - Held by an exact pin in `package.json`, and by `scripts/repo/held-versions.spec.ts`, which fails when the pin, the lockfile or the installed copy says another version. A sweep that bumps every dependency fails there.
  - `micromark-core-commonmark` stays at 2.0.4, as npm installs it. It keeps the fix for many closing brackets in links, which the footnote extension's fix ([micromark-extension-gfm-footnote#7](https://github.com/micromark/micromark-extension-gfm-footnote/pull/7)) needs. Its cost: setext headings (`a` over `=`) stay quadratic, as that slowdown is in core 2.0.4.
  - The HTML is the same under 4.0.2 as under 4.0.3.
  - Lift it once micromark releases the fix for #246 ([micromark#249](https://github.com/micromark/micromark/pull/249) or one like it): upgrade, drop its entry in `held-versions.spec.ts`, then open the slow files of the markdown hostile-input set to check block quotes and lists stay fast.
- **A day, month or hour taken from a cell's date goes through `shownTimes`** (`infer/values/shown-time.ts`), then `periodKey`: it reads the date as its cell shows it. `toDate` gives the moment, whose day in the reader's zone is another one for a time written without a zone. Exception: the weekday × hour heatmap and its filter count a time on the clock it is written in (`shapes/week-hours.ts`).
- **An amount written as text (`"9.50"`, `PT45M`, `9%`, `1,234.50`) is read by its column's `textsOf`** (`infer/shown-amounts.ts`), by the type its cells show or `format` forces. A column has one type, told from all of its cells: don't decide it from the first rows, nor let one odd cell decide. A figure counts the kind most of the rows it is over have (`readsOver`). Random columns hold both to it: `random-columns.spec.ts` here and in the viewer. `figures-kept.spec.ts` holds totals to what 0.20.0 wrote. Two texts are ordered by `compareTexts` (`infer/text-order.ts`), in a sorted column and in a formula alike. Totals, filters and charts take the column's reader from `textAmounts` (`ColumnReads`, a table's `readsOf`): `amountIn` alone leaves such cells out.
- **What is an IP address is told by `infer/values/ip.ts` alone**: it keeps one from reading as a number, shows it, and orders it (`addressKey`). Whether a column holds addresses, or versions that look alike (`1.2.3.4`), is told from all its cells (`ColumnTexts`).
- **What a column is, `columnType` says (`column-type.ts`), once and from all its rows**: its options with what its values settle (a percentage's scale, clocks in minutes, versions, years among dates), what most cells hold, its scale and unit and who stated them, and what reads its cells. The table, `report`, filters, charts and formulas all ask it. Don't decide any of it from a first row, a sample or a name on the spot. A cell that contradicts the type fails or is left out in its own row, and changes nothing for the others.
- **A column has one scale: how much one written number stands for** (`scaleIn` in `money.ts`, `columnScale` over rows). A `multiplier` states it, and a name in cents or micros, minor units and Stripe's objects are guesses that a stated one replaces. The scale of minor units follows each row's currency.
- **An amount in the units the reader sees comes from `cellAmounts`** (`infer/shown-amounts.ts`): 12.5 with its currency for the 1250 of `total_cents`. Conversion goes by it. `amountIn` and `textAmounts` give the file's own number, which totals add up and `formatDerived` scales. The cell takes the scale from the same `wholeAmount` (`money.ts`).
- **A figure worked out from a column (a total, a bar, a tick) is written by `formatDerived`**, never by `formatValue`, which would guess its kind again from its size. A format that writes a unit or a scale marks what it returns `stated`, so the figure gets the same. `infer.spec.ts` ("a total of one item reads as its cell") lists them: add a new one there.
- **Formulas** (`infer/formula/`): see [infer/formula/AGENTS.md](src/infer/formula/AGENTS.md).
- `infer/unicode/` is third-party reference data for specs only — nothing ships, and its notice stays beside it.
- **Syntax highlighting (twinkleplop)** (`infer/values/syntax.ts`, `twinkle.ts`):
  - Colors languages in `twinkle-languages.ts`, XML via HTML, CSV/TSV and Mermaid via our own grammars (Mermaid: `twinkle-mermaid.ts`, the layer every kind shares), ICU messages via `icu.ts`; others show plain.
  - `icu.ts` is a scanner, not a grammar: `Primitive.svelte` colors ICU text in place with `icuTokens`, so a catalog's cells color without loading the lazy chunk.
  - `syntaxHtml` (`to_lines` in `twinkleHtml`) emits `span.l` per line with `au-syntax-<kind>` classes; `SyntaxRender` handles overlays/line numbers, and `highlight.ts` swaps base64 JSON spans after tokenizing.
  - Lazy-loaded (~76 KB gzipped) on first use (`syntax-loader.svelte.ts`) or markdown code read (`prepareSyntax`); keep `syntaxHtml` and `syntaxTokens` inside `$derived`.
  - `goto` in a grammar does not consume input — self-looping states hang vitest; test new grammars with awkward inputs (empty, `\n`/`\r\n`, unclosed quotes) under `timeout`.

## Testing

- Only browser spec here: `input/handoff.svelte.spec.ts` (all others run in Node).
- `infer/formats/csv-hostile.spec.ts` and `infer/formats/csv-conformance.spec.ts` use `it.fails` for known open gaps; fixing one makes `it.fails` fail, at which point it becomes `it`.
- Key test helpers: `infer/infer-testing.ts` (`EN_UTC`, `asTable`, `aliasBomb`), `infer/binary-testing.ts`, `i18n/catalog-testing.ts` (`catalogSpecs`), `license/key-testing.ts`, and `examples-testing.ts` (`hasExample` guards tests needing `huge-table.json` from `npm run examples`).
