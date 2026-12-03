# Parquet plugin

- **Reader is `hyparquet`**, loaded with `import()` when a Parquet file is read (`src/infer/table.ts`).
- **No WebAssembly.** Every host's security policy refuses to compile it.
  - Snappy is hyparquet's own JavaScript.
  - The other codecs are imported file by file from `hyparquet-compressors/src/` (`src/infer/codecs.ts`), plus `fzstd`. Never import the package's index: it loads the package's list of compressors, which compiles a WebAssembly Snappy when imported.
  - `src/infer/hyparquet-compressors.d.ts` types those files: the package types only its index. `codecs.ts` names it in a reference comment, so every program that reaches `codecs.ts` reads it. Named after `codecs.ts`, TypeScript would take it for that file's own declaration and skip it.
- **The document is `{ columns, <file name>: rows }`** (`src/core.ts`). `columns` comes from the footer (`src/infer/summary.ts`), so it covers every row even when the rows are a part.
- **Past `WHOLE_UP_TO` rows, only the first `sampleSize()` are read**, and the document says so (`inPart`). `FileFacts.whole` reads them all: the hosts' Read all, and every host with no page to show a part on.
- **Distinct values come from dictionary pages** (`src/infer/dictionary.ts`), read with a small Thrift reader of our own: hyparquet exports neither its page-header reader nor its dictionaries.
  - A dictionary is read only where the footer says it holds every value of its column chunk: no data page fell back to PLAIN (`encoding_stats`). Without that record, only a dictionary under 64 KB is read.
  - Only text columns. Numbers get min and max from the footer's statistics.
  - Measured on 3M rows: 0.2 KB of dictionaries for a column of 4 values, 36 KB for 5,000; a column of unique values reads none.
- **Document is plain JSON**, as the spreadsheets plugin's is: timestamps and dates as ISO text, integers as numbers where they fit and BigInt past 2^53, bytes as text or hex, nulls left out.
- `scripts/generate-examples.ts` writes the example with `hyparquet-writer`. `table.spec.ts` builds its files with it too.
- **Files from a second writer:** `src/infer/pyarrow/` holds files pyarrow wrote, one per codec, one as Parquet 1.0 with INT96 timestamps, and one whose dictionary pyarrow gave up on, with dictionary columns, structs, lists, decimals, bytes and wall-clock timestamps. `pyarrow.spec.ts` reads them. hyparquet-writer's own output alone misses what other writers do: unannotated bytes read as UTF-8 showed up only there. `pyarrow/write.py` rewrites them, by hand, with Python and pyarrow.
