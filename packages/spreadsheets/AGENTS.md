# Spreadsheets plugin

- **`read-excel-file` is patched** (`patches/read-excel-file+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - `formats: true` returns each sheet's format codes; built-in format numbers come back as their codes.
  - Dates are rounded to the millisecond, not floored (`09:29:59.999` stays accurate).
  - Only `modules/` (ESM) is patched: import `read-excel-file/universal`, never `/node`, `/browser` (starts a `blob:` worker that CSP blocks), or CommonJS.
- **Document is plain JSON** (dates as ISO text, no `Date`): the editor parses it back to the same document.
- `src/infer/xlsx-build.ts` uses a fixed ZIP timestamp so identical inputs produce identical bytes.
