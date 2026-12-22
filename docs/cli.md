# Command line

`arbitrary-ui export` turns a data file into one `.html` page. It is the same page the app's **Export** button saves: tables, charts, formatted values, sorting and filtering. Everything is inside the file, and nothing is fetched.

It is meant for you at a terminal, and for an agent asked to "make a page of this". The agent picks the data, writes options and CSS for how it should look, exports, and opens the result for you to see.

```sh
arbitrary-ui export orders.json --open
arbitrary-ui export orders.json --options view.aui.json --css view.css --theme paper -o q3.html
arbitrary-ui infer-schema orders.json -o orders.schema.json
arbitrary-ui export shop.json --select '$.data.products' --open
arbitrary-ui select shop.json '$.data.products[?@.price > 100].name'
arbitrary-ui search shop.json "nováková"
arbitrary-ui diff config.test.json config.prod.json --format patch
arbitrary-ui page saved-page.html
arbitrary-ui schema > aui.schema.json
curl -s https://api.example.com/orders | arbitrary-ui add-fields - --drop email -o -
```

It prints the path of the page it wrote.

- **Problems it worked around**, such as an option it ignored or a theme it couldn't find, go to stderr as `warning: …`.
- **A key that matches no field**, in `--options` or the data's own aui file, is a warning too, with the closest field: `"amount" (did you mean "Amount"?) matches no field`. A folder's `aui.json` isn't checked: its keys may be meant for other files.
- **Options that work on a table alone**, such as `groupBy`, `chart`, `scatter` or `compute`, set on a path that isn't a table, are a warning that names the table whose columns they name: `"$" isn't a table, so groupBy there does nothing. Put it under "$.orders"`.
- **A `scatter` that draws no dot** is a warning that says why: `"who" holds no numbers or dates`.
- **Values that break the schema** go to stderr too, by path, for example `warning: $[3].amount: The schema expects at most 2,000`. It lists the first 20 and a count of the rest. The page flags them too.
- **Data it can't read, or an aui file that isn't JSON,** stop it with exit code 1.

`arbitrary-ui <command> --help`, `-h` or `arbitrary-ui help <command>` prints that command's usage and options alone.

## Data from a pipe

Give `-` as the data file to read stdin. Every command takes it but `set` and `diff`, which work on files.

```sh
curl -s https://api.example.com/orders | arbitrary-ui select - '$.orders[*].id' --values --lines
kubectl get pods -o yaml | arbitrary-ui report - --stdin-name pods.yaml
```

- **`--stdin-name <name>` says what the data is.** JSON, JSON Lines, CSV, XML, TOML, Excel and Parquet are told by their content. YAML, Markdown and source code are told by a file's name, so give one: `orders.yaml`. `export` takes its title and its file name from it, so `--stdin-name orders.yaml` writes `orders.html`; without it, `stdin.html`.
- **Text that reads as nothing but text** gets a `warning:`, unless you named it.
- **Empty stdin** stops with exit code 1. The command before it in the pipe has usually failed.
- **Nothing is read beside it**, and no copy is written to disk: the data stays in memory.
- **`-o -` prints to stdout** in every command, `export` and `add-fields` included, which write a file by default. Warnings go to stderr, so they never mix with the data.
- **`-o` never writes over the data file**, by whatever name you give it: another letter case or a link is the same file.
- **Windows PowerShell 5.1** turns letters outside ASCII into `?` when it pipes text to any program. Pass a file there, or use PowerShell 7.

## Completion in your shell

`arbitrary-ui completion <shell>` prints a completion script for `bash`, `zsh`, `fish` or `pwsh`. It completes commands, each command's own options, and the values of options that take one of a few. Load it from your shell's startup file:

| Shell      | The line to add                                                   |
| ---------- | ----------------------------------------------------------------- |
| bash       | `eval "$(arbitrary-ui completion bash)"`                          |
| zsh        | `source <(arbitrary-ui completion zsh)`, after `compinit`         |
| fish       | `arbitrary-ui completion fish \| source`                          |
| PowerShell | `arbitrary-ui completion pwsh \| Out-String \| Invoke-Expression` |

It works for `aui` too.

## Installing

Install it from npm with `npm install -g arbitrary-ui`, or run it once with `npx arbitrary-ui`. Each release also attaches the package as `arbitrary-ui-cli-<version>.tgz` ([development.md](development.md#releasing)). To build it yourself, `npm run pack:cli` writes `apps/cli/build/arbitrary-ui-<version>.tgz`.

The package holds `cli.mjs` with its license, notices and SBOM, and a README. It needs Node 24 or later and has no dependencies.

[The Command line example](https://ui.arbitrary.one/app?example=command-line) sums up what it adds.

Installing it gives you two commands that do the same: `arbitrary-ui` and `aui`, the shorter one for typing. This page writes `arbitrary-ui`. `arbitrary-ui --version` prints the version. A build that isn't a release adds the commit it was built from, and `-dirty` when files had changed: `0.5.0+07be39d2-dirty`.

```sh
npm install -g path/or/url/to/arbitrary-ui-cli-<version>.tgz   # then: arbitrary-ui export …
npx --package path/or/url/to/arbitrary-ui-cli-<version>.tgz arbitrary-ui export …   # without installing
node apps/cli/build/cli.mjs export …                            # from this repo, after npm run build:cli
```

With a local tarball, give npx `--package`. If you give it a bare Windows path instead, npx runs the path as a command, and Windows asks which app opens a `.tgz`.

## What goes into the page

### 1. The data

It reads what the app reads: JSON, JSONC, YAML, TOML, XML, CSV, TSV, Excel workbooks, Parquet, logs, NDJSON, markdown, sound, image and video files, and PDFs.

A markdown file takes the files it embeds into the page (`[Orders](orders.csv "embed")`), each with its own aui file and JSON Schema, and the markdown file's options over them. That makes a page for someone else: a heading and a few sentences that say what they're looking at, with the data as tables they can sort, filter and group. A Parquet file or a workbook embeds too, read whole. An embed it can't read is a `warning:`, and stays a link: a missing file, one over 10 MB (3 MB for a workbook), one its reader couldn't read, or a kind that doesn't show in place, such as a PDF or a picture.

The page also carries every other file at or below the data's folder that the document names by its path: images, songs and their lyrics, shaders, an opened PDF. They play and show in the page as they do in the app. The page grows by about four thirds of their size, so an album of FLAC files makes a page of hundreds of MB.

### 2. What lies beside it

It reads the files beside the data, by the same names the app uses:

- `orders.aui.json`, its options, with its labels in the page's language
- `orders.css`
- the `aui.json` of the data's folder, which applies to every data file in it
- the schema: `orders.schema.json`, or the file the data's own `"$schema"` points to within its folder

A YAML file's comments describe its values. `--data-only` reads the data file alone, none of the files in this list.

`--compute name=formula` is the `compute` option without writing JSON. It goes on the table `--select` picks, else on the data's table wherever it sits (`$.data.orders` in an API response). Where the data holds several tables, it takes the one whose columns the formulas read; when that doesn't settle it, it warns with their paths: pick one with `--select`. In `add-fields` and `expr`, pick it with `--table`; there, a formula with nowhere to go stops the command. A list with one item is a table like any other. It may be repeated: `--compute "total=price * qty" --compute "with VAT=round(total * 1.21, 2)"`. Formulas are written as in [aui-file.md](aui-file.md#tables).

### 3. `--schema`

A JSON Schema of the data, used in place of the one beside it. It is used like the schema beside a file ([json-schema.md](json-schema.md)): titles, descriptions, formats, enums and the order of columns.

- A schema the agent already has, such as one generated from a model or an OpenAPI response schema, says all this without writing options.
- Its `$ref`s to other files resolve from its folder. For `-` or JSON written in place, they resolve from the current folder. A `$ref` it can't find is a warning.
- It takes a file, `-` or JSON in place.

### 4. `--options`

These options are laid over the aui files beside the data, key by key and option by option. For example, `{ "amount": { "label": "Total" } }` relabels `amount` and keeps the format `orders.aui.json` gave it.

It takes a file, `-` for stdin, or JSON written in place (`--options '{"$":{"heading":"Q3"}}'`).

### 5. `--css`

This CSS comes after the CSS beside the data, so it wins. It takes a file or `-`.

### 6. `--select`

A JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)), for when the page should show one part of a large file. Examples: `--select '$.data.products'`, `--select '$..orders[?@.total > 100]'`. When `--select` isn't given, a `select` option on `$` ([aui-file.md](aui-file.md)) does the same.

- **One match** shows as that value, still at its place in the file. Options name it by its paths in the file (`$.data.products[].price`).
- **Several matches** show as a list of them, a document of its own. Options name it as `$[*]`.
- **The page carries only what was selected**, masked as the app shows it. It leaves the schema out, because the schema describes the whole file and would flag the part. The warnings still check the file against the schema.
- **The query reads the values as written**, before the masks, as in the app. A filter on a masked field still finds the item, which the page shows masked.
- **A markdown file** shows whole, as in the app: `--select` on one stops it. `arbitrary-ui select` reaches its parts.
- **A query that isn't JSONPath** stops it, with the message and a caret under where it went wrong. A query that finds nothing stops it too.
- **A filter's `match()` and `search()`** take a regular expression and run it as JavaScript does, with no time limit. A pattern like `(a+)+$` can take forever on a long value. Stop it with Ctrl+C.

### 7. `--theme`

One of:

- a built-in theme: `slate` (unset), `color-blind-safe`, `paper`, `nord`, `raw`, `terminal`
- a `name.theme.css` beside the data, by its name
- a path to a `.theme.css`

### The aui file's schema

`arbitrary-ui schema` prints the JSON Schema of an aui file. Read it before writing options. [aui-file.md](aui-file.md) covers what each option does, and [css.md](css.md) the CSS hooks and how themes work.

### Where each option comes from

`arbitrary-ui options <file>` prints the options that apply to the data, as JSON. Each has its key, its value in the language of `--lang`, and `from`: the aui file it comes from.

- `aui.json files[1]` means the folder's `aui.json`, its second entry of the `files` list.
- `orders.aui.json` means the data file's own.
- `--options` means the flag, laid over them.

```json
{
	"key": "amount",
	"option": "label",
	"value": "Paid",
	"from": "aui.json files[1]"
}
```

An option the data's own aui file sets wins over the folder's. So check here before editing an option: changing it in the file it doesn't come from changes nothing on the page.

## Inferring a schema from the data

`arbitrary-ui infer-schema <file>` writes a JSON Schema (draft 2020-12) of a data file. It writes to stdout, or to the file `-o` names. The schema holds:

- each field's type
- the formats JSON Schema defines that the viewer recognizes
- the few values a field takes
- the fields every item has
- a `$comment` on each, saying what it rests on

`--comments stdout` lists the explanations apart, and `--comments none` leaves them out.

A value that looks like a mistake (1 in 1,000 or fewer) is left outside the schema. It is named on stderr, as `warning: $[211].status: …`.

[schema-inference.md](schema-inference.md) says what it writes, with an example of each.

## How it reads

| Option                         | Default                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `-o, --out <file>`             | `<name>.html` in the current folder                                                                                                 |
| `--lang <tag>`                 | the system's language; `en`, `cs`, `sk`, `uk` are built in                                                                          |
| `--locale <tag>`               | `--lang` when given, else the reader's when they open the page                                                                      |
| `--tz <zone>`                  | the reader's                                                                                                                        |
| `--dates <absolute\|relative>` | `absolute`                                                                                                                          |
| `--keys <labels\|names>`       | `labels`: headings from the keys' labels                                                                                            |
| `--dark`, `--light`            | as the reader's device is set                                                                                                       |
| `--fonts <system\|app>`        | `system`: the fonts of whoever opens the page. `app` puts Inter and JetBrains Mono into it                                          |
| `--title <text>`               | the `heading` option on `$`, else the file's name                                                                                   |
| `--brand <text>`               | Arbitrary UI, linking to its site: the small line under the page. Needs a license key ([below](#a-license-key-for-the-brand-flags)) |
| `--brand-link <url>`           | none: `--brand`'s text links nowhere; http or https only                                                                            |
| `--no-brand`                   | off: no line under the page                                                                                                         |
| `--readable-data`              | off: the data is compressed, which makes a table many times smaller                                                                 |
| `--open`                       | off: opens the page in the default browser                                                                                          |

### A license key for the brand flags

`--brand`, `--brand-link` and `--no-brand` take effect only with a valid license key. Without one the line stays **Arbitrary UI**, and a warning on stderr says why. What each license allows is in [embedding.md](embedding.md#a-license-key-on-the-tag).

- **Where the key comes from:** the `ARBITRARY_UI_LICENSE_KEY` environment variable, else a file named `license-key` in your config folder. That is `%APPDATA%\arbitrary-ui\license-key` on Windows, and `$XDG_CONFIG_HOME/arbitrary-ui/license-key` or `~/.config/arbitrary-ui/license-key` elsewhere.
- **Checked on your machine.** The command checks the key's signature itself and makes no request.
- **With a key and no brand flags**, the line credits you: **Arbitrary UI · Acme Inc.**

## A test report on a pull request

A test run's results open as a test report with no aui file: JUnit XML, Vitest's and Jest's JSON, CTRF and TRX ([reading-formats.md](reading-formats.md#test-results)). The run's counts come first, then one table of its tests. Failed tests come first, each with its message on a line under it, then the slowest. Each duration shows as a bar, and search finds a test by any word of its name or file.

The exported page also works as a pull request artifact on GitHub, where a runner's own HTML report shows blank. Run the tests, export, then publish with the [gh-pr-artifact](https://github.com/github/gh-pr-artifact) extension:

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

- **Publish when tests fail too.** The runner exits with an error when a test fails, which is when the report matters: `if: ${{ !cancelled() }}` runs the steps anyway.
- **Other runners' results:**
  - pytest: `--junitxml=results.xml`
  - Jest: `--json --outputFile=results.json`
  - Playwright: `--reporter=junit`, with `PLAYWRIGHT_JUNIT_OUTPUT_NAME=results.xml`
  - Go: `gotestsum --junitfile results.xml`
  - .NET: `dotnet test --logger trx`
- **Maven and Gradle write a file per test class.** Export reads one file, so pick the one you want.
- **An artifact holds 3.74 MiB.** The page carries about 1.4 MB of the viewer, which leaves room for about 200,000 rows of short values, or 30,000 with a paragraph of text each. A bigger page gets a warning: GitHub answers it with a 503, which looks like an outage.
- **The machine's details stay in the page.** The machine's name and Java's system properties start hidden, but an export carries them. In CI that's the runner's. Exported on your own machine, it carries yours.
- **Your aui file beside the results wins**, as for any file: `results.aui.json` can rename, hide or sort the columns.

[The GitHub pull requests example](https://ui.arbitrary.one/app?example=github-pull-requests) sums up what a pull request shows.

## A copy with columns added or left out

Options can add columns that aren't in the file. The app marks them as calculated. Examples:

- a nested field added as a column (`"columns": ["...", "customer.name"]`)
- a list's items joined (`"columns": ["...", "lineItems[].sku"]`)
- money converted (`convert`)
- a formula (`compute`, or `--compute`): a list's total, the time between two dates, `sum(lineItems[].total)`, `deliveredAt - placedAt`

`arbitrary-ui add-fields` writes a copy of the data where these columns are real fields. This is for software that can't read the nesting, such as a spreadsheet, a database import or a script. The web app saves the same copy from **The data with the added columns** under Export, with the options it shows.

```sh
arbitrary-ui add-fields orders.json                         # writes orders.with-fields.json here
arbitrary-ui add-fields orders.csv --options view.aui.json -o flat.csv
arbitrary-ui add-fields orders.json --compute 'total=price * qty' --drop 'price,qty' -o -
```

The last one prints a copy where `total` has taken the place of the two columns it is worked out from:

```json
[
	{ "id": 1, "total": 30 },
	{ "id": 2, "total": 20 }
]
```

- **What it adds.** Each column the options add to a table, as the table shows it.
  - Each column goes right after the field it comes from, under the column's key (`customer.name`, `amount_EUR`), or a formula's name (`subtotal`), in every row of the table.
  - A cell the table shows empty is `null`. In CSV, it is an empty cell.
  - Tables inside rows (`"$.orders[].lineItems"`) get their columns too.
- **When a formula fails.**
  - For some items: the copy has `null` there, and stderr says for how many and why: `$: r gives null for 1 of 3 items. The first: Division by zero`.
  - A mistake in the formula, or a column that isn't there, stops it with exit code 1 and nothing is written.
  - So does leaving out a column that a failed formula reads: those items would lose both.
  - There is no time limit, unlike on the page.
- **What stays.** Every field the file had stays, in its order, but the ones you leave out.
  - A number keeps its spelling: `1.50`, `1E5`, `1e400`. Where the copy is JSON and the file isn't, a spelling JSON doesn't have (`0x1F`, `1_000`) becomes the same number.
  - Fields with a `mask` option are written masked, as an exported page carries them.
  - A column the data already has is never written again. So running it on its own copy changes nothing.
- **What you leave out.**
  - `--drop 'email,phone'` leaves out these columns. `--pick 'id,total'` leaves out all but these. Both can be repeated, and both see the added columns too. Quote the list: PowerShell splits it at the commas otherwise. A column with a comma in its name works as it is: `--drop 'Last, First'`.
  - They apply to the outermost lists of objects in the data, whether a list has one item or a thousand. `--table '$.orders[].lines'` names another one, and can be repeated. When the data has several outermost lists, `--pick` needs it.
  - `--drop-hidden` leaves out every field whose options set `hidden`, wherever it is: in a table, in a nested object, at the top.
  - A name or a `--table` that matches nothing stops it with exit code 1 and the closest one: `--drop: no column "emial" at $ (did you mean "email"?).` Nothing is written.
  - Two CSV columns with the same heading both go.
- **Values, not what the cell shows.** The column's label, format and other options aren't in the copy.
  - A converted amount is a number rounded to its currency's cents.
  - A time between dates is in milliseconds.
  - A joined list is text (`Shoes, Coffee`).
- **The same options as export.** It reads the aui files beside the data, `--options` over them, `--schema` in place of the schema beside it, and `--data-only` for none. Nothing is written beside the copy: no aui file, CSS or schema.
- **What it prints.** The path of the copy, or with `-o -` the copy itself. To stderr, what each place gained and lost: `added $: customer.name, subtotal`, `dropped $.orders[].customer: email`.
  - When no option adds a column, the copy holds the data as it is, and a warning says so.
  - When the lists are empty, there is nothing to check names against: a warning says that too.

The copy is in the file's own format. It loses what that format's writer can't carry:

| The file                       | The copy                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------ |
| JSON                           | JSON, indented as the file was (tabs, spaces, or on one line)                  |
| JSONC                          | JSON: its comments and trailing commas are gone                                |
| YAML                           | YAML, one document per document: comments, anchors and quoting styles are gone |
| CSV, TSV                       | The same delimiter and line ends, each cell as written, the new columns beside |
| JSON lines (`.jsonl`, `.log`…) | JSON lines, each line's fields as written                                      |
| Other logs (logfmt, syslog…)   | JSON lines of the entries the app reads (`.ndjson`), with a warning            |
| JSON with a prefix or chunked  | Plain JSON, with a warning                                                     |
| XML, TOML                      | JSON, with a warning                                                           |

Wrappers the app reads through are written as shown:

- a database's typed values (`{ "$date": … }`) as the value
- a GraphQL connection as its list
- a list of key/value pairs as an object

Markdown, sound, image and video files and PDFs have no tables to add to. For them, it stops with exit code 1.

## Changing one value in a file

`arbitrary-ui set` changes a single value in the file itself. Only that value's characters change: comments, layout, line ends and the encoding stay.

```sh
arbitrary-ui set orders.csv '$[1].total' 8.25
arbitrary-ui set report.md '$.blocks[2].value[0].ms' 3100
arbitrary-ui set config.json '$.server.port' 8080
```

- **The query names one place** (`$[1].total`), or is a search that finds exactly one value (`$[?@.id == 1002].total`). `select` lists the paths to pick from. In a markdown file a block goes by its place, as `select` prints it.
- **The value is given as written in the file**: `20.03.2024` in a column of dates written so, not a date in another form.
- **A CSV field is quoted when it has to be**, and a field that was quoted stays quoted. In a markdown table a `|` is escaped.
- **In JSON**, a string stays a string. A number, `true`, `false` or `null` stays bare when the new value is one of those too, and anything else is written as a string.
- **It works on** CSV and TSV files, JSON files, markdown tables, and blocks of CSV or JSON in a markdown file. YAML, TOML and XML aren't written yet.
- **A value the file leaves out is written anew**: a field at the end of a CSV row shorter than its header, a key a JSON object lacks (after its other fields), a markdown table's empty or missing cell. `select` doesn't list such a value, so name its place: `$[3].total`.
- **It refuses** a value the file has no place for, such as a computed column, a column the header lacks, a whole row, or the text around a table.
- **It reads the file again before writing.** If the change would add or lose rows or fields, nothing is written.
- **A UTF-8 file is changed where the value is on disk**: a value of the same length writes only its own bytes, and one of another length moves only what follows it. Setting value after value in a large file doesn't write the whole file each time. A file in another encoding is written whole, in that encoding. A character it lacks goes with the format's own escape (`\u0159` in JSON, `&#x159;` in XML); where the format has none, such as a CSV, nothing is written and the exit code is 1.
- **It prints** the path, what the file held (`was`) and what it holds (`now`), as JSON.

