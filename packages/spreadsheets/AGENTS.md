# Spreadsheets plugin

Reads Excel workbooks (`.xlsx`). Not yet a plugin: no `core.ts` or `viewer.ts`, not listed in `packages/shipped`, so no host opens a workbook yet. Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/infer/workbook.ts`: reads a workbook into its sheets' rows, each cell's number format code lined up with them.
- `src/infer/xlsx-testing.ts`: builds `.xlsx` files in specs from SpreadsheetML rows, so a spec sets the exact stored values and formats.

## Rules

- **`read-excel-file` is patched**: `patches/read-excel-file+<version>.patch` at the repo root, applied after every install. How to change it: [docs/development.md](../../docs/development.md#patched-dependencies).
  - `formats: true` returns each sheet's format codes (`formats`, lined up with `data`). Built-in formats, which a file names by number alone, come back as their codes.
  - dates are rounded to the millisecond, not floored: a time stored a hair below the minute read as `09:29:59.999`.
  - only `modules/` (the ESM build) is patched. Import `read-excel-file/universal`, never `/node` or the CommonJS build.
- **Import `read-excel-file/universal`, not `/browser`.** `/browser` parses in a worker it starts from a `blob:` URL, which hosts' security policies would have to allow. `universal` parses on the page's own thread and takes the bytes a plugin's `document()` gets.
- **Upgrading `read-excel-file`**: patch-package fails the install when the patch no longer applies. Redo the change on the new version, or drop it once upstream ships it.
