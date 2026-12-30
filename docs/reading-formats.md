# How each format is read

Most files open right without your help. This page is for when a column, a date or a total isn't what you expect, and for the paths an aui file needs for XML and logs.

Some formats say how their values should show: a workbook's number formats, a log's levels, a YAML file's comments. The view follows them. A JSON Schema wins over them, and your [aui file](aui-file.md) wins over both.

## Comments in YAML

A comment above a key, or after its value, shows on hover over the key's name, in YAML, TOML and XML. In a list's item, it explains that field in every item. A comment with a blank line after it, such as a file's header, belongs to no key.

- **YAML merge keys** (`<<: *base`) are applied: the merged fields show as the object's own.
- **TOML without a file name** is recognized by a table (`[server]`) or a value over several lines. Plain `key = value` lines stay text.

## CSV

What to do when a CSV is read wrong:

| What you see                                             | What to do                                                                                                                                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The first row became the headings, or the headings a row | **The first line is data** in the table's **…** menu, or [`header`](aui-file.md#how-a-value-shows)                                                                                                                             |
| `1.10` became `1.1` in a column of versions              | **Format** › **Version** in the column's settings                                                                                                                                                                              |
| `a;b;c` in one cell should be a list                     | **Split into a list by ;** in the column's menu, or `separator`                                                                                                                                                                |
| `03/04/2024` stayed text                                 | The column doesn't say whether the day or the month comes first. Pick the file's regional format, as below, or write the dates as `2024-04-03`                                                                                 |
| `6,420` stayed text                                      | It could be thousands or a decimal, and nothing in the table says which. Pick **Decimal separator** in the column's settings, or the file's regional format                                                                    |
| `1.420` stayed text in a file of semicolons              | It could be 1420 or 1.42, also beside whole numbers such as `950`. Pick the file's regional format under **Numbers and dates in the file** in the menu beside **Save view**, or **Decimal separator** in the column's settings |
| Numbers or dates of the whole file are read wrong        | The same menu, or [`sourceLocale`](aui-file.md#the-files-regional-format-sourcelocale)                                                                                                                                         |
| A word such as `NA` counts as a missing value, or should | **Words for no value** in the display settings                                                                                                                                                                                 |

What is read as what:

- **Codes stay as written**, such as ZIP codes and IDs. So do columns whose heading ends in `version`, `ver`, `revision`, `rev`, `release` or `code`.
- **IP addresses are never numbers**, whatever the file's regional format. IPv4, IPv6 and ranges such as `10.0.0.0/8` are [a type of their own](aui-file.md#ip-addresses), sorted by address.
- **A column with one odd cell stays as written**, `1.10` and `777 123 456` among them. Where most of its cells are amounts, its totals, filters and charts still count them: `12.50` and `1,234.50` add up beside `40 (est.)`, which counts in none.
- **An amount written with its currency is money**: `$9.50`, `-24,50 PLN`, `($500.00)`. It sorts, totals, filters and charts as the number it is, in every format, and shows, copies and compares as written. Different currencies get a total each. `$` stays `$`, as several countries write it, unless a `currency` column or [option](aui-file.md#how-a-value-shows) names it.
- **A code beside a number may be a label**: `PHP 8.2` is a version, `EUR 42` a shoe size. It is money where the number has two decimals or groups, or where the column's name, its options or another of its cells says so.
- **`1.200 €` could be 1,200 or 1.2.** Only the column's own cells settle it: `950 €` or `62.000,50 €` beside it make it a thousand. In dollars and pounds, `$45.125` waits for you whatever stands beside it, as stocks and parts are priced so. An undecided column has no total, and a warning says why.
- **Amounts with a sign of their own count too**: `+12.50`, `(500.00)`, `500.00-`, `9,5 %` and a spreadsheet's `'12.50`. A rate such as `€50/mo` and a note such as `40 (est.)` stay text.
- **A comma or a dot in a number**: where a cell could be thousands or decimals, such as `6,420`, another column settles it. `1,234.50` or `€41,850` makes it thousands, `12,5` a decimal. So does the column itself: `28,893`, `10,435` and `188` are thousands, as only the numbers above a thousand have a comma. The same goes for tables in markdown. In a comma-separated file, `"1,5"` is a list of two numbers unless another column shows decimals with a comma, such as `1.234,50`.
- **Dates**: with dots, the day comes first. With slashes, one date that reads only one way, such as `15/03/2024`, settles the whole column. In a column with AM and PM where none does, the month comes first.
- **An empty cell is a missing value.** Words such as `NULL` and `N/A` are too, in columns of numbers, dates or true and false.
- **A row of labels under the headings**, as in census exports, becomes the columns' descriptions, shown on hover.
- **A row with too many fields** puts the extra ones in a column of its own, and a warning names the line. Check that line: a stray delimiter moves its values under the wrong headings.
- **Rows written with another separator than the headings**, such as `;` after a file joined from two exports, stay unsplit in the first column, and totals leave their values out. A warning says how many there are and at which line they start. Give the whole file one separator.

> [!WARNING]
> In a column with AM and PM, `9/12/2022` is read as September 12 when no date in the column shows otherwise. If the file has the day first, the dates are wrong and nothing marks them.

### CSV files with more than one table

Exports often hold more than a header and rows. The extra parts are read apart, so totals don't count them twice. In an aui file, the items are then at `$.rows` instead of `$`:

| In the file                                                     | Where it is read                                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Details above the table, such as a bank account and its balance | Fields of the document, by their names                                               |
| The table's items                                               | `$.rows`                                                                             |
| Totals rows at the end                                          | `$.totals`, shown as the footer. A row counts as totals only when its numbers add up |
| A row of totals at the start                                    | `$.summary`                                                                          |
| Notes and footnotes below the table                             | `$.notes`                                                                            |
| Several tables, or a broker's statement in sections             | `$.tables`, each under its title: `$.tables.Trades.rows`                             |
| Sections in `[Name]` lines                                      | Each under its name: `$.Header`                                                      |

A file that is no table, such as a form saved as CSV, shows as its cells, with the columns `A`, `B`, `C`. A warning says which line didn't fit.

## Number formats in a workbook

An Excel sheet shows its numbers in their cells' formats: money in its currency, percentages, decimals, dates, millions, and codes with their leading zeros. In a table, a column shows the way most of its cells are formatted, and a cell that says something else keeps its own. More on workbooks: [spreadsheets](../packages/spreadsheets/README.md).

## A record cut short

In a JSON-lines log, a line that starts a record and stops partway shows as its text. A warning names the line, and the record's fields are in no total.

## Levels in a JSON log

pino and bunyan write a line's level as a number. It shows as its name, `error` for `50`. In a filter, a query or a schema, use the number: `{ "level": { "filter": [50] } }`.

## Serilog's compact logs

In a `.clef` log, the fields show under readable names: `@t` as Time, `@x` as Exception. In an aui file, a formula or a query, use the names in the file: `"select": "$[?@['@l'] == 'Error']"`.

Two columns are worked out, `message` from the template and `level`, which is Information where the line leaves it out. A query for `@l` doesn't find those lines.

## Details in a syslog line

A syslog line can hold details in brackets before its message: `[user@32473 email="ann@example.com"]`. Each is a column under its own name, here `email`, which a filter, a query or a mask in the aui file uses too.

A name that another column has, or that two groups share, gets its group in front: `user.id` and `order.id`.

## Units a format states

The times in a browser trace (`traceEvents`) and a CPU profile (`.cpuprofile`) are in microseconds, and show as durations. You don't need to set `sourceUnit` for them.

## Test results

JUnit XML, Jest's and Vitest's JSON, CTRF and .NET's TRX files show as a report: the counts, then a table of all tests, failures first and then the slowest. A failure's message is under its test. Click **Stack trace** for the rest.

Your aui file can change any of it.

## XML

XML is read as the same kind of document as JSON. An aui file needs these names in its paths:

| XML                                   | In the document                                    |
| ------------------------------------- | -------------------------------------------------- |
| `<rss>…</rss>`                        | `{ "rss": … }`: the root element is the first key  |
| `<ttl>60</ttl>`                       | `"ttl": 60`                                        |
| `<skipped/>`                          | `"skipped": null`                                  |
| `<guid isPermaLink="false">a1</guid>` | `"guid": { "@isPermaLink": false, "#text": "a1" }` |
| `<item>…</item><item>…</item>`        | `"item": [ … ]`                                    |
| `<atom:link href="…"/>`               | `"atom:link": { "@href": "…" }`                    |

```json
{
	"$.testsuites.testsuite[].testcase": {
		"columns": ["@name", "@time", "failure"]
	},
	"$.rss.channel.item[].guid[\"#text\"]": { "format": "link" }
}
```

- **An element that repeats anywhere in the file** is a list everywhere at that path. One that never repeats is an object, even if another file has two of them. Feeds, test reports, build files and other common formats have their lists as lists always.
- **`#text` needs brackets and quotes** in a path. `@name` and `atom:link` don't.
- **Numbers**: a field is a number when all its values in the file are. `0123`, very long numbers and anything named `version` stay text.
- **Text mixed with elements** (`<p>Hello <b>you</b></p>`) loses its order: the text is joined under `#text`, and the elements are beside it.
- **To see names as written**, set **Headings** to **Property names** in the display settings.
