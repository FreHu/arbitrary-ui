# What a file's own format says: YAML comments, CSV, workbook formats, log levels, units, test results, XML

Some formats carry more than their values. A YAML file's comments, a workbook's number formats and a log's level numbers are read as options, so a file shows the way its author set it up. Your [aui file](aui-file.md) wins over them. An XML file is read into the same kind of document as JSON, by the rules below.

## Comments in YAML

A YAML file's comments explain its keys the way a schema's `description` does, on hover over the name.

- A comment above a key, or after its value on the same line, belongs to that key.
- A comment on a key inside list items explains that field in every item, so it shows on the table's column heading.
- A comment set apart by a blank line, such as a file's header, belongs to no key.
- In a comparison, comments that agree show once. Comments that differ each show, named by their file.
- The schema wins over a comment where both say something, and your aui file wins over both.

## CSV

- **Numbers and dates are recognized**, but ZIP codes, IDs and other codes stay exactly as written.
  - In a file that quotes its text and leaves its numbers bare, as R and pandas can write it, a column whose every cell is quoted stays text, even when it holds only digits: `"60601"` is a ZIP code, not 60,601. A file that quotes only where it must, as Excel does, or quotes everything, says nothing by its quotes.
- **Versions stay as written** in a column whose header ends in `version`, `ver`, `revision`, `rev` or `code`, so `1.10` is not `1.1`. Any other column of numbers reads as numbers, however many decimals each cell writes. `"format": "version"` in the aui file, or **Format** › **Version** in the column's settings, keeps another column, such as `release`, as versions.
- **A cell stays one value**, whatever it holds. A column that packs a list into each cell, such as `gift;priority`, reads as lists once its `"separator"` option names what separates the items ([aui-file.md](aui-file.md#how-a-value-shows)).
- **Details written before the table**, as bank statements write the account and its balances and lab instruments their settings, show as fields above it. A name with no value (a heading) shows empty, a value with no name continues the one above, a unit after a value (`Saldo;616,69;EUR`) joins it, a value a few empty cells after its name (`Uznania;;3 500,00 PLN`) is its value, and a name written twice is numbered. A lab instrument's `* Name = value` lines are details too, and a `[Results]` line right above the header names the field the rows go under.
- **A row of labels under the header**, as data.census.gov writes `Estimate!!Total` under `B01003_001E`, becomes each column's description, not the first item. It counts as labels when each cell is text and appears nowhere below it, over at least five rows where a column holds only numbers.
- **Several tables in one file**, as fitness trackers and fund brokers export them, read under `tables`, each with its own header. After blank lines, a header of another width starts a table, and so does a header under a title line. A title is a line of one filled cell right above a header, and it names its table; an untitled one is `table 1`, `table 2`. One table under a title reads as `title` beside its `rows`. On the page, the tables show under tabs, each with how many rows it has, the biggest first.
- **A file in `[Name]` sections**, as sequencers' sample sheets are written, reads each section under its name: lines of a name and a value as a record, a value a line as a list, anything else as a table whose first line is its header.
- **A file named as CSV that is no table**, such as a statistics office's table with headers several rows deep and footnotes, shows as its cells, as a spreadsheet shows a sheet: each line's number under `Row`, its cells under the letters `A`, `B`, `C`. A cell written as a number is one, so the cells still sort, total and chart. A warning says why it isn't a table and goes to the first line that doesn't fit.
- **A statement keyed by section**, as Interactive Brokers writes its activity statements (`Trades,Header,…`, `Trades,Data,…`, `Trades,Total,…`), reads as one table per section under `tables`, each with its own header. Subtotal and total lines sit beside the rows as `subtotals` and `totals`, so a sum over the rows doesn't count them. On the page, the sections show under tabs and the totals as each table's footer. A data row whose first field is `Total` is a total too. A section of `Field Name` and `Field Value` lines, such as `Statement`, reads as one record of names. A section whose header is written again is numbered: `Trades 2`.
- **Totals rows at the table's end**, as analytics and broker exports write them, read under `totals`, apart from the items, so a sum over the items doesn't count them twice. On the page they show as the table's footer. A row counts as totals only when its number is the sum of the items above it, three of them at least not 0, and it leaves a cell empty that every item fills. A word such as `Total` alone doesn't make one.
- **A summary row first**, as marketplace settlement reports start with the settlement and its total, reads under `summary`. It counts as one only when it fills columns no other row fills, and one of its numbers is the sum of another column over the rows below it.
- **Notes written after the table**, as brokers write their disclaimers and statistics offices their legends and footnotes below a blank line, show as a list of notes beside the items, not as items or as a table of their own. A line that gives a code and what it means (`F`, `Fewer than 25 firms`; `(a)`, `Includes…`) keeps its two cells, under `A` and `B`. Lines of one cell before the first of several tables, such as terms and a link, are notes too.
- **Excel's `sep=;` line** sets the delimiter, and `#` comment lines before the header are skipped. A `#` line as wide as the header is the header. `#` before every heading (`#Data operacji;#Kwota`) goes. Where `#` lines name the lines under them (`#Waluta` over `PLN`, as mBank writes its details), each is a detail with the line below as its value, and a `#` name and its value in the last line (`;;#Saldo końcowe;3 562,60 PLN`) is a note.
- **Dates written as digits** (`15.03.2024`, `3/15/2024 14:30`, `9/12/2022 10:52:43 AM`) read as dates when every cell of the column is one:
  - With dots, the day comes first. With slashes or dashes, a cell that reads only one way settles the column: `15/03/2024` is day first.
  - When no cell settles it, a column with AM or PM reads month first, and any other stays text.
  - Cells that contradict each other leave the column as text.
  - Times alone with AM or PM (`1:05 PM`) show on the 24-hour clock, `13:05`, so they sort in order.
  - The file keeps its own spelling: when you change a date in a table, and in a copy of the CSV with added columns.
- **An empty cell is a missing value**, and so are words exporters write for one (`NULL`, `NA`, `\N`, `N/A`) among numbers, dates or true and false.
  - A column of text keeps them as written, unless it quotes its text and writes the word bare, as R does: there `NA` is missing and `"NA"` is text.
  - The words are a display setting, **Words for no value**.
  - In a file that also writes `""`, as PostgreSQL's export does, `""` is an empty text. Copying or downloading the table as CSV keeps the two apart.
- **A file with no header keeps its first row.** When every column of numbers also holds a number in the first line, as in a ranked list of domains (`1,google.com`), the first line is data: the columns are numbered (Column 1, Column 2), and a warning says so. A file of text alone always reads its first line as the header, and so does a first line of years over other numbers (`region,2022,2023`). `"header"` in the aui file settles it either way ([aui-file.md](aui-file.md)).
- **A row with more fields than the header** shows the extra ones in columns named by their place, such as Column 4, and a warning names the row. Rows with fewer fields read with the missing ones empty.
- **Columns keep the header's order**, a heading such as `2025` included.
- **A column no row fills still shows**, empty, at its place in the header. The same goes for a markdown table.

## Number formats in a workbook

An Excel workbook's number formats are read as options, so its columns show the way its author set them up. Each column takes the format most of its cells have:

- money in a currency, from the currency sign the format shows
- percentages
- a number's decimals
- dates with or without a time
- text kept as written, such as codes with leading zeros

The sheet's headings show as written, too. Your aui file wins over these, and so does the schema. They're never written into your aui file. Details: [spreadsheets](../packages/spreadsheets/README.md).

## Levels in a JSON log

pino and bunyan write a line's level as a number: `30` is info, `50` error. When every level in the log is one of theirs (10 trace, 20 debug, 30 info, 40 warn, 50 error, 60 fatal), the log states a `values` option for `level`, shown as a chip:

- **The level shows by its name**, colored as the name is: `error` and `fatal` read bad, `warn` reads warn.
- **The number stays as written.** A schema, `select` and a filter match it: `{ "level": { "filter": [50] } }` keeps the errors. The filter's list offers the names.
- **Your aui file wins**, and so does the schema, as for a workbook's formats.

## Serilog's compact logs

A log in Serilog's compact format (CLEF, `.clef`) names its own fields with `@`: `@t` is the time, `@mt` the message's template. The rows keep them as written, and the log states how they show:

- **Each field shows under its name:** `@t` as Time, `@x` as Exception, `@mt` as Template, `@i` as Event ID, `@tr` as Trace ID.
- **Two columns are worked out,** and marked so. `message` is the template filled in from the event's fields (or `@m`). `level` is `@l`, or Information where a line leaves it out.
- **Name the fields as the file does** in an aui file, a formula, a query or a schema: `"select": "$[?@['@l'] == 'Error']"`. Options for the two columns go under `message` and `level`.

Your aui file wins, and so does the schema.

## Units a format states

Some formats say in their specification what unit a number counts. A file in one of them states a `sourceUnit` for those fields:

- **A trace** in the Trace Event Format, as Chrome's DevTools and Perfetto write it (`traceEvents`, events with a `ph`): `ts`, `dur`, `tts` and `tdur` count microseconds. A `ts` from the trace's start shows as a duration (`57 min`), not as a date. One written as epoch microseconds shows as a date.
- **A CPU profile** as V8 writes it (`.cpuprofile`: `nodes`, `samples`, `timeDeltas`): `startTime` and `endTime` count microseconds.

Your aui file wins, and so does the schema.

## Test results

A test run's results state how they show, recognized by their shape, never by the file's name:

- **JUnit XML**, as most runners write it: `<testsuites>` holding `<testsuite>` elements, or one `<testsuite>`. A test's status comes from what it holds: a `<failure>`, an `<error>`, a `<skipped>`, else it passed. Suites nested in suites are left as written: their tests sit at several depths, and one table would drop some.
- **Jest's and Vitest's JSON** (`numTotalTests`, `testResults` with `assertionResults`).
- **CTRF** (`"reportFormat": "CTRF"`).
- **TRX**, as `dotnet test --logger trx` writes it. `NotExecuted` reads as skipped.

Each reads as the run's counts, then one table of every test:

- **Status** as a chip: failed and error red, passed green, skipped amber.
- **The file or suite, then the test's name.** A pytest report names each test's module, since its one suite doesn't.
- **The duration** as a bar, summed under the column.
- **The failure** on a line under its row: what it said. Its stack trace is under the message, closed: a click on **Trace** opens it, and so does a search that finds a match in it.
- **Sorted** failures first, then the slowest.

A Jest or Vitest file that failed before its tests ran, such as one that didn't load, has no tests to list. The table then lists the files, that one first with its message, and each file's tests under it. The machine's name and Java's system properties start hidden.

Your aui file wins option by option, and so does the schema.

## XML

An XML file is read into the same kind of document as JSON, so options name its paths the same way ([keys](aui-file.md#keys)). The mapping follows Goessner's convention ("Converting Between XML and JSON", XML.com, 2006), which most XML-to-JSON libraries use:

| XML                                    | Document                                           |
| -------------------------------------- | -------------------------------------------------- |
| `<rss>…</rss>`                         | `{ "rss": … }`: the root element is the key        |
| `<ttl>60</ttl>`                        | `"ttl": 60`                                        |
| `<skipped/>`                           | `"skipped": null`                                  |
| `<guid isPermaLink="false">a1</guid>`  | `"guid": { "@isPermaLink": false, "#text": "a1" }` |
| `<item>…</item><item>…</item>`         | `"item": [ … ]`                                    |
| `<atom:link href="…"/>`                | `"atom:link": { "@href": "…" }`                    |
| `<![CDATA[<b>bold</b>]]>`, `&lt;b&gt;` | text: `<b>bold</b>`                                |

- **Lists and objects are decided for the whole file.**
  - An element that repeats among its siblings anywhere is a list at every place with that path. So a test suite with one test case still has a list of them.
  - An element with attributes or child elements anywhere is an object everywhere. Its text then goes under `#text`, and an empty one is `{}`.
  - Items of a table come out with the same columns.
  - **In common formats**, the elements the format always holds as lists are lists even when the file has one, such as a feed's items or a POM's dependencies.
    - The formats are feeds, sitemaps, test and load-test results, mail reports, build files and translation files.
  - Elsewhere, an element that never repeats in the file reads as one object. Nothing in the file says it could be more.
- **Text becomes numbers and yes/no a path at a time**, the way a CSV column does. `time="0.4"` is a number when every test case's `time` is one. `0123`, numbers past 15 digits and anything named `version` stay text.
- **Namespace prefixes stay as written** (`atom:link`, `dc:creator`), and so do `xmlns` declarations, as attributes.
- **Headings read the names as words.** `@time` is headed "Time", `#text` "Text", `dc:creator` "Creator", and OData's `d:CustomerID` "Customer ID".
  - A namespace prefix is left out, unless a field beside it has the same name without one. RSS's `link` and `atom:link` read "Link" and "Atom Link".
  - **Headings: Property names** in the display settings shows them as written.
- **Mixed content** (`<p>Hello <b>you</b></p>`) keeps the text runs joined under `#text`, and the elements beside it. Their order between each other is lost.
- **The root element costs no level** of what starts open. A feed's items open with the page, as a JSON feed's would.
- **Comments** explain the element right below them, as YAML's explain a key. Inside list items, they explain that field in every item.
- **Entities** other than XML's own five, and other than character references, stay as written (`&nbsp;` from a DTD). No DTD is read, so nothing is expanded and no outside file is fetched.

Paths in an aui file, for a JUnit report and an RSS feed:

```json
{
	"$.testsuites.testsuite[].testcase": {
		"columns": ["@name", "@time", "failure"]
	},
	"$.testsuites.testsuite[].testcase[].@time": {
		"label": "Seconds"
	},
	"$.rss.channel.atom:link": {
		"hidden": true
	},
	"$.rss.channel.item[].guid[\"#text\"]": {
		"format": "link"
	}
}
```

`#text` is quoted in brackets, as JSONPath needs. `@name` and prefixed names (`atom:link`) go as they are.
