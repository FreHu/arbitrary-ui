# Command line

`arbitrary-ui` turns a data file into one `.html` page that opens offline, and answers questions about the file as JSON. This doc is for you at a terminal, and for an agent that makes pages or quotes numbers.

```sh
arbitrary-ui export orders.json --open                              # a page, opened in your browser
arbitrary-ui report orders.json                                     # tables, columns, totals and groups
arbitrary-ui select shop.json '$.products[?@.price > 100].name'     # a part of the file
arbitrary-ui search shop.json "nováková"                            # where a text is
arbitrary-ui expr orders.json "deliveredAt - placedAt"              # what a formula gives
arbitrary-ui diff config.test.json config.prod.json                 # what differs
arbitrary-ui add-fields orders.json --drop email                    # a copy with other columns
arbitrary-ui set config.json '$.server.port' 8080                   # one value changed in the file
arbitrary-ui infer-schema orders.json -o orders.schema.json         # a JSON Schema of the data
arbitrary-ui options orders.json                                    # which options apply, and from where
arbitrary-ui page saved-page.html                                   # a web page's metadata
arbitrary-ui schema                                                 # the JSON Schema of an aui file
arbitrary-ui mcp                                                    # files shown in an agent's chat
```

`arbitrary-ui <command> --help` lists all of a command's options.

## Installing

You need Node 24 or later.

```sh
npm install -g arbitrary-ui          # then: arbitrary-ui, or aui for short
npx arbitrary-ui export orders.json  # without installing
```

