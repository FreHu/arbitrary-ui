# Arbitrary UI

Share interactive data reports without writing code or uploading files.

Open JSON, YAML, TOML, XML, CSV, Parquet, logs, markdown, or an Excel workbook in your browser, editor, or terminal. Export one offline page where readers sort, filter, group, and chart without asking you.

- **Zero-prep, any shape:** Flat tables, nested API responses, logs, and workbooks open directly—no conversion, no import wizard, no code, and no waiting for Excel to open a table export.
- **Shows what's written, flags what's off:** Leading zeros, 19-digit IDs, and date-like codes stay as written; mixed currencies, guessed encodings, and broken lines are flagged.
- **Nothing leaves your machine:** No server, no account, and a Content Security Policy that forbids uploads.

[Open it in your browser](https://ui.arbitrary.one/app) · [Browse the examples](https://ui.arbitrary.one/app?examples) · [VS Code](https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui) · [Open VSX](https://open-vsx.org/extension/frehu/arbitrary-ui) · [Chrome](https://chromewebstore.google.com/detail/kdodmbhblhhlmfemnnealelcagfpmlal) · [`npx arbitrary-ui`](https://www.npmjs.com/package/arbitrary-ui)

It also opens images, sound, video and PDFs with what their files say about them. Each picture below is one of [the examples on the site](https://ui.arbitrary.one/app?examples): open it there and try it.

## An API response too big to read

Hundreds of orders nested three levels deep become one table you can sort, filter, group and total. Each order's nested parts open in place.

![Orders as a table: order number, date, a colored status, the customer, line items, payment and history. One order's three line items are open under it as a small table of SKU, name, quantity, unit price and total](docs/media/api-response.png)

## Markdown with data in it

A markdown file reads as a page with its contents beside it. A fenced data block in it (` ```csv `, ` ```json `, ` ```yaml `) shows as that data: a table you can sort, filter and chart, not code. A link titled `embed` shows the file it points at in its place, so a report can be made of the data files themselves. Formulas and diagrams render. On GitHub the same file still reads as plain markdown.

A report whose build steps come from a CSV file beside it:

![A release check report: headings, prose, and a Build steps table with times, a cached column of ticks and crosses, and ok and warning chips, with the report's contents in the margin](docs/media/markdown-report.png)

A Mermaid flowchart and sequence diagram, drawn:

![The Mermaid example: a flowchart of an order being placed, paid, picked and shipped, then a sequence diagram of customer, shop and payments](docs/media/markdown-diagrams.png)

## Two versions of the same thing

Configs per environment, translations per language, yesterday's export against today's: one table, with the differences and the missing keys marked.

![Three appsettings files side by side, grouped by section. Each section says how many keys differ, and a dashed circle marks a key a file doesn't set](docs/media/compare-environments.png)

## An export that other tools mangle

Codes with leading zeros, long ids and dates in another style stay as written. A file too broken to parse still opens, with what's wrong marked.

![CSV values that spreadsheets damage: ZIP codes with leading zeros, nineteen-digit order ids, card and phone numbers, each shown exactly as written](docs/media/messy-csv.png)

## Charts from a table

Group a table by a column, pick what to add up, and pick how to draw it. The chart and the table stay in step.

![Revenue by product as stacked bars split by sales channel, over the grouped table with sums of units and revenue](docs/media/charts.png)

## Logs

A log becomes a table of events you can sort and filter by time, status, path and text.

![A web server's access log as a table: time, client, method, path, protocol, status as a chip, size in KB, user agent and referrer](docs/media/access-log.png)

[docs/viewer.md](docs/viewer.md) has the details of everything it shows.

## Where it runs

Every part shows the data the same way ([the viewer](docs/viewer.md)). Each one adds what only it can do.

| Part                     | What it is for                                                | Its doc                                                |
| ------------------------ | ------------------------------------------------------------- | ------------------------------------------------------ |
| **Web app**              | Open files and folders, export a page to send. Works offline. | [docs/web-app.md](docs/web-app.md)                     |
| **VS Code extension**    | A preview beside the editor, and comparisons of versions.     | [apps/vscode/README.md](apps/vscode/README.md)         |
| **Browser extension**    | The data a website loads, shown as the app shows a file.      | [docs/browser-extension.md](docs/browser-extension.md) |
| **Command line**         | A file as one offline page, for scripts and agents.           | [docs/cli.md](docs/cli.md)                             |
| **Orca plugin**          | A data file in an Orca editor tab.                            | [docs/orca.md](docs/orca.md)                           |
| **`<arbitrary-ui>` tag** | The view in your own web page.                                | [docs/embedding.md](docs/embedding.md)                 |

Each part has a page among the examples, **Where it runs**, on what it adds and how to get it: [ui.arbitrary.one/app?examples](https://ui.arbitrary.one/app?examples).

In VS Code, a CSV export as a table beside its text, and its changes since the last commit compared below:

![orders.csv as a table top left and as text top right; below, the changed orders as one table, old values struck through. A total edited in the text shows up in the table and as changed in the comparison at once](apps/vscode/media/edit-beside-diff.gif)

## Your data stays yours

Nothing you open is uploaded, and there's no account. External links in the data load only when you ask. [docs/security.md](docs/security.md) says what each part reads and what leaves your machine.

## Making it yours

You decide how a file shows with files you keep beside it: an aui file of options (how each field shows, its labels in other languages, sort and charts), CSS or a JSON Schema. They travel with the data. See [docs/customizing.md](docs/customizing.md).

The formats beyond text have their own pages: [sound and music](packages/music/README.md), [images](packages/images/README.md), [video](packages/video/README.md), [PDF](packages/pdf/README.md), [spreadsheets](packages/spreadsheets/README.md), [Parquet](packages/parquet/README.md), [formulas](packages/math/README.md), [diagrams](packages/diagrams/README.md).

## Problems and ideas

Open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) says what helps, and [SECURITY.md](SECURITY.md) where a vulnerability goes instead.

## Running it yourself

[docs/development.md](docs/development.md) explains how to run, build and release it.

## License

Using it is free for everyone, companies included: the web app at its site, the extensions, the Orca plugin, the command line tool and the pages they export.

The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). A company that builds on it, hosting its own copy or putting the viewer into its own tools, needs a license: see [the licensing page](https://ui.arbitrary.one/business#licensing).
