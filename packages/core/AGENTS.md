# packages/core

## Rules & boundaries

- **Import boundaries** (workers, plain Node scripts, and lazy loading rely on these):
  - Domain value files (`infer/values/money.ts`, `dates.ts`, etc.) import only _types_ from `infer/values.ts`, never values (`values.ts` imports them).
  - `infer/guards.ts` and `i18n/messages.ts` import nothing; `i18n/` imports nothing from `infer/`.
  - `infer/schema/schema-refs.ts` imports no options or translations (workers import it without UI).
  - `input/file-name.ts` and `license/key.ts` import nothing (plain Node scripts load them directly).
- `infer/file-names.ts` is the single source of truth for data file extensions, readers, and picker types (`readerKindOf`, `isDataName`, `pickerTypes`).
- `infer/jsonpath.ts` runs user regexes on a backtracking engine — callers must run it in a stoppable worker.
- `infer/formats/csv.ts` references `papaparse.d.ts` by comment instead of `@types/papaparse`, which would pull Node globals into every bundle.
- **PapaParse is patched** (`patches/papaparse+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - Preview / `delimiterOf` reads only the requested rows instead of splitting the whole text (upstream PR mholt/PapaParse#1196).
  - Greedy `skipEmptyLines` checks cells one by one instead of joining each row (upstream PR #1197).
  - `markQuoted` records quoted field indexes on `row.quoted` (`QuotedRow` in `papaparse.d.ts`) so `parseDelimited` distinguishes `""` from empty and `"NA"` from bare `NA`.
  - Drop each part once upstream ships it.
- `infer/unicode/` is third-party reference data for specs only — nothing ships, and its notice stays beside it.

## Testing

- Only browser spec here: `input/handoff.svelte.spec.ts` (all others run in Node).
- `infer/formats/csv-hostile.spec.ts` and `infer/formats/csv-conformance.spec.ts` use `it.fails` for known open gaps; fixing one makes `it.fails` fail, at which point it becomes `it`.
- Key test helpers: `infer/infer-testing.ts` (`EN_UTC`, `asTable`, `aliasBomb`), `infer/binary-testing.ts`, `i18n/catalog-testing.ts` (`catalogSpecs`), `license/key-testing.ts`, and `examples-testing.ts` (`hasExample` guards tests needing `huge-table.json` from `npm run examples`).
