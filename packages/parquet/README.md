# Parquet

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). A Parquet file opens as its table, with a table of its columns above it.

## Parquet files

It opens `.parquet` files, and files whose first bytes say they are Parquet.

### The columns

First comes a table of the file's columns, read from the file's footer without reading its rows. So it is there at once, however big the file:

- **Type**, in Parquet's own words: STRING, INT64, TIMESTAMP, DECIMAL(10,2), LIST, STRUCT.
- **Empty**, **Min** and **Max**, over the whole file, where the file's writer recorded them.
- **Distinct** and **Values** for a text column with few values, such as a city: how many there are, and the values themselves when there are 20 or fewer. They come from the dictionaries the file keeps for such columns. A column whose values rarely repeat has no complete dictionary and shows neither.

### The rows

Then the rows, in a table named after the file (`orders.parquet` opens as `orders`), its columns in the file's order:

- **Every compression Parquet files use** opens: Snappy, gzip, Zstandard, Brotli, LZ4 and none.
- **Files from the common writers open the same as pyarrow reads them**, cell for cell: DuckDB, Polars, Delta Lake's, pyarrow, and Spark's layout, with every encoding and both data page versions.
- **Timestamps and dates** show as dates. A timestamp stored as an instant shows in your time zone. One stored as a wall-clock time, without a time zone, shows as written. Spark's and Impala's older INT96 timestamps are read as instants, as Spark writes them.
- **Times of day** show as times (`13:45:30.123`), and **intervals** as durations.
- **Large integers stay exact.** An integer past what a JavaScript number holds exactly (2^53) keeps all its digits.
- **Structs, lists and maps** stay nested in their cells, as they would in JSON.
- **Bytes** show as text when they are UTF-8 text, and as hex when they aren't. So does a BSON column, which no reader here decodes: the rest of the file still opens.
- **A missing value is a missing field**, as an empty cell is in a CSV.

### Big files

A file of more than 100,000 rows opens as its first rows: as many as **Items read to judge columns** in the display settings, 5,000 unless changed. A strip above says how many of how many. **Read all** reads the rest, which takes seconds for a few million rows. The columns table covers every row either way.

Where there's no page to show a part on, the whole file is read: the command line, exported pages, files compared together, and making a schema.

### A file that doesn't open

It says why in plain words: it isn't a Parquet file or was cut short, it's encrypted, it uses a compression or an encoding that can't be read here yet (named), it's too big to read whole, or it looks damaged. The reading library's own message stays one step away, for a bug report: a tooltip in the web app, Details in VS Code.

The file is read on your machine; nothing is sent anywhere.

The example library has a bike-share's trips: when each ride started and ended, the stations, the distance, the fare and its tags.
