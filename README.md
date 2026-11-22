# Arbitrary UI

Open a data file and read it as a page: tables you can sort, filter and group, values formatted as what they are, charts, and comparisons between files.

It runs on your machine. Nothing you open is uploaded, and external links in the data load only when you ask. [docs/security.md](docs/security.md) says what each part reads, for a company's security review.

## The parts

Each part shows the data the same way ([the viewer](docs/viewer.md)) and adds what only it can do.

| Part                     | What it is for                                                | Its doc                                                |
| ------------------------ | ------------------------------------------------------------- | ------------------------------------------------------ |
| **Web app**              | Open files and folders, export a page to send. Works offline. | [docs/web-app.md](docs/web-app.md)                     |
| **VS Code extension**    | A preview beside the editor.                                  | [apps/vscode/README.md](apps/vscode/README.md)         |
| **Browser extension**    | The data a website loads, as tables.                          | [docs/browser-extension.md](docs/browser-extension.md) |
| **Command line**         | The same, for scripts and agents.                             | [docs/cli.md](docs/cli.md)                             |
| **`<arbitrary-ui>` tag** | The view in your own web page.                                | [docs/embedding.md](docs/embedding.md)                 |

## What it does

- **Reads** JSON, YAML, XML, CSV, logs and markdown, including files other tools break on.
- **Formats values** as what they are: money, dates, sizes, durations, statuses, encoded data.
- **Shows lists as tables** to sort, filter, search, group, total and chart.
- **Compares files**: configs and translations side by side, two exports row by row.
- **Exports** what you see as one offline page, a PDF, or the data with its settings.

[docs/viewer.md](docs/viewer.md) has the details.

## Making it yours

Files beside the data say how it shows and travel with it: hints, CSS, a JSON Schema, labels in other languages. See [docs/customizing.md](docs/customizing.md).

## Built-in plugins

Features built as plugins ([what that means](docs/plugins.md)), each with its own README: [Music](packages/music/README.md), [Pictures](packages/pictures/README.md), [Video](packages/video/README.md), [Math](packages/math/README.md) and [Diagrams](packages/diagrams/README.md).

## Running it yourself

[docs/development.md](docs/development.md): running, building, releasing.

## License

Free for personal use, noncommercial organizations, and companies with fewer than 100 people and under $1 million in revenue: the [PolyForm Noncommercial or PolyForm Small Business License 1.0.0](LICENSE.md), whichever fits. Bigger companies buy one license that covers every part: see [LICENSING.md](LICENSING.md).
