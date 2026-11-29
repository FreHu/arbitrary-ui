# apps/cli

`arbitrary-ui` command: one Node file. Turns data file (+ what lies beside it) into exported page, report, query results, schema or diff.

- nothing imports it. `vite.config.ts` bundles it into `build/cli.mjs`.
- front door: `src/cli.ts`.
- use: [docs/cli.md](../../docs/cli.md). build: [docs/development.md](../../docs/development.md).

## Where things are

- **Command, its flags, help text**: `src/cli.ts`.
  - `HELP` = usage text. `COMMANDS` maps each first word to its `*Command` function, which reads flags through `parse` + its one file through `oneFile`.
  - shared flags build on each other:
    - `OUT_FLAG`
    - `SOURCE_FLAGS` (options, sidecars)
    - `READ_FLAGS` (+ schema)
    - `PAGE_FLAGS` (export + report: language, locale, zone, keys, select)
  - each set read by `readOptions` or `pageOptions`. New command takes the set it needs instead of listing flags again.
  - `textArg` + `schemaArg` read a flag's file, stdin (`-`) or inline JSON. `emit` writes to `-o` or stdout.
- **How a data file is read** (files beside the data, `--options` laid over them, labels, themes, `--select`, schema warnings): `src/export-file.ts`. `ReadOptions` = what every reading command takes, `readDocument` = shared reader, `exportFile` builds page's document from it.
- **Exported page itself**: page template = `packages/viewer/src/export/page.ts`, renderer = `apps/web/src/export/`, not here. CLI calls `exportHtml` with renderer text built in.
- **`report`**: computed by `reportOf` in `packages/viewer/src/report.ts`, called from `reportCommand`.
- **`page`**: `src/page-file.ts`. `pageFacts` parses a saved page with parse5 into the facts core's `infer/page-data.ts` reads, the same the browser extension's `relay.js` gathers from a live page; `pageReport` groups core's entries as JSON.
- **`select` + `search`**: `src/query-file.ts` (`selectFile`, `searchFile`: path, line, value of each match). Matching is core's (`jsonpath`, `value-search`).
- **`add-fields`**: `src/add-fields-file.ts` (copy's logic is core's `infer/data-copy`).
- **`diff`**: `src/diff-files.ts` (`DIFF_FORMATS`, `diffFiles`).
- **`infer-schema`**: `src/infer-schema.ts`, thin wrapper over core's schema inference.
- **What build bakes in** (export renderer, aui file's schema, notices): `vite.config.ts`, `cli-assets` plugin; types in `src/assets.d.ts`.

## Rules here

- Bundle = one Node 22 file, no dependencies: workspace packages bundled in (`ssr.noExternal`), nothing may be read from repo at run time. Anything command needs at run time goes in through `virtual:cli-assets`.
- Build needs export renderer built first. `vite.config.ts` fails with "run npm run build:export first" otherwise; `build` script runs it.
- No import of `@arbitrary-ui/shipped/examples` - single-file build ([shipped's rule](../../packages/shipped/AGENTS.md#rules-here)).
- Output a pipe may read -> stdout. Warnings -> stderr (`warn`). Path written with `-o` printed on stdout.
- Errors thrown with message that says what to do. `main`'s catch prints it, sets exit code 1.
- New command or flag also goes into `HELP` + [docs/cli.md](../../docs/cli.md).

## Testing

- Node specs, one per module (`*.spec.ts` beside it). `cli.ts` has none: put new logic in module under `src/` so a spec reaches it, keep `cli.ts` to flags + output.
- `src/files-testing.ts`:
  - `TempFolder`: fresh folder per spec. `write({ name: text })` returns first file's path (the data file), `writeAll` every path.
  - `options()`: reading options with sidecars on + English.
- Run: `npx vitest run --project cli`
