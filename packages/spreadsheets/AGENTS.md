# Spreadsheets plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/core.ts`: the `.xlsx` file type (`isWorkbook` sniffs its bytes) - all a host without the viewer needs. `src/viewer.ts`: the same, for the viewer; no components of its own.
- `src/infer/workbook.ts`: reads a workbook into its sheets' rows, each cell's number format code lined up with them.
- `src/infer/document.ts`: sheets as tables (`sheetTables`: header row, column names, dates as ISO text by their format, empty cells left out as in a CSV) + the document they open as (`workbookDocument`).
- `src/infer/format-options.ts`: each column's most common number format as options (money + currency, percent, decimals, date parts, text) + headings as written (`label`). `core.ts` returns them with the document (`withOptions`).
- `src/infer/xlsx-build.ts`: builds `.xlsx` files Excel opens, from SpreadsheetML rows (specs set exact stored values; merged ranges, hidden sheets, column widths) or from tables with a format per column (`tableXlsx`, the example generator). fixed ZIP time -> same input, same bytes. `xlsx-build.spec.ts` holds it to what Excel 16 was seen to need: every part's content type, a stylesheet with font, fills, border.
- `src/examples/`: the workbook example, read through the file type (`examplesFrom`'s `opened`). written by `scripts/generate-examples.ts`, which `npm run examples` runs.

## Rules

- **`read-excel-file` is patched**: `patches/read-excel-file+<version>.patch` at the repo root, applied after every install. How to change it: [docs/development.md](../../docs/development.md#patched-dependencies).
  - `formats: true` returns each sheet's format codes (`formats`, lined up with `data`). Built-in formats, which a file names by number alone, come back as their codes.
  - dates are rounded to the millisecond, not floored: a time stored a hair below the minute read as `09:29:59.999`.
  - only `modules/` (the ESM build) is patched. Import `read-excel-file/universal`, never `/node` or the CommonJS build.
- **Import `read-excel-file/universal`, not `/browser`.** `/browser` parses in a worker it starts from a `blob:` URL, which hosts' security policies would have to allow. `universal` parses on the page's own thread and takes the bytes a plugin's `document()` gets.
- **Upgrading `read-excel-file`**: patch-package fails the install when the patch no longer applies. Redo the change on the new version, or drop it once upstream ships it.
- **The document is plain JSON** (dates as text, no `Date`): the editor shows it as JSON, which parses back to the same document.
