# Arbitrary UI

Open a data file and read it as a page. You get tables you can sort, filter and group, values formatted as what they are, charts, and comparisons between files.

It runs on your machine. Nothing you open is uploaded, and external links in the data load only when you ask. [docs/security.md](docs/security.md) says what each part reads and what leaves your machine.

## The parts

Every part shows the data the same way ([the viewer](docs/viewer.md)). Each one adds what only it can do.

| Part                     | What it is for                                                | Its doc                                                |
| ------------------------ | ------------------------------------------------------------- | ------------------------------------------------------ |
| **Web app**              | Open files and folders, export a page to send. Works offline. | [docs/web-app.md](docs/web-app.md)                     |
| **VS Code extension**    | A preview beside the editor.                                  | [apps/vscode/README.md](apps/vscode/README.md)         |
| **Orca plugin**          | A data file in an Orca editor tab.                            | [docs/orca.md](docs/orca.md)                           |
| **Browser extension**    | The data a website loads, shown as the app shows a file.      | [docs/browser-extension.md](docs/browser-extension.md) |
| **Command line**         | The same, for scripts and agents.                             | [docs/cli.md](docs/cli.md)                             |
| **`<arbitrary-ui>` tag** | The view in your own web page.                                | [docs/embedding.md](docs/embedding.md)                 |

## What it does

- **Reads** JSON, YAML, TOML, XML, CSV, Excel workbooks, Parquet, logs and markdown, including files other tools break on.
- **Formats values** as what they are, such as money, dates, sizes, durations, statuses and encoded data.
- **Shows lists as tables** you can sort, filter, search, group, total and chart.
- **Compares files.** Configs and translations show side by side, two exports item by item.
- **Exports** what you see as one offline page, a PDF, or the data with its settings.

[docs/viewer.md](docs/viewer.md) has the details.

## Making it yours

You decide how a file shows with files you keep beside it, such as an aui file of options (how each field shows, its labels in other languages, sort and charts), CSS or a JSON Schema. They travel with the data. See [docs/customizing.md](docs/customizing.md).

## Media, formulas and diagrams

Images, sound files and video open with what their files say about them, the sound and video in a player. Excel workbooks open as a table per sheet, Parquet files as their table. Formulas and diagrams in markdown are drawn. Details: [sound and music](packages/music/README.md), [images](packages/images/README.md), [video](packages/video/README.md), [spreadsheets](packages/spreadsheets/README.md), [Parquet](packages/parquet/README.md), [formulas](packages/math/README.md), [diagrams](packages/diagrams/README.md).

## Problems and ideas

Open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) says what helps, and [SECURITY.md](SECURITY.md) where a vulnerability goes instead.

## Running it yourself

[docs/development.md](docs/development.md) explains how to run, build and release it.

## License

Using it is free for everyone, companies included: the web app at its site, the extensions, the Orca plugin, the command line tool and the pages they export.

The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). A company that builds on it, hosting its own copy or putting the viewer into its own tools, needs a license: see [the licensing page](https://ui.arbitrary.one/business#licensing).
