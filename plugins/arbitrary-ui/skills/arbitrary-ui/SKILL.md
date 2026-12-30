---
name: arbitrary-ui
description: >-
  Use whenever a task asks what changed between two versions of a data file, however small; to show the user a data file (JSON, CSV, YAML, XML, logs, Parquet, Excel, Markdown); to make a page, table, chart or report of one instead of hand-written HTML; to answer anything from Parquet or Excel; or to get a schema of unknown data. Also for a count or a total from any data file where you may not run scripts of your own; where you may, count a CSV, JSON or log file with a short script instead. Runs locally.
---

# Data files with Arbitrary UI

`arbitrary-ui` (also `aui`) is a command line program. Where it is missing, use `npx -y arbitrary-ui` (Node 24+). Don't pipe its output into other programs: you may be allowed this one alone.

| The task                                                                  | Do                                                                                                       |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Show a file, or let the user edit it                                      | the tool `show_file`, if you have it, without reading the file; else `arbitrary-ui export <file> --open` |
| A page to look at or send                                                 | see "A page"                                                                                             |
| What changed between two files                                            | `arbitrary-ui diff <a> <b>`                                                                              |
| Numbers from Parquet or Excel, for a page, or where you may run no script | `arbitrary-ui report <file>`, with `--options` for groups, totals and filters                            |
| The shape, before you write code                                          | `arbitrary-ui infer-schema <file>…`, with every sample you have                                          |

For numbers, run `arbitrary-ui report <file>` first and read all of it: it lists each table's path (often not `$`) and its columns, whose names are case-sensitive. Then ask in one command, with options on the table and its columns:

```sh
arbitrary-ui report invoices.csv --options '{"$": {"groupBy": "customer"}, "state": {"filter": ["open"]}, "total": {"aggregate": "sum"}}'
```

- **Read each `warning:` on stderr.** An ignored option means the numbers aren't the ones you asked for. Tell the user about damaged rows.
- **Money in several currencies is totalled per currency.** Quote it so, never added together.
- **In a diff, what differs on every call (a request id, a timestamp) or only in order isn't a change.** Leave it out with `compare` rules, and don't report it as one.

## A page

Don't write HTML by hand. `export` puts every row on one page that opens offline, sortable, filterable and groupable.

1. Write the view into an aui file beside the data, `invoices.aui.json` for `invoices.csv`:

   ```json
   {
   	"$": { "groupBy": "customer" },
   	"state": { "filter": ["open"] },
   	"total": { "aggregate": "sum" }
   }
   ```

2. Write `open-invoices.md`: a heading, two or three sentences on what the reader sees and can do, and the data on a line of its own:

   ```markdown
   # Open invoices, by customer

   Every invoice still to be paid, with what each customer owes. Click a customer to see their invoices, or a column's heading to sort or filter.

   [Invoices](invoices.csv 'embed')
   ```

3. Run `arbitrary-ui export open-invoices.md -o open-invoices.html`. `report open-invoices.md` prints the numbers the page shows: quote those.
4. End your answer with a link to the page: its full path, with forward slashes and `%20` for a space, `[Open invoices](file:///D:/my%20data/open-invoices.html)`.

Filters, aggregates, formulas and comparison rules: [reference.md](reference.md). A command's flags: `arbitrary-ui <command> --help`.
