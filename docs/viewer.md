# The viewer

What every part of Arbitrary UI shows the same way. The web app, the VS Code preview, the browser extension, an exported page and the `<arbitrary-ui>` tag all use this one viewer; what each adds around it is in its own doc ([README](../README.md#the-parts)).

## What it reads

- **JSON**, comments and trailing commas included.
- **YAML**, its comments shown as notes on their keys.
- **XML**, read into the same document JSON is, so everything below works on it ([customizing.md](customizing.md#xml)).
- **CSV and TSV**. A column becomes numbers or dates only when every value agrees, so codes and IDs stay as written.
- **Logs**, one row per entry.
- **Markdown**, as GitHub renders it. Its tables are real tables, embedded data shows as data, and a long file gets an outline of its headings.
- **Media**, through the [built-in plugins](../README.md#built-in-plugins).

A file other tools break on (a broken quote, a repeated key, an unexpected encoding) still opens, with a warning naming the line.

## How values read

Values are formatted as what they are: numbers, money, dates, sizes, durations, statuses, links. Encoded data (JSON in a string, base64, tokens) is decoded, embedded images show, and references open what they point to. External links stay links: nothing is fetched.

## Tables

A list of objects is a table to sort, filter, search, group, total and chart. Columns can be pinned, resized, hidden, or pulled up from nested fields; rows can show as cards or as the file's own text. Large tables page.

Other shapes get their own layout: objects as sections, grids of numbers as heatmaps, price data as candlesticks, linked rows as a graph.

## Search

One search covers every value and field name in the document, lists where each match is, and steps through them.

## Comparing files

Several files opened together become one document: configs and translations side by side, one row per key; two tables row by row, each row marked added, removed or changed. Rules leave out differences that don't count ([customizing.md](customizing.md#comparison-rules)), and the differences copy out as a list or a JSON Patch.

## Charts

A grouped table charts its groups, a number column charts its spread or its relation to another, and colour scales shade a column. The **Charts** examples in the web app show each.
