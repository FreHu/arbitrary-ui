# Arbitrary UI

Arbitrary UI shows a readable page beside the text of a data file. You get tables you can sort, filter and group, formatted values, charts and comparisons. It reads JSON, YAML, XML, CSV, Excel workbooks, logs and markdown.

Nothing you open leaves your machine. External links in the data load only when you agree, or when you turn on `arbitraryUi.loadWebMedia`.

## Use

- **Open Arbitrary UI Preview to the Side** opens one preview that follows the active file, like VS Code's Markdown preview. You find it as a button in a data file's editor title, or in the file's context menu in the Explorer.
- The preview updates when you save. Changes you haven't saved yet don't show.
- The value under the cursor scrolls into view in the preview. **Alt+click** a value in the preview to select it in the editor.
- **The preview's top line** holds the document's search (also Ctrl+F), **Show as** and the display settings.
- **Show as** shows the document in one of three ways. The next preview opens the way you last picked.
  - as the preview
  - as an outline of its keys and values, which also follows the cursor and takes Alt+click
  - as a diagram of its structure or its objects, which reads the first 5,000 items of each list
- **Compare in Arbitrary UI** combines several files into one document. Select the files in the Explorer first. On a folder, use **Compare Folder in Arbitrary UI**. A `.hints.json` among the files says how they compare, for example which fields to leave out, lists in any order, or a tolerance for numbers.
- **Save to hints** writes what you set in the preview's tables into the file's `.hints.json`. That covers sort, filters, totals and hidden columns. The file is created if there is none, and Undo takes the edit back.
- **Open With… → Arbitrary UI** opens a file in a tab of its own:
  - A markdown file opens as its page, listed beside VS Code's Markdown Preview.
  - A sound file opens as a player with its waveform, spectrogram, tags, and the lyrics of the `.lrc` file beside it.

  VS Code keeps its own editor as the default. The first time, it asks whether to open every file of that kind this way.

- Sounds and images that the data names in its workspace folder play and show in the preview, for example `clips/intro.mp3` or `../assets/logo.png`.

## Files beside the data

For `orders.json`, the preview also reads these files:

- `orders.hints.json` says how to show each field: columns, formats, labels, chips and charts. VS Code completes and checks these files.
- `orders.schema.json` is a JSON Schema, read as hints. Titles name fields and descriptions explain them.
  - **Make JSON Schema from the Data with Arbitrary UI** writes one from the data and opens it, as `arbitrary-ui infer-schema` does. Find it in the Command Palette or the preview's **…** menu.
  - It asks before replacing an existing schema.
  - It names the values it left out as likely mistakes, and the preview flags them.
- `orders.cs.labels.json` words the data in one language. It is used when VS Code is in that language. `orders.labels.json` words it in every language at once.
- `labels.json` words every data file in its folder, by field name, in every language. It can sit in the data's folder or in any folder above it, up to the workspace folder. The nearest one wins. A comparison uses the one in the folder that holds all its files.
- `orders.css` adds your own styles on top of the theme.

## Settings

- `arbitraryUi.theme`: a built-in look (Colour-blind safe, Paper, Nord, Raw, Terminal), or the default.
- `arbitraryUi.followCursor`: bring the value under the cursor into view (on by default).
- `arbitraryUi.saveViewAutomatically`: write every change to a table's view into its hints at once. The preview's **Always save** turns it on.
- `arbitraryUi.loadWebMedia`: load images and sounds from the web without asking. **Always load from the web** turns it on.

The **display settings** button on the preview's top line sets the rest, as in the web app:

- rows per page, and where the page buttons go
- how numbers and dates are written
- the time zone and relative dates
- headings as written in the data
- the words that mean no value in a table, such as `NULL` and `NA`

Every preview uses these settings. They stay after VS Code restarts, and Settings Sync carries them along.

The preview uses VS Code's own font, your editor's font for code, and your editor's font size. Light or dark follows VS Code's colour theme, and the language follows its display language. That is why the menu doesn't offer them.

The extension speaks VS Code's display language where it has a translation: English, Czech, Slovak and Ukrainian. That covers its commands, settings, messages and the preview.

## License

It is free for noncommercial use and for small businesses. The license is in the extension's files (`build/LICENSE.md`). The open-source components it ships, and their licenses, are listed in two files:

- `build/THIRD-PARTY-NOTICES.txt` for the extension
- `build/webview/THIRD-PARTY-NOTICES.txt` for the preview
