# apps/cli

Single-file Node 24 CLI (`build/cli.mjs`). Usage: [docs/cli.md](../../docs/cli.md).

## Rules here

- **Single-file bundle** (`ssr.noExternal` in `vite.config.ts`): nothing may be read from the repo at runtime; runtime assets (export renderer, aui schema, notices) go through `virtual:cli-assets`.
- **Runes modules compile as a browser's** (`asClient` in `vite.config.ts`): the command renders no component, and on the server a value derived outside a render is worked out again on every read. `report` reads a whole table's state, and ran four times slower.
- Building requires the export renderer built first (`npm run build:export`, which `npm run build:cli` runs).
- Pipeable output goes to `stdout`; warnings go to `stderr` (`warn`, `say-warnings.ts`). `-o` prints the written path to `stdout`.
- What is wrong with a data file is said where it is read (`sayFileWarnings`), so a command gets it by reading with `readDocument` or `filesTogether`. A new way to read one says it too.
- **`export` hands the document to the viewer's page maker** (`src/export-page.ts`), as the app does: a rule about pages goes there, not here. `withEmbeds` reads embeds in as data for the commands that count them (`report`, `expr`, `search`), not for a page.
- Throw errors with actionable messages; `main`'s catch prints them and exits `1`.
- Shared option sets in `src/command-options.ts` (`OUT`, `SOURCE`, `READ`, `PAGE`): reuse them for new commands. `readOptions` / `pageOptions` in `src/cli.ts` read them.

## Testing

- Keep `src/cli.ts` to flags and output; put new logic in modules under `src/` with `*.spec.ts` beside them.
- `src/files-testing.ts` provides `TempFolder` and `options()`.
