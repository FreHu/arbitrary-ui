# Orca plugin

The plugin shows a data file in an Orca editor tab, as the app shows it ([viewer.md](viewer.md)).

## Installing it

Install **Arbitrary UI** (`frehu.arbitrary-ui`) from Orca's plugin catalog. If the catalog doesn't list it, add `https://raw.githubusercontent.com/FreHu/arbitrary-ui/main/orca-catalog.json` as a catalog source.

## Opening a file with it

- **Text files**, such as JSON, YAML, TOML, CSV, TSV, XML, logs and markdown, open in Orca's own editor. Pick **Arbitrary UI** when you open one. GIF images work the same way.
- **Parquet files, Excel workbooks and audio files** open in Arbitrary UI. You can't change their values.

A web or mail link in the data opens in your browser. Orca asks first for a site you haven't allowed.

## Changing values

Turn on **Edit** on the toolbar and click a value ([viewer.md](viewer.md#changing-values)). The change goes into the tab's text, and you save the tab as with Orca's own editor.

## What it can't show

Orca gives the plugin the file's content, but not its name or its folder. So:

- **The files beside it don't apply**: its aui file, its CSS, its schema and the folder's `aui.json`. When the data names a schema, a note says that it isn't checked. **Save view** isn't there either.
- **A markdown embed stays a link**, and a link to another file doesn't open.
- **Images from the web don't load.** Click one's link to open it in your browser.
- **The plugin isn't offered** for images other than GIF, PDFs and videos.

Front matter and data blocks inside a markdown file work.
