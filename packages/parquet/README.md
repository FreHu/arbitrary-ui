# Parquet

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). A Parquet file opens as its table.

## Parquet files

It opens `.parquet` files, and files whose first bytes say they are Parquet. The table is named after the file (`orders.parquet` shows as `orders`), and its columns come in the file's order:

- **Every compression Parquet files use** opens: Snappy, gzip, Zstandard, Brotli, LZ4 and none.
- **Timestamps and dates** show as dates. A timestamp stored as an instant shows in your time zone. One stored as a wall-clock time, without a time zone, shows as written.
- **Large integers stay exact.** An integer past what a JavaScript number holds exactly (2^53) keeps all its digits.
- **Structs, lists and maps** stay nested in their cells, as they would in JSON.
- **Bytes** show as text when they are UTF-8 text, and as hex when they aren't.
- **A missing value is a missing field**, as an empty cell is in a CSV.

The whole file is read into the page, on your machine; nothing is sent anywhere. A million rows take a few seconds.

The example library has a bike-share's trips: when each ride started and ended, the stations, the distance, the fare and its tags.
