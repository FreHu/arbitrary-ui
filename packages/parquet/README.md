# Parquet

A Parquet file opens as a table of its rows, with a table of its columns above it. A markdown file can show one in its place (`[Trips](trips.parquet "embed")`), as it shows opened alone.

## Parquet files

It opens `.parquet` files, and files whose first bytes say they are Parquet.

### The columns

First comes a table of the file's columns, there at once however big the file:

- **Type**, in Parquet's own words: STRING, INT64, TIMESTAMP, DECIMAL(10,2), LIST, STRUCT.
- **Empty**, **Min** and **Max**, over the whole file, where the file's writer recorded them.
- **Distinct** and **Values** for a text column with few values, such as a city: how many there are, and the values themselves when there are 20 or fewer. A column whose values rarely repeat shows neither.

### The rows

Then the rows, in a table named after the file (`orders.parquet` opens as `orders`), its columns in the file's order:

- **Every compression Parquet files use** opens: Snappy, gzip, Zstandard, Brotli, LZ4 and none.
- **Files from DuckDB, Polars, Delta Lake, pyarrow and Spark** open.
- **Timestamps and dates** show as dates. A timestamp stored as an instant shows in your time zone. One stored as a wall-clock time, without a time zone, shows as written. Spark's and Impala's older INT96 timestamps are read as instants, as Spark writes them.
- **Times of day** show as times (`13:45:30.123`), and **intervals** as durations.
- **Large integers stay exact.** An integer past what a JavaScript number holds exactly (2^53) keeps all its digits.
- **Structs, lists and maps** stay nested in their cells, as they would in JSON.
- **Bytes** show as text when every cell of their column is UTF-8 text, and as hex when one isn't, so a column of hashes reads one way. So does a BSON column, which no reader here decodes: the rest of the file still opens.
- **Pictures and sounds held as bytes** show as a picture or a player: in a column of bytes, or in the struct of `bytes` and `path` that Hugging Face datasets store an image or a recording in.
- **Class names a Hugging Face dataset states** label their column: a `labels` of 0, 1, 2 reads `angular_leaf_spot`, `bean_rust`, `healthy`, the number on hover. Your own aui file's `values` win.
- **A missing value is a missing field**, as an empty cell is in a CSV.

### Big files

A file of more than 100,000 rows opens as its first rows.

- **How many:** as many as **Items read to judge columns** in the display settings, 5,000 unless changed. A strip above says how many of how many.
- **Read all** reads the rest. It takes seconds for a few million rows.
- **The columns table** covers every row either way.

Where there's no page to show a part on, the whole file is read: the command line, exported pages, files compared together, and making a schema.

### A file that doesn't open

It says why in plain words:

- it isn't a Parquet file, or was cut short
- it's encrypted
- it uses a compression or an encoding that can't be read here yet, which it names
- it's too big to read whole
- it looks damaged

The reading library's own message stays one step away, for a bug report: the `detail` field of what the file opens as.

The file is read on your machine; nothing is sent anywhere.

The example library has a bike-share's trips: when each ride started and ended, the stations, the distance, the fare and its tags.