The aui file's options beside the data aren't read: a column the options split into a list is set as its whole cell.

## The differences between two files

`arbitrary-ui diff` compares two data files as the app compares files opened together. It writes what differs, as either:

- a Markdown list to paste into a ticket
- a JSON Patch (RFC 6902) that turns the first file into the second

```sh
arbitrary-ui diff get-order.first-call.json get-order.second-call.json get-order.aui.json
arbitrary-ui diff prices.2026-09.csv prices.2026-10.csv --format patch -o changes.json
```

```md
**Differences from first to second**

- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`
```

- **The rules.** An `.aui.json` given with the files holds the comparison's rules, as in the app ([Comparison rules](comparison-rules.md)). It belongs to neither file by name, and isn't a folder's `aui.json`.
  - The rules cover fields not compared, lists in any order, a tolerance for numbers, letter case, and spaces at the ends of text.
  - `--options` lays more over it.
  - A path starts at the comparison, with `*` for each file: `"$.*.requestId"`, not `"$.requestId"`. A rule on a path that matches nothing is warned of, with the path meant when that matches.
  - Each data file's own `.aui.json` beside it applies to its part.
  - `--data-only` reads neither those nor the folders' `aui.json`.
- **Folders' `aui.json`.** The `aui.json` in each file's folder applies to both files.
- **Which comes first.** The first file given is the old side, the second the new one, whatever their names. The app orders files by name instead, since a picker's order means nothing.
- **Masks.** A field with a `mask` option is compared and written masked, as the app shows the comparison. So two values that mask alike count as the same.
  - Two markdown files are masked where the app masks them: front matter, tables and code blocks of data. A mask reaches them by name or by path (`$.blocks.sales[].email`).
  - Each masked value is written over its place in the text, and the texts are then compared. A value with no exact place, such as in TOML front matter, masks its whole line.
  - Any other text is masked whole by a mask on `$`.
  - `--data-only` gives the difference as written, since it skips the aui files beside the data and the folders' `aui.json`.
- **Two texts**, such as markdown files, notes or source code, compare as text. The output is their difference line by line, as `git diff` writes it, the first file given first. `--format` doesn't change it.
- **Two images, or two sounds,** compare what the app shows under them: format, size, colors, when each was taken, an animation's frames. The field naming each one's own file is left out, since it always differs.
- **Two objects** are compared key by key. Lists of objects match by their id field (`id`, `key`, `name`…) or by the rules' `by`, wherever they sit.
- **Two lists of rows**, such as two CSV exports, match rows by their key column. That is the rules' `by` when it names one: `--options '{"$":{"compare":{"by":"SKU"}}}'`. Rows without a value in it are matched by what they hold ([How items are matched](comparison-rules.md#how-items-are-matched)). When the key can't be used, stderr says why and what matches the rows instead. A column only one side has is mentioned once in the list, and the patch adds or removes it on every row.
- **Two languages' translations** (`en.json` and `cs.json`) also list, under **Wrong placeholders**, each translation whose placeholders differ from the source language's (`{cout}` for `{count}`). With `--format patch` they go to stderr. The [`sourceLanguage`](aui-file.md) option names the source.
- **Expected changes** ([comparison-rules.md](comparison-rules.md#expected-changes)) aren't differences. The list names them apart, under **Expected changes**, each with its reason. The patch leaves them out.
- **The patch** lists each value's change first. Then come removals, from the end of a list back. Then come additions at its end. So it applies in order. It doesn't reorder: a list matched by id or as a set comes out in the first file's order, with additions at the end.
- **Numbers** are written with the decimals the files have, `16.90` or `5.00`, in both formats. In the patch they stay numbers. One written with a comma (`16,90`) comes out as `16.90`.
- **`--lang`** sets the list's language (`en`, `cs`, `sk`, `uk`).
- **Output.** It prints the text, or with `-o` writes it and prints the path.
- **Errors.** It stops with exit code 1 when it gets more or fewer than two files that can be read, or files that aren't two objects or two lists of items.

The app's comparisons copy the same two formats from **Copy differences…**.

## What the page counts

`arbitrary-ui report` prints, as JSON, the numbers the page shows. It also describes the file: run it without options first, to learn the paths and names that options, formulas and `--select` take. For each table, that is:

- its path, which options reach it by (`$.rows`, `$.data.orders`)
- its columns, each with what it holds as a formula reads it (`number`, `day`, `money`, `text`…), and the heading the options give it
- its items
- the items its filters keep
- the totals its options ask for (`aggregate`), a computed column's included
- the notes on its items, by item key, in the aui file's form (`notes`)
- with `groupBy`, each group's items, totals and the chart's measure

Beside the tables, `fields` lists every value outside them by its path, such as a CSV file's `currency;EUR` line above its table (`$.currency`). Long text is cut at 80 characters. After 50 fields, `moreFields` counts the rest.

It takes the same options as export, so the numbers are the ones the exported page would show.

In a markdown file, each table, each code block of data and the front matter count as tables.

- **Each is listed by the name options reach it by** (`$.blocks.sales`, `$.blocks["#over-time"]`), else by its place.
- **Files the markdown file embeds** are read from beside it, each with its own aui file and JSON Schema, under the embed's name (`$.blocks.timings`). An embed it can't read is a `warning:`.

```sh
arbitrary-ui report sales.json --options sales.aui.json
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
				{ "name": "date", "kind": "day" },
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
				"chart": "pie",
				"measure": "revenue",
				"list": [
					{
						"label": "Online",
						"items": 199,
						"measure": { "value": 64631.63, "text": "€64,631.63" },
						"totals": []
					}
				]
			}
		}
	]
}
```

- **Translations keyed by language** (`{ "en": {…}, "cs": {…} }`) are listed under `translations`: the `source` language, how many texts each language has `missing` and `wrong`, and each translation with a wrong placeholder, by its `key` and `language`, with its `problems`. A build can fail when `wrong` isn't empty.
- **Every item, counted by the page's code.** It counts every item the filters keep, as the page does.
- **Each figure twice.** `value` is the plain number, such as `1234.5`. `text` is the figure as shown, in `--lang`, `--locale` and `--tz`.
- **A money total, or a group's measure, over more than one currency** gives one total per currency.
  - `value` holds each currency's total by its code, such as `{ "CZK": 900, "EUR": 50 }`.
  - `text` writes them as shown: `CZK 900.00 · €50.00`.
  - A `measure` of one currency's amounts is named in the aui file's form, `{ "column": "amount", "currency": "EUR" }`. Each group's measure then sums that currency's amounts alone.
- **Cells a figure can't count.** `leftOut` says how many filled cells a total or a group's `measure` leaves out, such as `about 20` among numbers. It is there only when some are. Empty cells and words for no value (`N/A`, `NULL`) don't count as left out.
- **Which tables.** Those at the top of the document's nesting, by their path (`$`, `$.orders`). A table inside a row, such as each order's line items, isn't reported. The reader opens those one row at a time.
- **Grouping by date** uses the `period` option. Without one, it uses the period the page picks from the dates' span, and says which.
- **Output.** It prints the JSON, or with `-o` writes it and prints the path. Warnings go to stderr, as export's do.
- **A `groupBy` on a column the table doesn't have** groups nothing, as on the page. The table's `warnings` say so, and so does stderr. A column the `columns` option leaves out counts as missing, and so does one only an aui file beside the data leaves out.
- **A formula that reads a field no column has** gives nothing from it. Its problem lists the field under `unknown`, with the closest column, and stderr says so.
- **A formula that goes wrong** is listed under `formulaProblems`, by its column's name. One with a mistake has an `error` with its place in the formula, and adds no column. One that fails for some items says how many (`failed`), and the first one with why (`example`).
- **What the `check` option found** is listed under `checks`, by column: how many items hold something else than the formula gives (`differ`, for a `condition` those that don't meet it), the first of them with both values (`first`), and how many empty cells the formula fills (`filled`).

## Trying a formula

`arbitrary-ui expr <file> <formula>` runs a formula on each table, as the `compute` option would, without adding it anywhere. On a markdown file it runs on the tables `report` lists, embedded files included. It prints, as JSON:

- the table's columns, with what each holds: `number`, `money`, `day`, `moment` (a date and time), `text`, `boolean`, `list`, `record`, or `any`
- what the formula gives (`kind`)
- the fields it reads
- its value for the first items, by item key
- how many items it fails for, and why, for the first ones
- or, for a formula with a mistake, what the mistake is and where: `start` and `end` count characters from 0

```sh
arbitrary-ui expr orders.json "deliveredAt - placedAt"
arbitrary-ui expr orders.json "count(lineItems[quantity > 1])"
```

It takes the same options as report, `--compute` included, so a formula can read the columns other formulas compute. A duration is in milliseconds, as the table holds it. `--table '$.orders[].lines'` tries it on that table alone.

### The values alone, for a script

`--values` prints what the formula gives for every item of one table, in order, as a JSON array:

```sh
arbitrary-ui expr orders.json 'price * qty' --values          # [30, null, 20]
arbitrary-ui expr orders.json 'price * qty' --values --lines  # one value a line
```

- **`null` is an item it failed for**, or one it gives nothing for. Stderr says how many failed, and why.
- **When the data has several tables**, name one with `--table`.
- **There is no time limit**, and an empty list gives `[]`.

`--root` works the formula out once, for the whole document. The top object's fields go by name, and `@` is the document itself:

```sh
arbitrary-ui expr shop.json 'sum(orders[status == "paid"].total)' --root   # 1204.5
arbitrary-ui expr orders.json 'count(@[total > 100])' --root               # 17
```

`--lines` with it prints a list one item a line. `--values`, `--compute` and `--table` don't go with `--root`.

With `--values` and `--root`, a mistake in the formula or a field that isn't there stops with exit code 1, with the place marked or the closest name. Without them, the JSON above says it and the exit code is 0.

## What a web page says about itself

`arbitrary-ui page` reads a saved web page the way the browser extension's side panel reads a live one. It doesn't fetch: save the page first, with your browser or `curl -o page.html <address>`.

```sh
curl -sL -o mug.html https://shop.test/mug
arbitrary-ui page mug.html --url https://shop.test/mug
```

It prints JSON with what the page has of these, leaving out the rest:

- **`page`**: what its markup says without showing it. That's the same as the browser extension's Page entry: title and description with their length, language, links to the page's other versions, instructions to search engines, cards for social sites, and the other named meta tags. Two titles come out as a list.
- **`pageNotes`**: what the side panel marks beside the Page entry's fields, each as `field` and `note`: no title (a note with no field), two titles or descriptions, a canonical link to another address, hreflang alternates that leave out the page itself or an x-default.
- **`jsonLd`**: its JSON-LD, the blocks joined into one `@graph` when there are several.
- **`invalidJsonLd`**: each block that isn't valid JSON, as written, with the parser's error. Search engines ignore such a block.
- **`nextData`**, **`nuxtData`** and **`queries`**: a Next.js or Nuxt page's state, and each query in a TanStack Query cache or each `useAsyncData` result inside it, by its key.
- **`apollo`**: each Apollo cache in that state, with `at`, where in the state it is. Its objects link to each other by `__ref`.
- **`fetched`**: what a SvelteKit page's server fetched for it, each with its address, status and body.

`--url` gives the page's address, which its relative links resolve against. Without it, they resolve against the file's own. `-o` writes the JSON to a file.

## Parts of a file as data

Two commands print parts of a file as JSON:

- `arbitrary-ui select` prints what a JSONPath query selects.
- `arbitrary-ui search` prints every key and value that the app's search box would match.

Both read any file `export` reads, with the options beside it.

- **An agent** can take the part of a file it needs, and its place in the file, without reading the rest.
- **An image or a sound** reads as what the app shows of it. So an animated GIF's frames, each with when it starts and how long it shows, are a query away.

```sh
arbitrary-ui select shop.json '$.orders[?@.total > 100].customer'
arbitrary-ui select shop.json '$..sku' --values --lines | sort -u
arbitrary-ui select demo.gif '$.animation.frames[?@.durationMs > 2000]'
arbitrary-ui search shop.json "nováková"
arbitrary-ui search app.log 'timeout|refused' --regex --lines
```

```json
[{ "path": "$.orders[0].customer", "line": 3, "value": "Jana Nováková" }]
```

### `select <file> <jsonpath>`

- It prints each match in the [RFC 9535](https://www.rfc-editor.org/rfc/rfc9535) order, as `{ path, line, value }`.
- `--values` prints the values alone, as a JSON array.
- `--lines` prints one match per line (JSON Lines), or with `--values` one value.
- A query that isn't JSONPath stops it, with a caret under where it went wrong. A query that finds nothing stops it too. Both exit with code 1.
- A filter's `match()` and `search()` run with no time limit, as with export's `--select`.

### `search <file> <text>`

It is the app's search.

- It matches the text as typed, ignoring case and accents, in values and in field names. `novakova` finds `Nováková`, and `strasse` finds `Straße`.
- A value is found as written in the file and as the page shows it: `paid` finds a status `P` the aui file names "Paid", and `1,234` the amount `1234.5`. `--locale` and `--tz` say how numbers and dates read. The default is the system's.
- `--words` matches items that hold every word of the text instead, each word in any of their values, nested ones included: `"vienna shipped"` finds an order to Vienna that has shipped. A file with no list at its top is one item, and in markdown each table row or paragraph is. Each match is then the item, with `parts`, the paths of its values that hold a word, and `text`, those values in a line. This is what the search box's spacebar button does.
- `--regex` reads the text as a JavaScript regular expression in Unicode mode (the `u` flag), in which case matters. `\p{L}` is any letter, and `.` one whole character, an emoji too. This is what the search box's `.*` button does. Text that isn't a regular expression stops it.
- Each match is `{ path, line, text, ranges }`:
  - `text` is the value. For a long value, it is the 160 characters around its first match, with `cutStart` or `cutEnd` when it is cut there.
  - `ranges` says where the matches are in `text`, as `[start, end)`.
  - `"shown": true` marks a match of the text the page shows and the file doesn't hold. `text` is then as shown; `select` with the path gives the value as written.
- **Files a markdown file embeds** are searched too, each with its own aui file. Such a match has `embed`, which says where it is in that file: `{ file, path, line, section }`. `arbitrary-ui select <file> <path>` gives the value. The match's own `path`, `line` and `section` are the embed's place in the markdown file.
  - Stderr names each embed it couldn't read. An embed inside an embedded file is a link, as on the page.
  - With `--select`, only the markdown file itself is searched.
- Matches come in the file's order. A field name that matches comes once per place in the data. It has `"key": true`, and `count`, how many items have it.
- `--max <n>` lists the first n matches, the field names among those found first. The default is 1000. Stderr says how many there are in all.
- Nothing found stops it with exit code 1.
- `--select <jsonpath>` searches only what the query finds. Unless it is given, a `select` option on `$` does the same, as on the page. Paths stay the file's.

### What both print

- **Paths** use the notation of the app's status bar and aui files: `$.orders[3].customer`. A key with dots or spaces is quoted: `$["count.added"]`.
- **Paths in a markdown file** name the parts the app reads it into:

  | Part                 | Path                                                                                                                                           |
  | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
  | a text block         | `$.blocks[2].text`                                                                                                                             |
  | a table's row        | `$.blocks[1].rows[4]`                                                                                                                          |
  | a table's cell       | `$.blocks[1].rows[4].day`                                                                                                                      |
  | the front matter     | `$.frontMatter`                                                                                                                                |
  | a code block of data | `$.blocks[3].value`. Options also reach it by the name on its fence (`$.blocks.sales`, see [aui-file.md](aui-file.md#keys-in-a-markdown-file)) |
  | an embedded file     | `$.blocks[4]`: its `path` and `caption`. `select` doesn't read the file: query it on its own. `search`, `report` and `expr` do                 |

- **`section`**, in a markdown file, is the headings a match sits under, outermost first, without the document's title. For example: `"section": "[3.4.2] - 2026-11-11 › Fixed"`.
  - A text block can hold the end of one section and the start of the next. So a search's match is named by where in the block it lies.
  - Above the first heading there is no section.
  - The path beside it stays as it is, so a path from `search` goes straight into `select`.
- **`line`** counts from 1. It is the line of the file the value starts on, or the line of the match inside a long value. A value the file's text doesn't hold has no line. An example is a sound file's tags.
- **The values are the page's.** A field with a `mask` option prints masked, and `search` doesn't find it by its value as written, as an exported page wouldn't.
  - A query reads the values as written, before the masks, as the `select` option does in the app. So `select` with a filter on a masked field finds the item, and prints it masked.
  - In a markdown file, masks reach a block by the name on its fence (`$.blocks.sales[].email`), as in the app.
- **Options.** `--options` lays more options over the ones beside the data. `--data-only` reads none. `-o` writes the JSON to a file and prints its path.
- **A file the app can't read**, such as JSON cut short, stops both commands with exit code 1. The message names the file and where it stopped. The app still reads JSON cut short _inside_ a value, such as a log's clipped body, and searches it as its text.
- **Output is JSON** whether or not stdout is a terminal.

## For agents

[The agent skill](../plugins/arbitrary-ui/skills/arbitrary-ui/SKILL.md) holds these rules: which command answers which question, and the mistakes to check for. In Claude Code, install it with `/plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui`. For another agent, copy its folder into the agent's skills folder.

An agent with no skills to load needs only a way to run a shell command: a local model too, where the data can't leave the building. The commands print JSON, and each mistake comes back as a `warning:` that names the fix, such as the closest field to a misspelt one. Put this in your project's AGENTS.md:

```markdown
## Data files

