# Parquet's awkward types

A Parquet file says what each column holds, down to the bit, and some of what it holds has no plain JSON value: a decimal with 38 digits, an integer past 2^53, a time with no zone, a value of any shape. This page embeds Parquet files that hold each of them, written by the tools people's files come from, and shows what each turns into. Each embed is a link titled `embed` to a file beside this page: open one on its own and it shows the same.

## A table of awkward types

DuckDB wrote this table. Its first rows hold the extremes, and its last row is empty in every column that can be. The table of columns above the rows names each column's Parquet type.

[Awkward types](awkward-parquet-types/awkward-types.parquet 'embed')

- **Decimals keep every digit.** `dec38` is a DECIMAL(38,10): `12345678901234567890.1234567890` shows whole, where a double would show `12345678901234567000`. Totals and copying use the exact value.
- **Integers past 2^53 stay exact.** `u64` holds `18446744073709551615`, and `huge` a 128-bit integer.
- **A time with a zone, or as written.** `instant` is a moment, shown in your zone. `naive` states no zone, so it shows as written, and its column says so. Dates from the year 1 to 9999 stay in range.
- **Nested values open as tables.** `pairs` is a list of structs, `nested` a struct holding a list, `grid` a list of lists, and `attrs` a map of keys and values.
- **An empty value is missing**, not the text `null`.
- **A lowest and highest only where the file states them.** The column summary reads them from the file's footer. DuckDB writes none for `f32`, a FLOAT column holding a NaN, so its Min and Max are blank.

The file's own aui file beside it names two columns and how `naive` shows, as it would opened alone.

## An interval

Parquet's INTERVAL is months, days and milliseconds. It shows as an ISO 8601 duration.

[Interval](awkward-parquet-types/interval.parquet 'embed')

## A VARIANT column

A VARIANT holds a value of any shape in each row. DuckDB shreds the fields most rows share into columns of their own and keeps the rest as encoded bytes. Both read back the same: an object, a 38-digit decimal, a time with a zone, bytes, text, a number and a list.

[Variant](awkward-parquet-types/variant.parquet 'embed')

## A picture dataset

The site's screenshots, stored as Hugging Face's datasets store an Image feature: a struct of the picture's bytes and its name. `view` and `theme` are class labels: the file stores numbers, and its metadata names them, so they show by name. Group the table by `theme`, or filter it by `view`.

[Screenshots](awkward-parquet-types/screenshots.parquet 'embed')

## A speech dataset

A clip per sentence, as an Audio feature stores one, with the sentence it says. Each clip plays where it shows.

[Speech](awkward-parquet-types/speech.parquet 'embed')

## Bytes in a plain column

Other writers put a file's bytes in a plain binary column, with nothing saying what they are. They are told apart by their first bytes: a picture, a sound, bytes that aren't text as hex, and text.

[Raw bytes](awkward-parquet-types/raw-bytes.parquet 'embed')
