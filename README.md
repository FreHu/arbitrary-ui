# Arbitrary UI

Turn data files and Markdown into interactive documents without writing code or uploading files.

Open JSON, YAML, TOML, XML, CSV, Parquet, logs, markdown or an Excel workbook in your browser, editor or terminal. Export one offline page where readers sort, filter, group and chart without asking you.

- **Any shape, as it is:** flat tables, nested API responses, logs and workbooks open directly. There is nothing to convert or import.
- **Shows what's written, flags what's off:** leading zeros, 19-digit IDs and date-like codes stay as written. Mixed currencies, guessed encodings and broken lines are flagged.
- **Nothing leaves your machine:** no server and no account, and the web app's Content Security Policy blocks it from posting your data to any other site.

[Open it in your browser](https://ui.arbitrary.one/app) · [Browse the examples](https://ui.arbitrary.one/app?examples) · [VS Code](https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui) · [Open VSX](https://open-vsx.org/extension/frehu/arbitrary-ui) · [Chrome](https://chromewebstore.google.com/detail/kdodmbhblhhlmfemnnealelcagfpmlal) · [`npx arbitrary-ui`](https://www.npmjs.com/package/arbitrary-ui)

The images below are screenshots of plain data files and straight Markdown opened in Arbitrary UI (on GitHub, the same files show as raw text, plain links, or basic tables, aside from Mermaid and math). Most come from [the examples on the site](https://ui.arbitrary.one/app?examples), where you can open and try them interactively.

## An API response too big to read

Orders nested three levels deep become one table you can sort, filter, group and total. Each order's nested parts open in place. Source: [plain nested JSON](packages/examples/src/tables/orders-with-nested-objects.json).

![Orders as a table: order number, date, a colored status, the customer, line items, payment and history. One order's three line items are open under it as a small table of SKU, name, quantity, unit price and total](docs/media/api-response.png)

## Markdown with data in it

A block of CSV, JSON or YAML in a Markdown file shows as a table you can sort, filter and chart. A link titled `embed` shows the data file it points at. Formulas and diagrams are drawn. On GitHub, Mermaid diagrams and LaTeX math render natively too, while `embed` links stay plain links and Markdown tables stay static.

A plain Markdown report embedding a CSV file beside it (with column labels and status colors from its options file). Source: [Markdown report](packages/examples/src/markdown/a-report-made-of-embedded-files.md) · [embedded CSV](packages/examples/src/markdown/a-report-made-of-embedded-files/build-steps.csv) · [options file](packages/examples/src/markdown/a-report-made-of-embedded-files/build-steps.aui.json).

![A release check report: headings, prose, and a Build steps table with times, a cached column of ticks and crosses, and ok and warning chips, with the report's contents in the margin](docs/media/markdown-report.png)

A Mermaid flowchart and sequence diagram from plain Markdown. Source: [Mermaid Markdown source](packages/examples/src/markdown/mermaid.md).

![The Mermaid example: a flowchart of an order being placed, paid, picked and shipped, then a sequence diagram of customer, shop and payments](docs/media/markdown-diagrams.png)

## Two versions of the same thing

Configs per environment, translations per language, yesterday's export against today's: one table, with the differences and the missing keys marked. Source: three plain JSON config files — [base](packages/examples/src/comparisons/config-per-environment/appsettings.json), [Development](packages/examples/src/comparisons/config-per-environment/appsettings.Development.json) and [Production](packages/examples/src/comparisons/config-per-environment/appsettings.Production.json).

![Three appsettings files side by side, grouped by section. Each section says how many keys differ, and a dashed circle marks a key a file doesn't set](docs/media/compare-environments.png)

## A token that works and one that doesn't

Why does this token work and this one not? Paste one access token (JWT), then the other, and select **Compare**: the claims that differ are marked. Their signatures aren't checked.

<img src="docs/media/phone-compare.webp" width="360" alt="Two access tokens compared on a phone. The marked differences are the key ID, the audience, the scopes, the roles, and the dates of issue and expiry">

## An export that other tools mangle

Codes with leading zeros, long IDs and dates in another style stay as written. Source: a plain CSV block inside [Markdown source](packages/examples/src/messy-data/csv-values-spreadsheets-damage.md) (also standalone as a [plain CSV](packages/examples/src/blocks/csv-values-spreadsheets-damage/identifiers-that-look-like-numbers.csv)).

![CSV values that spreadsheets damage: ZIP codes with leading zeros, nineteen-digit order ids, card and phone numbers, each shown exactly as written](docs/media/messy-csv.png)

## Charts from a table

Group a table by a column, pick what to add up, and pick how to draw it. The chart and the table stay in step. Source: JSON blocks inside [Markdown source](packages/examples/src/charts-and-graphs/chart-types.md) (the chart data standalone as [plain JSON](packages/examples/src/blocks/chart-types/stacked.json), with grouping and currency in its [options file](packages/examples/src/charts-and-graphs/chart-types.aui.json)).

![Revenue by product as stacked bars split by sales channel, over the grouped table with sums of units and revenue](docs/media/charts.png)

## Logs

A plain log file becomes a table of events you can sort and filter by time, status, path and text. Source: [plain access log](packages/examples/src/logs-and-formats/access-log.log).

![A web server's access log as a table: time, client, method, path, protocol, status as a chip, size in KB, user agent and referrer](docs/media/access-log.png)

## Where it runs

Every part shows the data the same way: the [Viewer guide](docs/viewer.md) says what you see and can do. Each part adds what only it can do.

| Part                        | What it is for                                                                      | Guide                                                |
| --------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Web app**                 | Open files and folders, export a page to send. Works offline after the first visit. | [Web app guide](docs/web-app.md)                     |
| **VS Code extension**       | A preview beside the editor, and comparisons of versions.                           | [VS Code extension README](apps/vscode/README.md)    |
| **Browser extension**       | The data a website loads, shown as the app shows a file.                            | [Browser extension guide](docs/browser-extension.md) |
| **Command line**            | A file as one offline page, for scripts and agents.                                 | [CLI guide](docs/cli.md)                             |
| **Agent's chat**            | A data file in the conversation, where you can change it.                           | [Chat guide](docs/chat.md)                           |
| **Orca plugin**             | A data file in an Orca editor tab.                                                  | [Orca plugin guide](docs/orca.md)                    |
| **DeepSeek Harness plugin** | A data file in a DeepSeek Harness document tab.                                     | [DeepSeek Harness guide](docs/dsh.md)                |
| **`<arbitrary-ui>` tag**    | The view in your own web page.                                                      | [Embedding guide](docs/embedding.md)                 |

In VS Code, a CSV export as a table beside its text, and its changes since the last commit compared below:

![orders.csv as a table top left and as text top right; below, the changed orders as one table, old values struck through. A total edited in the text shows up in the table and as changed in the comparison at once](apps/vscode/media/edit-beside-diff.gif)

## With an agent

In Claude Code, install the plugin. It needs Node 24 or later:

```sh
claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui
```

- **Files open in the conversation**, where you can change them: in the Code tab of Claude Desktop, and in a Claude chat in Orca. Ask for one in a new chat: "Show me orders.csv".
- **Claude makes pages and compares files** with the command line, anywhere it runs.

![A chat with an agent: asked to show the orders example, it answers with the file as a table of customers, cities, colored statuses and amounts, with buttons to edit, search and save it](docs/media/agent-chat.webp)

The Chat tab of Claude Desktop, other chat apps, and what to do if nothing shows: [Chat guide](docs/chat.md). Other agents: [CLI guide](docs/cli.md#for-agents).

## Your data stays yours

Nothing you open is uploaded, and there's no account. External links in the data load only when you ask. The [Security guide](docs/security.md) says what each part reads and what leaves your machine.

## Making it yours

Files you keep beside the data decide how it shows: labels, formats, sort and charts in an aui file, your own CSS, a JSON Schema. They travel with the data. See the [Customization guide](docs/customizing.md).

Some formats have their own page: [audio and music](packages/music/README.md), [images](packages/images/README.md), [video](packages/video/README.md), [PDF](packages/pdf/README.md), [spreadsheets](packages/spreadsheets/README.md), [Parquet](packages/parquet/README.md), [formulas](packages/math/README.md), [diagrams](packages/diagrams/README.md).

## Problems and ideas

Open an issue. The [Contributing guide](CONTRIBUTING.md) says what helps, and the [Security policy](SECURITY.md) says where a vulnerability goes instead.

The [Development guide](docs/development.md) explains how to run and build it yourself.

## License

Using it is free for everyone, companies included: the web app at its site, the extensions, the Orca and DeepSeek Harness plugins, the command line tool and the pages they export.

The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). A company that builds on it, hosting its own copy or putting the viewer into its own tools, needs a license: see [the licensing page](https://ui.arbitrary.one/business#licensing).
