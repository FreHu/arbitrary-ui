# Arbitrary UI for Orca

Open JSON, YAML, TOML, CSV, XML, logs and markdown as interactive tables and charts inside an Orca tab. Sort, filter, group and chart the file directly. Leading zeros and long IDs stay as written.

- **Text files** open in Orca's own editor: pick **Arbitrary UI** when you open one. GIF images work the same way.
- **Parquet files, Excel workbooks and audio files** open in Arbitrary UI.
- **Turn on Edit and click a value** to change it. The tab saves as with Orca's own editor.

Nothing you open leaves your machine. The plugin runs in a frame that Orca isolates. It stores only your settings.

## What it can't show

Orca gives the plugin the file's content, not its name or its folder. So the files beside it don't apply (its aui file, CSS and schema), a markdown embed stays a link, and images from the web don't load.

## More

- [The full guide](https://github.com/FreHu/arbitrary-ui/blob/main/docs/orca.md), and [the Orca example](https://ui.arbitrary.one/app?example=orca).
- The same viewer runs in the browser, in VS Code and from the command line: [ui.arbitrary.one](https://ui.arbitrary.one/).
- Source and issues: [github.com/FreHu/arbitrary-ui](https://github.com/FreHu/arbitrary-ui).
- Free to use for everyone, companies included: [the license](https://github.com/FreHu/arbitrary-ui/blob/main/LICENSE.md).
