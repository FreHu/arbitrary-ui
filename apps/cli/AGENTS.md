# apps/cli

The `arbitrary-ui` command: one Node file that turns a data file (and what lies beside it) into an exported page, a report, query results, a schema or a diff. Nothing imports it; `vite.config.ts` bundles it into `build/cli.mjs`. Front door: `src/cli.ts`. Its use is in [docs/cli.md](../../docs/cli.md); the build is in [docs/development.md](../../docs/development.md).

## Where things are

- **A command, its flags or its help text**: `src/cli.ts`. `HELP` is the usage text, `COMMANDS` maps each first word to its `*Command` function, which reads its flags through `parse` and its one file through `oneFile`. Shared flags build on each other: `OUT_FLAG`, `SOURCE_FLAGS` (hints, sidecars), `READ_FLAGS` (plus the schema), `PAGE_FLAGS` (export and report: language, locale, zone, keys, select), each set read by `readOptions` or `pageOptions`; a new command takes the set it needs instead of listing flags again. `textArg` and `schemaArg` read a flag's file, stdin (`-`) or inline JSON; `emit` writes to `-o` or stdout.
- **How a data file is read** (sidecars, hints laid over them, labels, themes, `--select`, schema warnings): `src/export-file.ts`. `ReadOptions` is what every reading command takes, `readDocument` is the shared reader, `exportFile` builds the page's document from it.
- **The exported page itself**: the page template is `packages/viewer/src/export/page.ts` and the renderer is `apps/web/src/export/`, not here. The CLI calls `exportHtml` with the renderer text built in.
- **`report`**: computed by `reportOf` in `packages/viewer/src/report.ts`, called from `reportCommand`.
- **`select` and `search`**: `src/query-file.ts` (`selectFile`, `searchFile`: path, line and value of each match). The matching is core's (`jsonpath`, `value-search`).
- **`add-fields`**: `src/add-fields-file.ts` (the copy's logic is core's `infer/data-copy`).
- **`diff`**: `src/diff-files.ts` (`DIFF_FORMATS`, `diffFiles`).
- **`infer-schema`**: `src/infer-schema.ts`, a thin wrapper over core's schema inference.
- **What the build bakes in** (the export renderer, the hints schema, the notices): `vite.config.ts`, the `cli-assets` plugin; its types are `src/assets.d.ts`.

## Rules here

- The bundle is one Node 20 file with no dependencies: workspace packages are bundled in (`ssr.noExternal`), and nothing may be read from the repository at run time. Anything the command needs at run time goes in through `virtual:cli-assets`.
- The build needs the export renderer built first; `vite.config.ts` fails with "run npm run build:export first" otherwise, and the `build` script runs it.
- No import of `@arbitrary-ui/shipped/examples`: a single-file build would carry every example (lint, `product/eslint.config.js`).
- Output a pipe may read goes to stdout; warnings go to stderr (`warn`). A path written with `-o` is printed on stdout.
- Errors are thrown with a message that says what to do; `main`'s catch prints it and sets exit code 1.
- A new command or flag also goes into `HELP`, and into [docs/cli.md](../../docs/cli.md).

## Testing

- Specs are node specs, one per module (`*.spec.ts` beside it). `cli.ts` has none: put new logic in a module under `src/` so a spec reaches it, and keep `cli.ts` to flags and output.
- `src/files-testing.ts`: `TempFolder` (a fresh folder per spec; `write({ name: text })` returns the first file's path, the data file) and `options()` (reading options with sidecars on and English).
- Run them: `npx vitest run --project cli`
