# Orca plugin

Shows a data file in an Orca editor tab, as the app shows it: tables, charts, formatted values, and markdown with its data blocks drawn.

## Opening a file with it

The plugin is offered for JSON, YAML, TOML, CSV, XML, logs and markdown files, among other data formats. It is never the default: Orca's own editor stays it, and you pick **Arbitrary UI** when you open a file.

The toolbar picks the view and the display settings, as in VS Code. The plugin keeps them for the next file.

After the plugin updates, the first file you open with it shows what changed since it last showed, once, over the file. A fresh install shows nothing. **What's new** under **Updates** in the display settings picks after which updates it shows: a major version, new features (the default), every update, or never.

Edit on the toolbar changes values in place, as in VS Code: a table's cells, and markdown's text and blocks. A change goes into the tab's text, and the tab saves as with Orca's own editor. Orca keeps no undo history for a plugin's editor, so Ctrl+Z undoes only inside a markdown field still open.

A web or mail link in the data opens in your browser. Orca asks first for a site you haven't allowed for the plugin.

## What it can't show

Orca gives a plugin's editor the file's text and nothing else: not its name, not its path, not the folder it is in. So:

- **No files beside it.** Its aui file, its CSS, its schema and the folder's `aui.json` don't apply.
- **No embeds.** A link to a data file in markdown (`[Timings](timings.csv "embed")`) stays a link.
- **No links to other files.** A click on one says the file wasn't opened from a folder.
- **Text files only.** Images, sounds, workbooks and Parquet files don't open: Orca's editors for files read as bytes don't show.

A file's own options still apply, such as a markdown file's front matter and its data blocks.

## Installing it

Install **Arbitrary UI** (`frehu.arbitrary-ui`) from Orca's plugin catalog, or add `https://raw.githubusercontent.com/FreHu/arbitrary-ui/main/orca-catalog.json` as a catalog source. To build and load it from source instead, see [development.md](development.md#orca-plugin). [The Orca example](https://ui.arbitrary.one/app?example=orca) shows what it adds on data to try.