To run it from this repository, build it with `npm run build:cli`, then use `node apps/cli/build/cli.mjs`. To install the package a release attaches, see [development.md](development.md#releasing).

For completion of commands and options, add the line for your shell to its startup file:

| Shell      | The line to add                                                   |
| ---------- | ----------------------------------------------------------------- |
| bash       | `eval "$(arbitrary-ui completion bash)"`                          |
| zsh        | `source <(arbitrary-ui completion zsh)`, after `compinit`         |
| fish       | `arbitrary-ui completion fish \| source`                          |
| PowerShell | `arbitrary-ui completion pwsh \| Out-String \| Invoke-Expression` |

## What every command does alike

- **It reads what the app reads**: JSON, YAML, TOML, XML, CSV, Excel workbooks, Parquet, logs, markdown and more ([viewer.md](viewer.md#what-it-reads)).
- **It applies the files beside the data**: `orders.aui.json`, `orders.schema.json`, `orders.css` and the folder's `aui.json`. `--data-only` ignores them. With it, a `mask` set there doesn't apply either.
- **`-o <file>` writes to a file** and prints its path. `-o -` prints to stdout. `export` and `add-fields` write a file by default, the others print. An existing file is overwritten, but never the data file itself.
- **Warnings go to stderr** as `warning: …`, and the exit code stays 0. Read them:
  - **A JSON Web Token** alone in a file reads as `$.header` and `$.payload`, and the warning says that its signature isn't checked. `diff` compares two by their claims.
  - **A figure a column can't give**: a total, a filter or a chart asked of it leaves out cells that begin with a number, such as `€50/mo`, or dates written another way. The warning counts them and names one. `report` lists it in the table's `warnings`.
  - **A damaged file**, such as a CSV row with too many values or a key written twice, is said in the page's words. `report` and `expr` also list it in each table's `warnings`.
  - **An ignored option** does nothing. A misspelled key is said as the page says it, with the closest field: `The aui file has options for “Price”, but nothing here has that name or place. Did you mean “price”?` So does an option that names a column the table lacks: `sort: no column "amuont" (did you mean "amount"?) in this table, so it does nothing.` Such a column in a folder's `aui.json` is left to `report`, as the option may be meant for another file.
- **An aui file that isn't JSON stops the command**, the data's own or the folder's: its masks aren't known.
- **A command stops after 60 seconds of work**, with exit code 1. It writes nothing then: a file that was there stays as it was. Reading stdin doesn't count. For large data or a slow computer, `--time-limit 600` gives it ten minutes, and `--time-limit 0` sets no limit.
- **The exit code is 1** when a command can't do what you asked. Examples are a file it can't read, options that aren't JSON, and a query or a search that finds nothing.

### Data from a pipe

Give `-` as the data file to read stdin. `set`, `diff`, and a `report` or `infer-schema` of several files take only files on disk.

```sh
curl -s https://api.example.com/orders | arbitrary-ui select - '$.orders[*].id' --values --lines
kubectl get pods -o yaml | arbitrary-ui report - --stdin-name pods.yaml
```

- **Name YAML, markdown and source code** with `--stdin-name`, or they read as plain text. Other formats are told by their content.
- **In Windows PowerShell 5.1, pass a file instead.** It turns letters such as `á` into `?` when it pipes text.

## Exporting a page

A file that doesn't read, such as broken JSON or YAML, is not exported: the error names the line to fix.

```sh
arbitrary-ui export orders.json --options view.aui.json --css view.css --theme paper -o q3.html
arbitrary-ui export shop.json --select '$.data.products' --open
```

| Option                         | What it does                                                                                    | Default                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `-o, --out <file>`             | Where to write the page                                                                         | `<name>.html` in the current folder         |
| `--options <file\|-\|json>`    | Options laid over the aui files beside the data, option by option                               | none                                        |
| `--compute <name=formula>`     | Adds a column worked out by a formula. Repeat it for more                                       | none                                        |
| `--schema <file\|-\|json>`     | A JSON Schema of the data, in place of the one beside it                                        | the one beside the data                     |
| `--css <file\|->`              | CSS that comes after the CSS beside the data                                                    | none                                        |
| `--theme <name\|file>`         | `slate`, `color-blind-safe`, `paper`, `nord`, `raw`, `terminal`, or a `.theme.css`              | `slate`                                     |
| `--select <jsonpath>`          | Shows only what a JSONPath query finds                                                          | the `select` option on `$`, else everything |
| `--data-only`                  | Ignores the files beside the data                                                               | off                                         |
| `--lang <tag>`                 | The page's language: `en`, `cs`, `sk`, `uk`                                                     | the system's                                |
| `--locale <tag>`               | How numbers and dates read                                                                      | `--lang`, else the reader's                 |
| `--tz <zone>`                  | The time zone of times, such as `Europe/Prague`                                                 | the reader's                                |
| `--dates <absolute\|relative>` | Dates, or "3 days ago"                                                                          | `absolute`                                  |
| `--keys <labels\|names>`       | Headings as words, or field names as written                                                    | `labels`                                    |
| `--dark`, `--light`            | Fixes the page to dark or light                                                                 | as the reader's device is set               |
| `--fonts <system\|app>`        | The reader's fonts, or Inter and JetBrains Mono put into the page                               | `system`                                    |
| `--title <text>`               | The page's title                                                                                | the `heading` option, else the file's name  |
| `--brand <text>`               | Your name in the line under the page. Needs [a license key](#a-license-key-for-the-brand-flags) | Arbitrary UI                                |
| `--brand-link <url>`           | Where `--brand` links: an http or https address                                                 | no link                                     |
| `--no-brand`                   | No line under the page. Needs a license key                                                     | off                                         |
| `--readable-data`              | Keeps the data in the page as text you can read, which makes a bigger file                      | off: compressed                             |
| `--stdin-name <name>`          | What piped data is, such as `orders.yaml`. The page takes its title and file name from it       | `stdin`                                     |
| `--open`                       | Opens the page in your browser                                                                  | off                                         |
| `--time-limit <seconds>`       | Stops the command if it is still working after this long. `0` sets no limit                     | `60`                                        |

- **`--options` adds to the names** an aui file gives a field's `values`, and to its `label` in other languages, where both name the field the same way: `status` and `$[].status` are two settings. Every other option it sets replaces the file's.
- **To choose options**, see [aui-file.md](aui-file.md). `arbitrary-ui schema` prints them all as a JSON Schema.
- **Inline JSON goes in single quotes**: `--options '{"$":{"heading":"Q3"}}'`. When your shell garbles it, use a file.
- **Your own schema's `$ref`s** resolve from its folder. For inline or piped JSON, they resolve from the current folder.
- **A schema on the web isn't downloaded.** A warning gives its address. Download it, then pass the file to `--schema`.
- **Values that break the schema** are warnings, by path, and the page flags them: `$[3].amount: The schema expects at most 2,000.`

> [!WARNING]
> The page carries the whole data, hidden columns included. To keep something out, use the [`mask`](aui-file.md#what-a-field-is-called-and-whether-it-shows) option, `--select`, or `add-fields --drop` first.

### Words around the data

To send someone a page that explains itself, export a markdown file that embeds the data on a line of its own:

```markdown
# Open invoices

Every invoice still to be paid. Click a customer to see theirs.

[Invoices](invoices.csv 'embed')
```

Each embedded file shows as it does in the app, a markdown file as its text. It brings its own aui file, its folder's `aui.json`, its CSS and its schema. Values that break its schema are warnings and marked in the page, as in a file exported alone. One that can't be shown stays a link, with a warning.

Images, songs and other files the document shows or links to are carried too, and what the linked ones show. What a linked file links to stays behind. All of them have to be in the data's folder or below it. `export` says on stderr which linked files went along. In the page, a click on a link opens the file in the document's place. A file only named in a sentence or in code isn't, nor is a path in data that shows as text, not as a link or a picture. Their masks apply. A file that can't be written with its values masked, such as a workbook, is left out, with a warning; an embed of one shows its masked data all the same. If one of the files is there and can't be read, no page is written and the command fails, naming it. A page of audio files can reach hundreds of MB.

### Formulas with `--compute`

```sh
arbitrary-ui export orders.json --compute "total=price * qty" --compute "with VAT=round(total * 1.21, 2)"
```

[aui-file.md](aui-file.md#tables) says how to write a formula. When the data holds several tables, the column goes to the one whose columns the formula reads. When that doesn't settle it, a warning lists the tables: pick one with `--select`, or with `--table` in `expr` and `add-fields`.

To see what a formula gives before you export, use [`expr`](#trying-a-formula).

### One part with `--select`

The query is JSONPath ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)). The page carries only what it finds.

- **One match** shows as that value. Options still name it by its path in the file: `$.data.products[].price`.
- **Several matches** show as a list. Options name them as `$[*]`.
- **The page leaves out the schema's checks**, since the schema describes the whole file.
- **A markdown file can't be cut** this way. Use `arbitrary-ui select` for its parts.

### A license key for the brand flags

`--brand`, `--brand-link` and `--no-brand` need a valid license key. Without one, the line under the page stays **Arbitrary UI** and a warning says why. [embedding.md](embedding.md#a-license-key) says what each license allows.

The key is read from the `ARBITRARY_UI_LICENSE_KEY` environment variable, else from a file:

- Windows: `%APPDATA%\arbitrary-ui\license-key`
- elsewhere: `$XDG_CONFIG_HOME/arbitrary-ui/license-key`, or `~/.config/arbitrary-ui/license-key`

It is checked on your machine, with no request.

### A test report on a pull request

JUnit XML, Vitest's and Jest's JSON, CTRF and TRX open as a test report, failures first ([reading-formats.md](reading-formats.md#test-results)). Export one and publish it with the [gh-pr-artifact](https://github.com/github/gh-pr-artifact) extension:

```sh
npx vitest run --reporter=junit --outputFile=results.xml
arbitrary-ui export results.xml -o test-report.html
gh pr-artifact publish <pr> test-report.html --name test-report
```

In a GitHub Actions job that runs on `pull_request`:

```yaml
- run: npx vitest run --reporter=junit --outputFile=results.xml
- if: ${{ !cancelled() }}
  run: npx arbitrary-ui export results.xml -o test-report.html
- if: ${{ !cancelled() }}
  env:
    GH_TOKEN: ${{ github.token }}
  run: |
    gh extension install github/gh-pr-artifact
    gh pr-artifact publish ${{ github.event.pull_request.number }} test-report.html --name test-report
```

Keep `if: ${{ !cancelled() }}`: without it, a failing test stops the job before the report is published.

- **Other runners:**
  - pytest: `--junitxml=results.xml`
  - Jest: `--json --outputFile=results.json`
  - Playwright: `--reporter=junit`, with `PLAYWRIGHT_JUNIT_OUTPUT_NAME=results.xml`
  - Go: `gotestsum --junitfile results.xml`
  - .NET: `dotnet test --logger trx`
- **Maven and Gradle** write a file per test class. `export` takes one file.
- **An artifact holds 3.74 MiB.** Export warns when the page is bigger. GitHub answers such a page with a 503, which looks like an outage.

> [!WARNING]
> The report carries the machine's name and Java's system properties, hidden at first. Exported on your own machine, they are yours.

## What the page counts

`arbitrary-ui report <file>` prints the numbers the page shows, as JSON, counted over every row. Run it without options first, to learn the paths and names that options and formulas take. Then ask your question as options:

```sh
arbitrary-ui report sales.json --options '{"$": {"groupBy": "channel"}, "revenue": {"aggregate": "sum"}}'
```

```json
{
	"file": "sales.json",
	"tables": [
		{
			"path": "$",
			"items": 400,
			"shown": 400,
			"columns": [
				{ "name": "channel", "kind": "text" },
				{ "name": "revenue", "kind": "money" }
			],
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
				"measure": "count",
				"list": [
					{
						"label": "Online",
						"items": 199,
						"measure": { "value": 199, "text": "199" },
						"totals": []
					}
				]
			}
		}
	]
}
```

It takes the options of `export` that change what is counted or how it reads: `--options`, `--compute`, `--schema`, `--select`, `--data-only`, `--lang`, `--locale`, `--tz`, `--keys` and `--stdin-name`.

- **`shown`** is how many items the filters keep. Totals and groups count only those.
- **`timeZone`** names the time zone a table's figures go by, where one depends on it. A filter for a year, a group or the latest date reads each time written in UTC on the clock of that zone. So an order from the night of December 31 can count in either year. It is the computer's zone, or the one `--tz` gives. Quote it with the figure.
- **`value`** is the plain number, before any `multiplier`, and **`text`** the figure as its column's cells show it, with their unit or scale: a `total_cents` of 1999 and 500 has the value 2499 and the text "24.99". Money in several currencies has a total for each: `{ "CZK": 900, "EUR": 50 }`. So do numbers with units beside them that don't convert: `{ "kilogram": 46, "liter": 3 }`.
- **`multiplier`** says how much one number of `value` stands for: multiply by it before you quote the number. It is the column's option, or 0.01 for amounts in cents. Where the currencies differ, as yen have no cents, it is given for each: `{ "USD": 0.01, "JPY": 1 }`.
- **`unit`** names what a `value` counts in, where the column or a field beside it states it: `ms`, `percent`, `bytes`, `kilogram`. A sum of durations written as text, such as `PT45M`, is in `ms`.
- **`leftOut`** is how many filled cells a figure couldn't count, such as `about 20` among numbers. Say so when you quote the figure.
- **`fields`** lists the values outside the tables by path, such as a period above a CSV's table. `moreFields` counts those left off a long list.
- **A column marked `made`** is the app's own, so no option or formula can name it.
- **`checks`** says where a column differs from its `check` formula, **`notes`** holds the notes on items, and **`warnings`** what is wrong with the file and what was ignored.
- **`formulaProblems`** lists formulas with a mistake or with items they fail for.

A table inside a row, such as each order's lines, isn't listed. In a markdown file, each table, block of data and embedded file is a table, under its name (`$.blocks.sales`).

**Several files** are compared, as the app compares files opened together. For translations, `translations` lists what each language has `missing` and `wrong`, so a build can fail on it:

```sh
arbitrary-ui report config/locales/*.yml
```

## Trying a formula

`arbitrary-ui expr <file> <formula>` runs a formula on each table without adding it anywhere. It prints the columns the formula can read, the kind of value it gives, its first values, and the items it fails for.

```sh
arbitrary-ui expr orders.json "count(lineItems[quantity > 1])"
arbitrary-ui expr orders.json "price * qty" --values                             # [30, null, 20]
arbitrary-ui expr shop.json 'sum(orders[status == "paid"].total)' --root          # 1204.5
```

- **`--values`** prints the value for every item of one table. `null` is an item it failed for, or gives nothing for.
- **`multiplier`** on a table means the values are counted as the file counts them, to be multiplied by it: 0.01 for a formula over cents. With `--values`, a warning says so.
- **An amount** comes with its currency: `{ "amount": 1599, "currency": "EUR" }`, times the `multiplier`. In a column of numbers with a few percentages, a percentage comes as `"16%"`.
- **`unit`** names what the values count in, such as `ms` for `wait + pause` in milliseconds and seconds. With `--values`, a warning says so.
- **`timeZone`** names the time zone the formula took days in, as `year(created_at)` does with a time written in UTC. With `--values` or `--root`, a warning says so. `add-fields` warns too: it uses the computer's zone.
- **`--root`** works the formula out once, for the whole document. It reads no options, so it converts no units. Amounts in cents come whole: `sum(orders[].total_cents)` gives 24.99. Use `@` when the document is a list: `count(@[total > 100])`.
- **`--table <path>`** picks the table, such as `$.orders[].lines`.
- **`--lines`**, with `--values` or `--root`, prints one value a line.

It takes the options of `report` too. A duration is in milliseconds.

With `--values` or `--root`, a mistake in the formula exits with code 1. Without them the exit code is 0, and the mistake is under `error`, with its place.

## Parts of a file as data

`select` and `search` print parts of a file as JSON, each with its `path` and `line`:

```sh
arbitrary-ui select shop.json '$.orders[?@.total > 100].customer'
arbitrary-ui select shop.json '$..sku' --values --lines | sort -u
arbitrary-ui search shop.json "nováková"
arbitrary-ui search app.log 'timeout|refused' --regex --lines
```

```json
[{ "path": "$.orders[0].customer", "line": 3, "value": "Jana Nováková" }]
```

Both take `--options`, `--data-only`, `--stdin-name` and `-o`. `--lines` prints one match a line.

- **Masked fields** hold their mask, as in a file you'd send. A query or a search for the real value finds nothing.
- **A pattern in `--regex`, `match()` or `search()` can run forever**, as `(a+)+$` does on some texts. The command then stops at its [time limit](#what-every-command-does-alike): write the pattern another way, as more time won't help.

### `select <file> <jsonpath>`

`--values` prints the values without paths and lines.

### `search <file> <text>`

It ignores case and accents, and searches field names and values. A value is found as written in the file and as the page shows it: `paid` finds a status `P` that the options name "Paid".

| Option                          | What it does                                                    | Default                    |
| ------------------------------- | --------------------------------------------------------------- | -------------------------- |
| `--words`                       | Finds items that hold every word, in any of their values        | the text exactly as typed  |
| `--regex`                       | Reads the text as a JavaScript regular expression. Case matters | off                        |
| `--select <jsonpath>`           | Searches only what the query finds                              | the `select` option on `$` |
| `--max <n>`                     | Lists the first n matches. Stderr says how many there are       | 1000                       |
| `--locale <tag>`, `--tz <zone>` | How numbers and dates read, which are searched too              | the system's               |

Each match has:

- **`text`**: the value, or the part around the match when it is long (`cutStart`, `cutEnd`)
- **`ranges`**: where the matches are in `text`, as `[start, end)`
- **`"shown": true`**: the match is in the text the page shows, not in the file
- **`"key": true`** and **`count`**: a field name matched, and how many items have it. It is listed once.
- **`parts`**: with `--words`, the paths of the values that hold the words
- **`embed`**: the match is in a file the markdown file embeds. It holds that `file`, and the `path` and `line` in it.

### Paths in a markdown file

| Part                 | Path                                                                              |
| -------------------- | --------------------------------------------------------------------------------- |
| a text block         | `$.blocks[2].text`                                                                |
| a table's row        | `$.blocks[1].rows[4]`                                                             |
| a table's cell       | `$.blocks[1].rows[4].day`                                                         |
| the front matter     | `$.frontMatter`                                                                   |
| a code block of data | `$.blocks[3].value`. Options also take the name on its fence: `$.blocks.sales`    |
| an embedded file     | `$.blocks[4]`: its path and caption. To query what it holds, `select` on the file |

A match has a `section`, the headings it is under: `"[3.4.2] - 2026-11-11 › Fixed"`.

## The differences between two files

`arbitrary-ui diff <old> <new>` prints what changed, as a Markdown list:

```md
**Differences from first to second**

- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`
```

```sh
arbitrary-ui diff first.json second.json rules.aui.json
arbitrary-ui diff prices.2026-09.csv prices.2026-10.csv --options '{"$":{"compare":{"by":"SKU"}}}'
arbitrary-ui diff old.json new.json --format patch -o changes.json
```

- **`--format patch`** writes a JSON Patch (RFC 6902) that turns the first file into the second. It doesn't reorder lists. Two texts, such as markdown or source code, always give a line-by-line diff instead.
- **Rules** for what to leave out, or how far numbers may differ, go in an aui file given with the two, or in `--options` ([comparison-rules.md](comparison-rules.md)). A path starts with `*` for either file: `{"$.*.requestId": {"compare": false}}`.
- **Items match by a key**, such as an ID, guessed unless `by` names it. When the key you named can't be used, stderr says what was used instead.
- **Expected changes** are listed apart, those that didn't happen too. The patch leaves them out, and names those that didn't happen on stderr.
- **Translations** also list each text whose placeholders differ from the source language's.
- **A `mask`** in either file's aui file covers both files. A changed value that looks the same masked gets a number: `a•••@x.com` → `a•••@x.com (2)`.
- **What isn't compared** is named under the list, such as differences the rules leave out. With `--format patch` it goes to stderr.
- **`--lang <tag>`** sets the list's language.

## A copy with columns added or left out

`arbitrary-ui add-fields` writes a copy of the data for software that can't read nesting, such as a spreadsheet or a database import. Columns the options add become real fields: a formula, converted money, a nested field.

```sh
arbitrary-ui add-fields orders.json                       # writes orders.with-fields.json here
arbitrary-ui add-fields orders.json --options '{"$": {"columns": ["...", "customer.name", "lineItems[].sku"]}}'
arbitrary-ui add-fields orders.json --compute 'total=price * qty' --drop 'price,qty' -o -
```

| Option                     | What it does                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `--compute <name=formula>` | Adds a column worked out by a formula. Repeat it for more                                                                        |
| `--drop <names>`           | Leaves these columns out. Repeatable                                                                                             |
| `--pick <names>`           | Leaves out all but these. Repeatable                                                                                             |
| `--drop-hidden`            | Leaves out every field whose options set `hidden`                                                                                |
| `--table <path>`           | The list these apply to, such as `$.orders[].lines`. Repeatable, but not with `--compute`. Unset: the outermost lists of objects |

It also takes `--options`, `--schema`, `--data-only`, `--stdin-name` and `-o`.

- **Quote a list of names.** PowerShell splits it at the commas otherwise.
- **Nothing is written** when a formula has a mistake, or a name matches nothing: `--drop: no column "emial" at $ (did you mean "email"?).`
- **A formula that fails for some items** gives `null` there, and stderr says for how many.
- **Masked fields** are written masked.
- **Values are plain**, not as shown. Stderr names the unit of a formula's numbers: `added $: total (ms)`. A time between two dates is in milliseconds, and a joined list is text (`Shoes, Coffee`).

The copy keeps the file's format where it can:

| The file                         | The copy                                           |
| -------------------------------- | -------------------------------------------------- |
| JSON, JSON lines                 | the same                                           |
| CSV, TSV                         | the same, with its delimiter and line ends         |
| JSONC                            | JSON, without the comments                         |
| YAML                             | YAML, without comments, anchors and quoting styles |
| Other logs                       | JSON lines (`.ndjson`)                             |
| XML, TOML, guarded JSON, a token | JSON                                               |

## Changing one value in a file

`arbitrary-ui set <file> <jsonpath> <value>` changes one value in the file itself. The rest of the file stays as it was.

```sh
arbitrary-ui set orders.csv '$[1].total' 8.25
arbitrary-ui set orders.csv '$[?@.id == 1002].total' 8.25
arbitrary-ui set report.md '$.blocks[2].value[0].ms' 3100
```

- **It works on** JSON, CSV and TSV files, markdown tables, and blocks of CSV or JSON in markdown.
- **The query must find one value.** `select` lists the paths. Unlike there, a query here reads the real values of masked fields: you're changing your own file. An empty cell or a missing key takes its place in full: `$[3].total`.
- **Write the value as the file writes it**: `20.03.2024` in a column of such dates, `3,5` where the aui file says `"sourceLocale": "de"`. The query compares the values as `select` prints them: `$[?@.amt == 1.5]`.
- **A list in one cell** (`"separator"`) is set whole, as the cell writes it: `'$[0].tags' 'gift;new'`.
- **In JSON, a string stays a string.** Where the file has a number, `true`, `false` or `null`, a new value of those kinds is written bare, and anything else as a string.
- **It prints** what the file held (`was`) and holds now (`now`). `"added": true` says that the file had no such key or cell, which a mistyped path adds. `"numberToText": true` says that text is now where numbers were, and `"dateToText": true` the same of dates. With `"othersToText": true` it is the others of the column, which no longer read alike.
- **`--locale <tag>`** helps to read a file that isn't UTF-8.

## Where each option comes from

`arbitrary-ui options <file>` lists the options that apply to the data, each with the aui file that sets it:

```json
{
	"key": "amount",
	"option": "label",
	"value": "Paid",
	"from": "aui.json files[1]"
}
```

A JSON Schema that an aui file names is listed too, as the option `schema` of `$`.

`files[1]` is the second entry of the `files` list in that file's `"$"`. Look here before you edit an option. The data's own aui file wins over the folder's, so an edit in the wrong one changes nothing.

It takes `--options`, `--data-only`, `--lang`, `--stdin-name` and `-o`.

## Inferring a schema from the data

`arbitrary-ui infer-schema <file>…` writes a JSON Schema of the data, and warns of values that look like mistakes. Give several files of one kind, such as five responses of an API, and the schema fits them all. See [schema-inference.md](schema-inference.md).

## What a web page says about itself

`arbitrary-ui page` reads a saved web page. It doesn't fetch, so save the page first:

```sh
curl -sL -o mug.html https://shop.test/mug
arbitrary-ui page mug.html --url https://shop.test/mug
```

`--url` is the address the page's relative links resolve against. The JSON has these keys, for what the page holds:

- **`page`**: title, description, language, canonical and hreflang links, and other meta tags
- **`pageNotes`**: what looks wrong there, such as two titles
- **`jsonLd`** and **`invalidJsonLd`**: its JSON-LD, and blocks that aren't valid JSON, which search engines ignore
- **`nextData`**, **`nuxtData`**, **`queries`**, **`apollo`**, **`fetched`**: the data a Next.js, Nuxt or SvelteKit page carries, its TanStack Query and Apollo caches included

## For agents

[The agent skill](../plugins/arbitrary-ui/skills/arbitrary-ui/SKILL.md) says which command answers which question. In Claude Code, install it with `claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui`. For another agent, copy its folder into the agent's skills folder.

For an agent without skills, put this in your project's AGENTS.md:

```markdown
## Data files

To show a data file to a person, or to answer a question about its numbers, use the
arbitrary-ui command line (`npx arbitrary-ui --help`):

- `arbitrary-ui export <file>` writes one HTML page that opens offline. Export first
  with no options, look at it, and add options only for what it gets wrong, in an aui
  file beside it: `orders.aui.json` for `orders.csv`.
- `arbitrary-ui report <file>` prints the totals and groups the page shows, as JSON.
  Quote its numbers; never add up rows yourself.
- `arbitrary-ui select <file> '<jsonpath>'` and `search <file> <text>` read a part.
- Read every `warning:` it prints: the file is damaged, or an option does nothing (it names the closest field).
```

- **In a chat app that shows pages**, the agent can show a file in the conversation, where you can change it. The plugin sets that up too; for other apps, see [chat.md](chat.md#setting-it-up).
- **Take a number from `report`**, never from adding up what you read.
- **Get a field's path** by searching for its name. `$.orders[0].email` becomes the query `$.orders[*].email`.
- **Have a schema of the data already**, such as an API's? Pass it with `--schema` before you write any options.
- **An export that arrives under a new name each time** needs its view in the folder's `aui.json`, not in an aui file per export ([aui-file.md](aui-file.md#options-for-some-files-only)).
- **For a page in another language**, put the field names in that language into the aui file ([aui-file.md](aui-file.md#labels-in-other-languages)), then export with `--lang`.