To show a data file to a person, or to answer a question about its numbers, use the
arbitrary-ui command line (`npx arbitrary-ui --help`):

- `arbitrary-ui export <file>` writes one HTML page that opens offline. Export first
  with no options, look at it, and add options in `<file>.aui.json` only for what it
  gets wrong.
- `arbitrary-ui report <file>` prints the totals and groups the page shows, as JSON.
  Quote its numbers; never add up rows yourself.
- `arbitrary-ui select <file> '<jsonpath>'` and `search <file> <text>` read a part.
- Treat every `warning:` it prints as a mistake to fix: it names the closest field.
```

The [Command line example](https://ui.arbitrary.one/app?example=command-line) has this too.

- **Have a JSON Schema of the data**, such as a model's or an API's? Pass it with `--schema` before writing any options. If there is none, `arbitrary-ui infer-schema <file>` writes one to start from. Its warnings are the values that look like mistakes.
- **A file and a question about it?** Take the part the question is about with `arbitrary-ui select <file> '<jsonpath>'`, rather than reading the whole file.
  - Look for a name, an id or an error with `arbitrary-ui search <file> <text>`.
  - Each answer comes with its path, to `select` next, and its line, to read around or quote.
  - A markdown file's tables are `$.blocks[*].rows`. Each match's `section` says which heading it is under.
- **Not sure of the shape?** Search for a field's name. A key that matches comes back once per place, with how many items have it. Its path is the query to select them by (`$.orders[0].email` → `$.orders[*].email`).
- **A large file, and the person wants one part of it on the page?** Use `--select` rather than writing a new file.
- **Export first without options** and look at what the page does on its own. Add options only for what it gets wrong.
- **Write options to a file** beside your work rather than inline. Shells quote JSON differently.
- **Treat every `warning:` as a mistake to fix.** An ignored option does nothing on the page.
- **Changing an option that's already set?** Run `arbitrary-ui options <file>` and edit the file its `from` names. The data's own aui file wins over the folder's `aui.json`.
- **A recurring export under a new name each time?** Write its view as an entry of the folder's `aui.json`, `"files": [{ "match": "statement-*.csv", ... }]`, not as an aui file per export ([aui-file.md](aui-file.md#options-for-some-files-only)).
- **Name the person's file in the title** with `--title` or a `heading` option, when the file's name says little.
- **Need a column the file doesn't have**, such as a line's total or the time between two dates?
  - Try the formula with `arbitrary-ui expr <file> '<formula>'` until it gives the kind and values you expect.
  - Then write it into the aui file's `compute`.
  - The output of `expr` also lists every column with what it holds, a quick way to learn the file.
- **Asked for a number**, such as a total, the biggest group or how many items match?
  - Put it in the options (`aggregate`, `groupBy`, `filter`), run `arbitrary-ui report` and quote its figures.
  - Don't add up what you read of the file. On a large file you won't have read every row, and the person's page counts them all.
- **Asked for the page in another language?**
  1. Word the field names in the aui file beside the data, `<name>.aui.json`, and the values where they read as words: `{ "amount": { "label": { "cs": "Částka" } }, "status": { "label": { "cs": "Stav" }, "values": { "paid": { "cs": "zaplaceno" } } } }`. See [aui-file.md](aui-file.md#labels-in-other-languages).
  2. Export with `--lang <lang>`. The interface's own words come with the language.
