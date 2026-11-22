# Command line

`arbitrary-ui export` turns a data file into one `.html` page, the same page the app's **Export** button saves: tables, charts, formatted values, sorting and filtering, everything inside the file, nothing fetched. It is meant for a person at a terminal and for an agent asked to "make a page of this": the agent picks the data, writes hints and CSS for how it should look, exports, and opens the result for the person to see.

```sh
arbitrary-ui export orders.json --open
arbitrary-ui export orders.json --hints view.hints.json --css view.css --theme paper -o q3.html
arbitrary-ui infer-schema orders.json -o orders.schema.json
arbitrary-ui export shop.json --select '$.data.products' --open
arbitrary-ui select shop.json '$.data.products[?@.price > 100].name'
arbitrary-ui search shop.json "nováková"
arbitrary-ui diff config.test.json config.prod.json --format patch
arbitrary-ui schema > hints.schema.json
```

It prints the path of the page it wrote. Problems it worked around (a hint it ignored, a theme it couldn't find) go to stderr as `warning: …`, and so do values that break the schema, by path (`warning: $[3].amount: The schema expects at most 2,000`, the first 20 and a count of the rest); the page flags them too. Data it can't read, or hints that aren't JSON, stop it with exit code 1.

## Installing

Take the tarball from a release ([development.md](development.md#releasing)), or build it: `npm run pack:cli` writes `apps/cli/build/arbitrary-ui-cli-<version>.tgz`. It holds one file, `cli.mjs` (Node 20 or later, no dependencies), with its license, notices and SBOM.

```sh
npm install -g path/or/url/to/arbitrary-ui-cli-<version>.tgz   # then: arbitrary-ui export …
npx --package path/or/url/to/arbitrary-ui-cli-<version>.tgz arbitrary-ui export …   # without installing
node apps/cli/build/cli.mjs export …                            # from this repo, after npm run build:cli
```

With a local tarball, give npx `--package`: given a bare Windows path in its place, npx runs the path as a command and Windows asks which app opens a `.tgz`.

## What goes into the page

1. **The data**, read as the app reads it: JSON, JSONC, YAML, CSV, logs, NDJSON, markdown, and the file types of the built-in plugins.
2. **What lies beside it**, by the same names the app uses: `orders.hints.json`, `orders.css`, `orders.<lang>.labels.json` in the page's language, `orders.labels.json` in every language, the `labels.json` of the data's folder ([customizing.md](customizing.md#labels-in-other-languages)), and the schema (`orders.schema.json`, or where the data's own `"$schema"` points within its folder). A YAML file's comments describe its values. `--no-sidecars` leaves all of these out.

   A file has no opened folder here, so by default only the `labels.json` beside the data is read. `--root <folder>` stands for the folder the app would have open: the `labels.json` of every folder from the data's up to it is read, the nearest winning, and nothing above it. A `--root` that doesn't hold the data is a warning, and only the folder beside the data counts.

3. **`--schema`**: a JSON Schema of the data, in place of the one beside it, read as the app reads one ([customizing.md](customizing.md#json-schema)): titles, descriptions, formats, enums, the order of columns. A schema the agent already has (generated from a model, or an OpenAPI response schema) says this without writing hints. Its `$ref`s to other files resolve from its folder (from the current folder for `-` or JSON written in place); one it can't find is a warning. Takes a file, `-` or JSON in place.
4. **`--hints`**: laid over the hints beside the data, pattern by pattern and option by option. `{ "amount": { "label": "Total" } }` relabels `amount` and keeps the format the sidecar gave it. Takes a file, `-` for stdin, or JSON written in place (`--hints '{"$":{"heading":"Q3"}}'`).
5. **`--css`**: after the CSS beside the data, so it wins. A file or `-`.
6. **`--select`**: a JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)), when the page should show one part of a large file: `--select '$.data.products'`, `--select '$..orders[?@.total > 100]'`. A `select` hint on `$` ([customizing.md](customizing.md#hints)) does the same when `--select` isn't given. One match shows as that value, still at its place in the file, so hints name it by its paths in the file (`$.data.products[].price`); several show as a list of them, a document of its own, which hints name as `$[*]`. The page carries only what was selected; it leaves the schema out (it describes the whole file, and would flag the part), while the warnings still check the file against it. A query that isn't JSONPath stops it with the message and a caret under where it went wrong; one that finds nothing stops it too. A filter's `match()` and `search()` take a regular expression and run it as JavaScript does, with no time limit: a pattern like `(a+)+$` can take forever on a long value, so stop it with Ctrl+C.
7. **`--theme`**: a built-in theme (`colour-blind-safe`, `paper`, `nord`, `raw`, `terminal`), a `name.theme.css` beside the data by its name, or a path to a `.theme.css`.

`arbitrary-ui schema` prints the JSON Schema of a hints file, with what the built-in plugins add: read it before writing hints. What each hint does, the CSS hooks and how themes work are in [customizing.md](customizing.md).

## Inferring a schema from the data

`arbitrary-ui infer-schema <file>` writes a JSON Schema (draft 2020-12) of a data file to stdout, or to the file `-o` names (`--comments stdout` lists the explanations apart, `none` leaves them out): each field's type, the formats JSON Schema defines that the viewer recognises, the few values a field takes, the fields every row has, each with a `$comment` saying what it rests on. A value that looks like a mistake (1 in 1,000 or fewer) is left outside the schema and named on stderr as `warning: $[211].status: …`. What it writes, with an example of each: [schema-inference.md](schema-inference.md).

## How it reads

| Option                         | Default                                                          |
| ------------------------------ | ---------------------------------------------------------------- |
| `-o, --out <file>`             | `<name>.html` in the current folder                              |
| `--lang <tag>`                 | the system's language; `en`, `cs`, `sk`, `uk` are built in       |
| `--locale <tag>`               | `--lang` when given, else the reader's when they open the page   |
| `--tz <zone>`                  | the reader's                                                     |
| `--dates <absolute\|relative>` | `absolute`                                                       |
| `--keys <labels\|names>`       | `labels`: headings from the keys' labels                         |
| `--root <folder>`              | the data's folder: no `labels.json` above it is read             |
| `--mode <light\|dark>`         | the reader's                                                     |
| `--fonts <app\|system>`        | `app`: Inter and JetBrains Mono; `system` carries no fonts       |
| `--title <text>`               | the `heading` hint on `$`, else the file's name                  |
| `--brand <text>`               | Arbitrary UI, linking to its site: the small line under the page |
| `--brand-link <url>`           | none: `--brand`'s text links nowhere; http or https only         |
| `--no-brand`                   | off: no line under the page                                      |
| `--readable-data`              | off: the data is compressed, about 5× smaller                    |
| `--open`                       | off: opens the page in the default browser                       |

## A copy with the added columns

Hints can add columns that aren't in the file: a nested field pulled up (`"add": ["customer.name"]`), a list's items joined, summed or counted (`lineItems[].total:sum`), the time between two dates (`placedAt→deliveredAt`), money converted (`convert`). The app marks them as calculated. `arbitrary-ui add-fields` writes a copy of the data where they are real fields, for software that can't read the nesting: a spreadsheet, a database import, a script. The web app saves the same copy from **The data with the added columns** under Export, with the hints it shows.

```sh
arbitrary-ui add-fields orders.json                         # writes orders.with-fields.json here
arbitrary-ui add-fields orders.csv --hints view.hints.json -o flat.csv
```

- **What it adds**: each column the hints add to a table, worked out by the code that fills the table, so the copy holds what the table shows. It goes right after the field it comes from, under the column's key (`customer.name`, `lineItems[].total:sum`, `amount_EUR`), in every row of the table; a cell the table shows empty is `null` (in CSV, an empty cell). Tables inside rows (`"$.orders[].lineItems"`) get theirs too.
- **What stays**: every field the file had, in its order. Fields with a `mask` hint are written masked, as an exported page carries them. A column the data already has is never written again, so running it on its own copy changes nothing.
- **Values, not what the cell shows**: a converted amount is a number rounded to its currency's cents, a time between dates is milliseconds, a joined list is text (`Shoes, Coffee`). The column's label, format and other hints aren't in the copy.
- **The same hints as export**: the ones beside the data, `--hints` over them, `--schema` in place of the schema beside it, `--no-sidecars` for none. Nothing is written beside the copy: no hints, CSS, labels or schema.
- **It prints** the path of the copy, and to stderr each table's new fields (`added $: customer.name, lineItems[].total:sum`). When no hint adds a column, the copy holds the data as it is and a warning says so. It refuses to write over the file it reads.

The copy is in the file's own format, and loses what that writer can't carry:

| The file                       | The copy                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------ |
| JSON                           | JSON, indented as the file was (tabs, spaces, or on one line)                  |
| JSONC                          | JSON: its comments and trailing commas are gone                                |
| YAML                           | YAML, one document per document: comments, anchors and quoting styles are gone |
| CSV, TSV                       | The same delimiter and line ends, each cell as written, the new columns beside |
| JSON lines (`.jsonl`, `.log`…) | JSON lines, each line's fields as written                                      |
| Other logs (logfmt, syslog…)   | JSON lines of the entries the app reads (`.ndjson`), with a warning            |
| JSON with a prefix or chunked  | Plain JSON, with a warning                                                     |

Wrappers the app reads through are written as it shows them: a database's typed values (`{ "$date": … }`) as the value, a GraphQL connection as its list, a list of key/value pairs as an object. Markdown and the plugins' file types have no tables to add to: it stops with exit code 1.

## The differences between two files

`arbitrary-ui diff` compares two data files as the app compares files opened together, and writes what differs: a Markdown list to paste into a ticket, or a JSON Patch (RFC 6902) that turns the first file into the second.

```sh
arbitrary-ui diff get-order.first-call.json get-order.second-call.json get-order.hints.json
arbitrary-ui diff prices.2026-09.csv prices.2026-10.csv --format patch -o changes.json
```

```md
**Differences from first to second**

- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`
```

- **The rules**: a `.hints.json` among the files is the comparison's, as in the app ([Comparison rules](customizing.md#comparison-rules)): fields not compared, lists in any order, a tolerance for numbers, letter case, spaces at the ends of text. `--hints` lays more over it.
- **Which comes first**: two lists of rows by their names (`prices.2026-09` before `prices.2026-10`), as the app does; two objects as given, a base file (`appsettings.json` beside `appsettings.Production.json`) first.
- **Two objects** are compared key by key; lists of objects match by their id field (`id`, `key`, `name`…) or the rules' `by`, wherever they sit. **Two lists of rows** (two CSV exports) match rows by their key column, the rules' `by` when it is one; a column only one side has is said once in the list, and the patch adds or removes it on every row.
- **The patch** lists each value's change, then removals from the end of a list back, then additions at its end, so it applies in order. It doesn't reorder: a list matched by id or as a set comes out in the first file's order, with additions at the end.
- `--lang` sets the list's language (`en`, `cs`, `sk`, `uk`). It prints the text, or with `-o` writes it and prints the path. More or fewer than two files that can be read, or files that aren't two objects or two lists of rows, stop it with exit code 1.

The app's comparisons copy the same two from **Copy differences…**.

## What the page counts

`arbitrary-ui report` prints, as JSON, the numbers the page shows: for each table, its rows, the rows its hinted filters keep, the totals its hints ask for (`aggregate`), and with `groupBy` each group's rows, totals and the chart's measure. It takes the same options as export, so the numbers are the ones the exported page would show.

```sh
arbitrary-ui report sales.json --hints sales.hints.json
```

```json
{
	"file": "sales.json",
	"tables": [
		{
			"path": "$",
			"rows": 400,
			"shown": 400,
			"filters": [],
			"totals": [
				{
					"column": "revenue",
					"label": "Revenue",
					"aggregate": "sum",
					"value": 136106.12,
					"text": "€136,106.12"
				}
			],
			"groups": {
				"by": "channel",
				"label": "Channel",
				"chart": "pie",
				"measure": "revenue",
				"list": [
					{
						"label": "Online",
						"rows": 199,
						"measure": { "value": 64631.63, "text": "€64,631.63" },
						"totals": []
					}
				]
			}
		}
	]
}
```

- **Every row, by the page's code.** The totals and groups are counted by the same functions the table uses, over every row the filters keep; a spec renders the page and holds the report's numbers to the ones on screen.
- **Each figure twice**: `value` as the data holds it, `text` as the page writes it, in `--lang`, `--locale` and `--tz`.
- **A money total over more than one currency** says `"mixedCurrencies": true`: the page marks it too, as it isn't one amount.
- **Which tables**: those at the top of the document's nesting, by their path (`$`, `$.orders`). A table inside a row (each order's line items) is the reader's to open one row at a time, and isn't reported.
- **Grouping by date** groups by the hinted `period`, else by the one the page picks from the dates' span, and says which.
- It prints the JSON, or with `-o` writes it and prints the path. Warnings go to stderr as export's do.

## Parts of a file as data

`arbitrary-ui select` prints what a JSONPath query selects, and `arbitrary-ui search` every key and value that matches what the app's search box would match. Both read any file `export` reads, with the hints beside it, and print JSON: an agent takes the part of a file it needs, and its place in the file, without reading the rest.

```sh
arbitrary-ui select shop.json '$.orders[?@.total > 100].customer'
arbitrary-ui select shop.json '$..sku' --values --lines | sort -u
arbitrary-ui search shop.json "nováková"
arbitrary-ui search app.log 'timeout|refused' --regex --lines
```

```json
[{ "path": "$.orders[0].customer", "line": 3, "value": "Jana Nováková" }]
```

- **`select <file> <jsonpath>`**: each match in the [RFC 9535](https://www.rfc-editor.org/rfc/rfc9535) order, as `{ path, line, value }`. `--values` prints the values alone, `--lines` one match a line (JSON Lines). A query that isn't JSONPath stops it with a caret under where it went wrong; one that finds nothing stops it too, exit code 1 both. A filter's `match()` and `search()` run with no time limit, as with export's `--select`.
- **`search <file> <text>`**: the app's search, the same code: every word of the text, case and accents aside (`novakova` finds `Nováková`, `strasse` finds `Straße`), in values and in field names. `--regex` reads the text as a JavaScript regular expression, in which case matters, as the search box's `.*` button does; one that isn't a regular expression stops it. Each match is `{ path, line, text, ranges }`: `text` is the value, or the 160 characters of a long one around its first match, with `cutStart` or `cutEnd` when it is cut there, and `ranges` where the matches are in it, as `[start, end)`. A field's name that matches comes once per place in the data, after the values, with `"key": true` and `count`, how many rows have it. `--max <n>` lists the first n (1000 by default, as the app lists) and stderr says how many there are in all. Nothing found stops it with exit code 1.
- **`--select <jsonpath>`** on `search` searches only what the query finds, and a `select` hint on `$` does the same unless it is given, as on the page. Paths stay the file's.
- **Paths** are written as the app writes them in its status bar and hints: `$.orders[3].customer`, a key with dots or spaces quoted (`$["count.added"]`). In a markdown file they name the parts the app reads it into: its text blocks and tables, between them, `$.blocks[2].text`, a table's row `$.blocks[1].rows[4]` and its cell `$.blocks[1].rows[4].day`; the front matter is `$.frontMatter`. A code block of data is `$.blocks[3].value`; hints reach it by the name on its fence too (`$.blocks.sales`, see [customizing.md](customizing.md#keys-in-a-markdown-file)).
- **`section`**, in a markdown file, is the headings a match sits under, outermost first, the document's title left out: `"section": "[3.4.2] - 2026-11-11 › Fixed"`. A text block can hold the end of one section and the start of the next, so a search's match is named by where in the block it lies. Above the first heading there is none. The path stays as it is beside it: a path from `search` goes straight into `select`.
- **`line`**, from 1, is the line of the file the value starts on, or where the match is inside a long value. A value the file's text doesn't hold (a file type a plugin reads, as a sound's tags) has none.
- **The values are the page's**: a field with a `mask` hint prints masked. `--hints` lays more hints over the ones beside the data, `--no-sidecars` reads none. `-o` writes the JSON to a file and prints its path.
- A file the app can't read (JSON cut short, for one) stops both, exit code 1, with the file's name and where it stopped. The app still reads JSON cut short _inside_ a value (a log's clipped body) and searches it as its text.
- Output is JSON whether or not stdout is a terminal.

## For agents

- Have a JSON Schema of the data (a model's, an API's)? Pass it with `--schema` before writing any hints. None? `arbitrary-ui infer-schema <file>` writes one to start from, and its warnings are the values that look like mistakes.
- A file and a question about it? Take the part the question is about with `arbitrary-ui select <file> '<jsonpath>'` rather than reading the whole file, and look for a name, an id or an error with `arbitrary-ui search <file> <text>`: each answer comes with its path, to `select` next, and its line, to read around or quote. A markdown file's tables are `$.blocks[*].rows`, and each match's `section` says which heading it is under.
- Not sure of the shape? Search for a field's name: a key that matches comes back once per place with how many rows have it, and its path is the query to select them by (`$.orders[0].email` → `$.orders[*].email`).
- A large file and the person wants one part of it on the page? `--select` it rather than writing a new file.
- Export first without hints and look at what the page does on its own; add hints only for what it gets wrong.
- Write hints to a file beside your work rather than inline: shells quote JSON differently.
- Treat every `warning:` as a mistake to fix: an ignored hint does nothing on the page.
- Name the person's file in the title with `--title` or a `heading` hint when the file's name says little.
- Asked for a number (a total, the biggest group, how many rows match)? Put it in the hints (`aggregate`, `groupBy`, `filter`), run `arbitrary-ui report` and quote its figures. Don't add up what you read of the file: on a large one you won't have read every row, and the person's page counts them all.
- Asked for the page in another language? Write a labels file beside the data, `<name>.<lang>.labels.json`, wording the field names and, where they read as words, their values (`{ "amount": "Částka", "status": { "label": "Stav", "values": { "paid": "zaplaceno" } } }`; see [customizing.md](customizing.md)), and export with `--lang <lang>`. The interface's own words come with the language.
