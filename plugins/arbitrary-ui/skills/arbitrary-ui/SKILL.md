---
name: arbitrary-ui
description: >-
  Use whenever a task involves a data file (JSON, JSON Lines, logs, CSV, YAML, XML, TOML, Parquet, Excel, markdown tables) and asks for a number from it (a count, a total, an average, the biggest group), what changed between two versions of it, a page or chart of it to look at, or its shape before writing code against it; also for any data file too large to read whole. Answers with the arbitrary-ui command line instead of a throwaway Python or jq script, so totals come from every row and the user gets a page instead of hand-written HTML. Runs locally: no data leaves the machine.
---

# Data files with Arbitrary UI

`arbitrary-ui` (also `aui`) is the command line of [Arbitrary UI](https://ui.arbitrary.one/), a viewer for data files. It reads a file as the viewer shows it: column types, dates, money, totals. Run each `arbitrary-ui` command on its own, not chained with other commands: a locked-down agent may be allowed that command alone. Only when it is missing, `npx -y arbitrary-ui …` (Node 24+). `arbitrary-ui <command> --help` lists a command's flags.

## 1. Describe the file

Run `arbitrary-ui report <file>` first, without options. It lists each table's `path` (`$`, `$.rows`, `$.data.orders`), `items` and `columns` with what each holds, and `fields`: every value outside the tables, such as an export's currency or period line above its table. Take every path and name from it: names are case-sensitive, and the table is often not at `$`.

## 2. Answer with the command that fits

| The question                                | The command                                     |
| ------------------------------------------- | ----------------------------------------------- |
| How many, how much, which group is biggest? | `arbitrary-ui report <file> --options '<json>'` |
| What changed between these two files?       | `arbitrary-ui diff <a> <b>`                     |
| Show me this file; let me edit it           | the tool `show_file`, if you have it: see below |
| A page to look at, or to send someone       | a markdown page, exported: see 3 below          |
| Where is this id or error?                  | `arbitrary-ui search <file> <text>`             |
| What does this part hold?                   | `arbitrary-ui select <file> '<jsonpath>'`       |
| What shape is it, before I code against it? | `arbitrary-ui infer-schema <file>…`             |

Numbers come from `report`, never from adding up what you read. Pass the question as options, inline in single quotes:

```sh
arbitrary-ui report invoices.csv --options '{"$": {"groupBy": "customer"}, "state": {"filter": ["open"]}, "total": {"aggregate": "sum"}}'
```

- Money in several currencies is totalled per currency (`{ "EUR": 12840.5, "CZK": 98300 }`), never added together. Say so when you quote it.
- **Read every `warning:` on stderr.** An ignored option is a mistake to fix: the numbers are then not the ones asked for. A damaged file (a CSV row with too many values) can make numbers wrong: say so when you quote them.
- In a diff, what differs on every call (a request id, a timestamp) or only in order isn't a change: leave it out with `compare` rules, and don't report it as one.

**To show the user a file as it is**, call the tool `show_file` of the MCP server `arbitrary-ui` with its absolute path, if you have that tool. The file opens in the chat, where they can sort, filter and change it, and it costs you no reading. Its answer says when the app shows no pages: then, and without the tool, run `arbitrary-ui export <file> --open`. For a view you worked out (grouped, filtered, totalled) or something to send, make a page as below.

## 3. A page: words, then the data

Every page gets a heading and a few sentences for its reader. Don't write HTML by hand: `export` puts every row on the page, sortable, filterable and groupable, in one file that opens offline.

1. Put the view in an aui file beside the data, named after it: `invoices.aui.json` for `invoices.csv`.

   ```json
   {
   	"$": { "groupBy": "customer" },
   	"state": { "filter": ["open"] },
   	"total": { "aggregate": "sum" }
   }
   ```

2. Write `<name>.md`: a heading, two or three sentences on what the reader sees and how to use it (click a group to open it, a column's heading to sort or filter), and the data embedded on its own line:

   ```markdown
   # Open invoices, by customer

   Every invoice still to be paid, grouped by customer, with what each owes. Amounts in different currencies are totalled apart. Click a customer to see their invoices; click a column's heading to sort or filter it.

   [Invoices](invoices.csv 'embed')
   ```

3. `arbitrary-ui export <name>.md -o <name>.html`. Run `report <name>.md` first if you want to check the numbers the page will show.

4. Once you have exported a page, end your answer with a link to it, as what a command prints may be folded out of sight: `[Open invoices](file:///D:/my%20data/invoices.html)`, the full path with forward slashes and each space as `%20`.

Filters, aggregates, formulas, comparison rules and the rest: [reference.md](reference.md), beside this file.
