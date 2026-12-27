# Spreadsheets plugin

- **`read-excel-file` reads the workbook**:
  - `src/infer/workbook.ts` reads its `detailed: true` output, and turns built-in format IDs into their codes itself.
  - `workbook.spec.ts` holds it to two formats real workbooks have: a style without `numFmtId`, and a custom code under an ID below 164. Run it when you upgrade the package.
  - It gives a format under an ID below 100 as that ID alone, even where the file defines it (SheetJS does), and takes the number for a date or not by the ID. `readSheetParts` reads the file's own from `xl/styles.xml`, which win: Excel shows them for every ID from 1 to 170 (tried with Excel 16).
  - It stops at a sheet that is no worksheet (a chart's), so `listSheets` finds those first and `sheets` asks only for the others. That option is undocumented: `workbook.spec.ts` holds it.
  - It reads an error as empty, and a length of time (`[h]:mm`) or an impossible number under a date's format as a date. `withRaw` puts those right from the sheet's own XML (`parts.ts`), which also says what is hidden and what lies on a sheet besides cells.
  - Import `read-excel-file/universal`, never `/node`, `/browser` (starts a `blob:` worker that CSP blocks), or CommonJS.
- **A cell's own format travels in the options** (`cellLooks` on the sheet), never in the document: `placeCellLooks` hangs it on the rows wherever a document is read, and `formatValue` finds it there. `shown.spec.ts` holds the whole way.
  - `written-formats.spec.ts` holds every format met in 208 public workbooks to what Excel writes, but for signs and zeros (`unsigned`, `zeroLook`: the owner's decision, not a gap), and `packages/shipped/src/random-grids.spec.ts` holds cells, totals, groups, charts, `report`, queries and comparisons together. Run both after a change to how a format is read.
  - Rows taken out of their sheet (a query's, a comparison's) are out of its options' reach: `rowsFound` and `carryCellLook` give each cell its column's look.
- **Document is plain JSON** (dates as ISO text, no `Date`): the editor parses it back to the same document.
- `src/infer/xlsx-build.ts` uses a fixed ZIP timestamp so identical inputs produce identical bytes.
