# Arbitrary UI for Orca

Opens a data file in an Orca editor tab as a page: tables you can sort and filter, values formatted as what they are, charts, and markdown whose data blocks show as tables and whose diagrams and formulas are drawn.

It reads JSON, YAML, TOML, CSV, XML, logs and markdown, among other text formats. Orca's own editor stays the default: pick **Arbitrary UI** when you open a file.

Nothing you open leaves your machine. The plugin runs in a sandboxed frame that Orca isolates, and it keeps only its toolbar's choices in its own storage.

## What it can't show

Orca gives a plugin's editor the file's text and nothing else, not its name or its folder. So the files beside it don't apply (its aui file, CSS and schema), a markdown embed stays a link, and only text files open.

## More

- The same viewer runs in the browser, in VS Code and from the command line: [ui.arbitrary.one](https://ui.arbitrary.one/).
- Source, issues and how it's built: [github.com/FreHu/arbitrary-ui](https://github.com/FreHu/arbitrary-ui).
- Free to use for everyone, companies included: [the license](https://github.com/FreHu/arbitrary-ui/blob/main/LICENSE.md).
