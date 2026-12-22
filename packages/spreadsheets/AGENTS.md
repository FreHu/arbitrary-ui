# Spreadsheets plugin

- **`read-excel-file` reads the workbook**:
  - `src/infer/workbook.ts` reads its `detailed: true` output, and turns built-in format IDs into their codes itself.
  - `workbook.spec.ts` holds it to two formats real workbooks have: a style without `numFmtId`, and a custom code under an ID below 164. Run it when you upgrade the package.
  - Import `read-excel-file/universal`, never `/node`, `/browser` (starts a `blob:` worker that CSP blocks), or CommonJS.
- **Document is plain JSON** (dates as ISO text, no `Date`): the editor parses it back to the same document.
- `src/infer/xlsx-build.ts` uses a fixed ZIP timestamp so identical inputs produce identical bytes.
