# arbitrary-ui: the details

Read the part you need. The basics are in [SKILL.md](SKILL.md).

## Options for numbers

Options are a JSON object. Each key is a field name, or a JSONPath for a table (`"$"` is the whole document, `"$.rows"` a table inside it). A field name matches that field at any depth, and it is case-sensitive.

- **Filters**, on a column: a list of values (`["paid", "shipped"]`), `{ "except": [...] }`, `{ "min": 100, "max": 500 }`, `{ "from": "2026-03-01", "to": "2026-03-31" }` for dates, `{ "contains": [...] }` (ignores case and accents), `"duplicates"`, `"empty"`, `"notEmpty"`.
- **`aggregate`**, on a column: `count`, `distinct`, `sum`, `avg`, `min`, `max`, `median`, `stdev`, `range`, `p90`, `p95`, `p99`.
- **`groupBy`**, on the table: a column. With a date column, `"period": "month"` (or `day`, `week`, `quarter`, `year`) sets what each group spans.
- `report` prints each table's `items` (all rows), `shown` (rows the filters keep), `totals` and `groups`, each group with its items and totals.
- `arbitrary-ui schema` prints every option with its description, as a JSON Schema.

## Finding a part

- `search <file> <text>` finds keys and values, ignoring case and accents. Each match has its JSONPath and line number. A matching key comes back once, with how many items have it: its path is the query for all of them (`$[0].status` → `$[*].status`).
- `select <file> '<jsonpath>'` takes JSONPath (RFC 9535): `'$.invoices[?@.total > 100].customer'`. `--values` prints the values alone, as one JSON array. `--lines` prints one match per line, as JSON.
- A markdown file's tables are `$.blocks[*].rows`.

## A column the file doesn't have

- A line's total, the days between two dates: try it with `arbitrary-ui expr <file> 'amount / items'` until the kind and the first values look right.
- A formula naming a field that isn't there gives nothing, and a `warning:` with the closest column.
- `unit` beside a value says what it counts in (`ms`, `percent`). Columns whose `sourceUnit` or name states a time, a bitrate or a percentage convert by themselves: `wait > 2s`, `waitMs + pauseSeconds`. `*` and `/` don't.
- Then use it with `--compute name=formula` on `report` or `export`, or as `compute` on the table in the options.
- **Every value, for a script**: `expr orders.json 'price * qty' --values` prints `[30, null, 20]`, one per item in order. `null` is an item it failed for; stderr says how many and why. `--lines` prints one a line. With several tables, name one: `--table '$.orders'`.
- **One answer for the whole file**: `expr shop.json 'sum(orders[status == "paid"].total)' --root` prints `1204.5`. `@` is the document: `'count(@[total > 100])'`.
- With `--values` and `--root`, a mistake or an unknown field exits 1.

## A copy with columns added or left out

`add-fields <file>` writes a copy in the file's own format, `<name>.with-fields.<ext>`, or prints it with `-o -`. The file itself never changes.

```sh
arbitrary-ui add-fields orders.json --compute 'total=price * qty' --drop 'price,qty' -o -   # [{"id":1,"total":30}]
```

- `--drop 'a,b'` leaves out these columns, `--pick 'a,b'` all but these, on the outermost lists; `--table '$.orders[].lines'` names another list. Quote the names.
- `--drop-hidden` leaves out every field the options hide, at any depth. To share a file without its personal data, use this or `--drop`, then read stderr: `dropped $[].customer: email` says what went where.
- A name that matches nothing exits 1 with the closest one and writes nothing. So does leaving out a column that a failed formula reads.

## Data from a pipe

`-` as the data file reads stdin, in every command but `set` and `diff`: `curl -s <url> | arbitrary-ui report -`. For YAML and Markdown say what it is, `--stdin-name orders.yaml`: they are told by name, and read as plain text without one. `-o -` prints to stdout in every command. Empty stdin exits 1.

## A command that stops after 60 seconds

It was still working on the data, wrote nothing and exits 1. For a large file, run it again with `--time-limit 600`, in seconds. For a pattern in `--regex`, `match()` or `search()`, write the pattern another way: one that backtracks, such as `(a+)+$`, never ends.

## Comparing two files

- `diff <a> <b>` compares by meaning, not by line. Key order doesn't count. Rows of two CSV files and objects in a list, at any depth, are matched by their key (an ID, a SKU, a name…), else by what they hold.
- The default output is a markdown list for a PR or a ticket. `--format patch` gives a JSON Patch (RFC 6902).
- Rules go in options passed as a third argument, `diff a.json b.json rules.aui.json`, as a `compare` on the key they apply to:

```json
{
	"requestId": { "compare": false },
	"lines": { "compare": { "by": "sku" } },
	"tags": { "compare": { "unordered": true } },
	"latencyMs": { "compare": { "tolerance": "5%" } }
}
```

- A field name matches at any depth. A path starts at the comparison, with `*` for each file: `"$.*.lines"`, not `"$.lines"`.
- `false` leaves a field out: for timestamps and request ids. `tolerance` takes an amount (`0.01`) or a share (`"5%"`): don't set it on money unless the user asks. `ignoreCase` and `trim` ignore letter case and spaces around text.
- Run once without the rules too, to see what they hide.

## Before writing code against unknown data

`infer-schema <file>…` writes a JSON Schema: types, formats, enums, required fields. Its warnings are values that look like mistakes. Give it every response or export of the same kind you have, five or more if you can: from one object it can't tell which fields are always there. Pass a schema you have to any command with `--schema`. To have one schema check every file of a kind, a CSV too, name it in the folder's `aui.json`: `{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "orders.schema.json" } }] } }`. With several files and `-o`, `infer-schema` prints that entry for you to paste.

## Pages

- `export <file> -o <name>.html` writes one page that opens offline: tables, charts, sorting, filtering. `--open` opens it.
- Export first without options, and look at what the page does on its own. Add options only for what it gets wrong.
- `--select '<jsonpath>'` puts one part of a large file on the page. `--title` names the page.
- The page uses the fonts of whoever opens it. `--fonts app` puts Inter and JetBrains Mono into it, for the same look everywhere and about 0.3 MB more.
- A markdown file carries the files it embeds into its page, each with its own aui file. The markdown file's own aui file reaches an embed by its name: `"$.blocks.invoices"` for `[Invoices](invoices.csv "embed")`.

## Options beside the data

Options can live beside the data, `<name>.aui.json` next to `<name>.json`, or in a folder's `aui.json`. Every command reads them, and the viewer in VS Code, Chrome and the web app shows the file with them. Before changing one, run `arbitrary-ui options <file>`: its `from` names the file to edit. `--data-only` ignores every file beside the data.
