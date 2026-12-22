# Arbitrary UI

Read, query, and diff any data file beside your editor—without leaving VS Code or uploading a byte.

Open a live preview beside JSON, YAML, TOML, XML, CSV, Parquet, logs, markdown (and the data blocks inside it), or an Excel workbook without having to open Excel. Sort, filter, group, chart, edit cells in place, and compare versions in Source Control—while keeping leading zeros, 19-digit IDs, and date-like codes intact. Save your layout to `.aui.json` beside the file so the view travels with the data.

External links in the data load only when you agree, from a site you allowed (`arbitraryUi.webMediaSites`), or when you turn on `arbitraryUi.loadWebMedia`.

A CSV export open as a table beside its text, with its changes since the last commit compared below:

![orders.csv as a table top left and as text top right; below, Source Control's diff as one table of the changed orders, old values struck through. A total edited and saved in the text shows up in the table and as changed in the comparison at once](media/edit-beside-diff.gif)

[What it adds](https://ui.arbitrary.one/app?example=vscode) · [See a file as a page](#see-a-file-as-a-page) · [Text and page in step](#the-text-and-the-page-follow-each-other) · [Compare versions and files](#compare-versions-and-files) · [Edit values](#edit-values-in-place) · [Keep the view](#keep-the-view-you-made) · [Files beside the data](#files-beside-the-data) · [Settings](#settings) · [License](#license)

## See a file as a page

**Open Arbitrary UI to the Side** opens one preview that follows the active file, like VS Code's Markdown preview.

- Find it as a button in a data file's editor title, or in the file's context menu in the Explorer.
- From the keyboard: **Ctrl+K A** in the file's editor (**⌘K A** on a Mac). Focus stays in the editor; **Ctrl+K Ctrl+→** goes into the preview, and back to where you were in it.
- **The preview follows what you type** in the file's editor, saved or not.
- Rename the file, or a folder holding it, in VS Code and the preview follows it.
- **?** in the preview lists its keys: tables, charts and menus.
- **Browse the Arbitrary UI Examples** in the Command Palette opens the examples on the site, among them a page on what the extension adds.

A JSON file opened beside its text:

![The editor title's button opens a preview that shows the orders as a table](media/open-preview.gif)

**Open With… → Arbitrary UI** opens a file in a tab of its own:

- A CSV or TSV file opens as its table, where **Edit values** changes its cells in place. The tab holds the file's text as a text editor does: a change leaves it unsaved, and Ctrl+S saves it.
- A markdown file opens as its page, listed beside VS Code's Markdown Preview.
- A sound file opens as a player with its waveform, spectrogram, tags, and the lyrics of the `.lrc` file beside it.
- A CSV, TSV or markdown file over 50 MB opens with **Arbitrary UI (large files, saves each change at once)**. VS Code gives no extension the text of a file that large, so the tab doesn't hold it: each change is written into the file at once.

VS Code keeps its own editor as the default. The first time, Arbitrary UI asks whether to open every file of that kind this way.

**A new file you haven't saved** (Ctrl+N) shows as you type.

- Its language mode says how it reads. Pick YAML or Markdown with **Change Language Mode**.
- As plain text, it shows as data only when it plainly is, such as JSON, CSV or a log.

Sounds and images that the data names in its workspace folder play and show in the preview, for example `clips/intro.mp3` or `../assets/logo.png`.

**A CSV or TSV file's text** shows each column in its own color in VS Code's editor, the delimiters muted, as in the web app's editor. A quoted field keeps its color across line breaks. The colors come from your color theme.

## The text and the page follow each other

- The value under the cursor scrolls into view in the preview.
- **Alt+click** a value in the preview to select it in the editor, or press **Alt+Enter** on it from the keyboard.
- An image, sound, workbook or Parquet file has no text to select in. There the value is shown in the preview instead, and on an animation's frame, the frame.

A click in the editor flashes the row in the preview; an Alt+click in the preview selects the value in the editor:

![A click in the editor flashes the row in the preview; an Alt+click in the preview selects the value in the editor](media/follow-cursor.gif)

## Compare versions and files

**A changed CSV or TSV file in Source Control** can open as one comparison: the items matched, the changed cells marked, the old value struck through.

- The first time VS Code shows such a diff as text, Arbitrary UI asks whether to show these changes as a table from now on. **Always** writes `workbench.diffEditorAssociations` and opens the diff again.
- The comparison updates when you save the file.
- **Swap** turns the sides around.
- **Compare Selected** on two CSV files is a diff too: the same question, the same comparison.

**Compare in Arbitrary UI** combines several files into one document. Select the files in the Explorer first.

- **Open Folder in Arbitrary UI** opens a folder's files together. Data files compare, and images show as a gallery.
- On two markdown files, it opens VS Code's own diff of their text.

**The rules** say how the files compare, such as fields to leave out, lists in any order, or a tolerance for numbers.

- They sit in an `.aui.json` among the files that belongs to none of them by name.
- Without one, **Save view** asks which aui file in their folder keeps the rules, or makes a new one. It remembers the choice for those files. One file can keep the rules of many comparisons.

**Compare Selected** on two images, or a changed image in Source Control, opens one over the other with a handle to drag across, and their details compared below.

A folder of settings files, compared:

![Three appsettings files side by side, one column per file, with the keys a file doesn't set marked](media/compare-folder.png)

## Edit values in place

A double-click on a table's cell changes it in place, in a CSV, TSV, JSON or markdown file. **Edit values**, the pencil on the preview's top line (also E), makes a click enough, for changing many. `?` lists the keys that change them. In a markdown file, a click on a paragraph, heading or list opens its markdown in its place, the front matter its YAML, and leaving the field writes it. A task's box ticks on a click.

- In a CSV, TSV or markdown file opened with **Open With… → Arbitrary UI**, a change leaves the tab unsaved, as typing does, and Ctrl+S saves it.
- In a file VS Code has open in another encoding than UTF-8, a character that encoding lacks is written with JSON's, YAML's, TOML's or XML's own escape. In a CSV or Markdown file, which have none, the change isn't made, and the preview says why. VS Code's own editor saves such a character as `?`, without asking.
- In the preview beside a text editor, each change is written into the file and saved at once. A file with unsaved changes in its editor takes the change among them, unsaved: save it as you would.
- In a file over 50 MB, each change is written into the file at once, wherever you make it.
- Ctrl+Z in the preview takes the last change back.
- A CSV file's or a markdown table's items and columns can be added, deleted and renamed too: **Add item** under the table, the rest in the right-click menus.

## Keep the view you made

**The preview's top line** holds the document's search (also Ctrl+F), **Show as** and the display settings. A markdown file's holds the display settings, the search and the button that shows its outline, and stays at the top as you scroll, however wide the pane.

**Show as** shows the document in one of three ways. The next preview opens the way you last picked.

- as the preview
- as an outline of its keys and values, which also follows the cursor and takes Alt+click
- as its structure: an overview of its kinds of objects, or the objects one by one

**Formulas**, in a table's toolbar, adds a column worked out from the others, such as `amount / items`.

- It suggests the table's fields and functions as you type, and the column follows at once.
- Money keeps each item's currency.
- Save view keeps the formula in the aui file.

A column worked out by a formula:

![The Formulas button opens a row under the column names: "Per item = amount / items" is typed with the fields suggested, and the new column shows each order's amount per item in its own currency](media/formulas.gif)

**Save view**, the save icon on the preview's top line, writes the layout of the preview into the aui file, such as a column you grouped, hid or made a chart from.

- While a change isn't saved, the icon is amber and filled. The arrow beside it holds Save view, Always save and Discard changes, and lists the aui files the options come from: click one to open it.

- The aui file is a separate file beside yours: `orders.aui.json` beside `orders.json`. Arbitrary UI never changes your original file this way.
- The aui file is created if there is none, and Undo takes the edit back.
- An option a `files` entry of the folder's `aui.json` set goes back into that entry.
- On a new file you haven't saved, it asks where to save the file first, then writes the view beside it.
- When the aui file or schema beside your data has a mistake, the warning's **Open** button opens it where it stops reading as JSON.

## Files beside the data

For `orders.json`, the preview also reads these files:

- `orders.aui.json` says how to show each field: columns, formats, labels, chips and charts. A label can be one text, or one per language (`{ "en": "Amount", "cs": "Částka" }`): you get your VS Code language's, else English. VS Code completes and checks these files.
- `orders.schema.json` is a JSON Schema.
  - **Make JSON Schema from the Data with Arbitrary UI** writes one from the data and opens it, as `arbitrary-ui infer-schema` does. Find it in the Command Palette or the preview's **…** menu.
  - It asks before replacing an existing schema.
  - It names the values it left out as likely mistakes, and the preview flags them.
- `aui.json` holds the same for every data file in its folder, and a `files` list can give some of them options of their own, such as every `statement-*.csv`. Subfolders don't get it. The data's own `orders.aui.json` wins over it. A comparison uses the one in each compared file's folder.
- `orders.css` adds your own styles on top of the theme.

## Settings

- `arbitraryUi.theme`: a built-in theme: Slate (the default), Color-blind safe, Paper, Nord, Raw or Terminal.
- `arbitraryUi.followCursor`: bring the value under the cursor into view (on by default).
- `arbitraryUi.colorColumns`: color a CSV or TSV file's text by column (on by default; off while Rainbow CSV is installed).
- `arbitraryUi.saveViewAutomatically`: write every change to a table's view into its aui file at once. The preview's **Always save** turns it on.
- `arbitraryUi.whatsNew`: when the preview shows what's new after the extension updates: after a major version, after new features (the default), after every update, or never. It shows once, inside the preview, and never after a fresh install.
- `arbitraryUi.loadWebMedia`: load media from every site without asking.
- `arbitraryUi.webMediaSites`: sites media load from without asking (`cdn.example.com`, `*.example.com`). **Always from …** in the dialog before one loads adds its site.
- Only your user settings set these two: a workspace or a file can't.

The **display settings** button on the preview's top line sets the rest, as in the web app:

- items per page, and where the page buttons go
- how numbers and dates are written
- the time zone and relative dates
- headings as written in the data
- the words that mean no value in a table, such as `NULL` and `NA`

Every preview uses these settings. They stay after VS Code restarts, and Settings Sync carries them along.

The preview uses VS Code's own font, your editor's font for code, and your editor's font size. Light or dark follows VS Code's color theme, and the language follows its display language. That is why the menu doesn't offer them like it does in the web app.

The extension speaks VS Code's display language where it has a translation: English, Czech, Slovak and Ukrainian. That covers its commands, settings, messages and the preview.

## License

The extension is free for everyone, companies included, for any purpose.

The code is under the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0), with an added permission for the official builds. A company building on Arbitrary UI needs a license: see [ui.arbitrary.one/business](https://ui.arbitrary.one/business). The license text is also in the extension's files (`build/LICENSE.md`).

The open-source components it ships, and their licenses, are listed in two files:

- `build/THIRD-PARTY-NOTICES.txt` for the extension
- `build/webview/THIRD-PARTY-NOTICES.txt` for the preview
