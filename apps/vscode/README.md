# Arbitrary UI

A readable page beside the text of a data file: tables you can sort, filter and group, formatted values, charts, graphs and comparisons. It reads JSON (comments and trailing commas too), YAML, CSV and TSV, logs (JSON lines, logfmt, access logs, syslog) and markdown.

Nothing you open leaves your machine: opening a file fetches nothing from the internet, and images and sounds on the web load only when you agree (or turn on `arbitraryUi.loadWebMedia`).

## Use

- **Open Arbitrary UI Preview to the Side** (the button in a data file's editor title, or the file's context menu in the Explorer) opens one preview that follows the active file, like VS Code's Markdown preview.
- The preview updates on save. Changes you haven't saved yet don't show.
- The value under the cursor comes into view in the preview. **Alt+click** a value in the preview to select it in the editor.
- **The preview's top line** holds the document's search (Ctrl+F too), **Show as** and the display settings. **Show as** shows the document as the preview, as an outline of its keys and values (it follows the cursor and takes Alt+click too), or as its structure. The next preview opens the way you last picked.
- **Compare in Arbitrary UI** on several files selected in the Explorer, or **Compare Folder in Arbitrary UI** on a folder, combines them into one document. A `.hints.json` among them says how they compare (fields left out, lists in any order, a tolerance for numbers).
- **Open With… → Arbitrary UI** on a markdown file opens it as its page in a tab of its own, listed beside VS Code's Markdown Preview. VS Code keeps its own editor as the default; the first time, it asks whether to open every markdown file this way.

## Files beside the data

For `orders.json`, the preview also reads:

- `orders.hints.json`: how to show each field (columns, formats, labels, chips, charts). VS Code completes and checks these files.
- `orders.schema.json`: a JSON Schema, read as hints: titles name fields, descriptions explain them. **Make JSON Schema from the Data with Arbitrary UI** (Command Palette, or the preview's **…** menu) writes one from the data, as `arbitrary-ui infer-schema` does, and opens it; it asks before replacing one, and names the values it left out as likely mistakes, which the preview flags.
- `orders.cs.labels.json`: the data worded in one language, used when VS Code is in that language; `orders.labels.json` words it in every language at once.
- `labels.json` in its folder, or in any folder above it up to the workspace folder (the nearest wins): the wording of every data file there, by field name, in every language. A comparison takes the one of the folder holding all its files.
- `orders.css`: your own styles on top of the theme.

## Settings

- `arbitraryUi.theme`: a built-in look (Plain, Paper, Nord, Outline, Terminal).
- `arbitraryUi.followCursor`: bring the value under the cursor into view (on by default).

The **display settings** button on the preview's top line sets the rest, as the web app does: rows per page, where the page buttons go, how numbers and dates are written, the time zone, relative dates, and headings as written in the data. Every preview uses them, they stay after VS Code restarts, and Settings Sync carries them along. The preview reads in VS Code's own font, your editor's font for code, at your editor's font size. Light or dark follows VS Code's colour theme, the fonts its fonts and the language its display language, so the menu doesn't offer them.

The extension speaks VS Code's display language where it has a translation (English, Czech, Slovak and Ukrainian): its commands, settings and messages, and the preview.

## License

Free for noncommercial use and for small businesses; see the license in the extension's files (`build/LICENSE.md`). The open-source components it ships and their licenses are listed in `build/THIRD-PARTY-NOTICES.txt` (the extension) and `build/webview/THIRD-PARTY-NOTICES.txt` (the preview).
