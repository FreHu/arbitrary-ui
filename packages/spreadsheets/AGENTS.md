# Spreadsheets plugin

- **`read-excel-file` is patched** (`patches/read-excel-file+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - `src/infer/workbook.ts` reads upstream's `detailed: true` output, and turns built-in format IDs into their codes itself.
  - The patch fixes two gaps in `detailed`: a style without `numFmtId` throws, and a custom code under an ID below 164 comes back as the bare ID. `workbook.spec.ts` covers both.
  - Drop it once upstream handles both ([catamphetamine/read-excel-file#148](https://github.com/catamphetamine/read-excel-file/issues/148)).
  - Only `modules/` (ESM) is patched: import `read-excel-file/universal`, never `/node`, `/browser` (starts a `blob:` worker that CSP blocks), or CommonJS.
- **Document is plain JSON** (dates as ISO text, no `Date`): the editor parses it back to the same document.
- `src/infer/xlsx-build.ts` uses a fixed ZIP timestamp so identical inputs produce identical bytes.
