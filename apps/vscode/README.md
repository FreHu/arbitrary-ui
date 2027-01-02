# Arbitrary UI

Read, query and compare data files beside your editor, without leaving VS Code or uploading a byte.

Open a live preview beside JSON, YAML, TOML, XML, CSV, TSV, logs and markdown. Parquet files, Excel workbooks, audio and images open in a tab. Sort, filter, group and chart, edit values in place, and compare versions in Source Control. Leading zeros, 19-digit IDs and date-like codes stay as written.

A CSV export open as a table beside its text, with its changes since the last commit compared below:

![orders.csv as a table top left and as text top right; below, Source Control's diff as one table of the changed orders, old values struck through. A total edited and saved in the text shows up in the table and as changed in the comparison at once](media/edit-beside-diff.gif)

[See a file as a page](#see-a-file-as-a-page) · [Text and page in step](#the-text-and-the-page-follow-each-other) · [Compare versions and files](#compare-versions-and-files) · [Edit values](#edit-values-in-place) · [Keep the view](#keep-the-view-you-made) · [Export](#export-a-page) · [Files beside the data](#files-beside-the-data) · [Settings](#settings) · [License](#license)

What you can do in the preview itself, such as search, filters, totals and formulas, is in [the viewer's guide](https://github.com/FreHu/arbitrary-ui/blob/main/docs/viewer.md). To see it on data, run **Browse the Arbitrary UI Examples** from the Command Palette.

## See a file as a page

Press **Ctrl+K A** (**⌘K A** on a Mac) in a data file's editor, or click the preview button in its title. **Open Arbitrary UI to the Side** is also in the file's menu in the Explorer. For a markdown file, use the keys or the Explorer: its title has no button.

The preview follows the active file and what you type, saved or not. It works on a new file too: pick its language with **Change Language Mode** if it doesn't show as data.

![The editor title's button opens a preview that shows the orders as a table](media/open-preview.gif)

**Open With… → Arbitrary UI**, in the Explorer, opens a file in a tab of its own instead. It is there for CSV, TSV, markdown, Parquet, Excel workbooks, audio and image files. VS Code's own editor stays the default unless you answer **Always** when asked.

For a CSV, TSV or markdown file over 50 MB, pick **Arbitrary UI (large files, saves each change at once)**.

The extension also colors each column of a CSV or TSV file's text in VS Code's editor.

## The text and the page follow each other

- **Click in the text**, and the preview shows the value there.
- **Alt+click a value in the preview** to select it in the text. **Alt+Enter** does it from the keyboard.

![A click in the editor flashes the row in the preview; an Alt+click in the preview selects the value in the editor](media/follow-cursor.gif)

## Compare versions and files

**A changed CSV or TSV file** in Source Control can show as one table with the changed cells marked. The first time you open such a change, Arbitrary UI asks. **Always** uses it for all files of that type.

> [!NOTE]
> To get the text diff back, remove the file type from VS Code's `workbench.diffEditorAssociations` setting.

**A changed image** shows with a handle to drag between the old and the new one.

**Several files**: select them in the Explorer, right-click, and pick **Compare in Arbitrary UI**. On a folder, **Open Folder in Arbitrary UI** does the same with the files in it, without its subfolders. Files of one name are named by their folders: `staging/config.json` and `prod/config.json`.

![Three appsettings files side by side, one column per file, with the keys a file doesn't set marked](media/compare-folder.png)

You can leave out differences that don't count, such as a field or a small change in a number ([comparison rules](https://github.com/FreHu/arbitrary-ui/blob/main/docs/comparison-rules.md)). **Save view** asks which aui file keeps those rules.

## Edit values in place

You can change values in CSV, TSV, JSON, JSON lines and markdown files. Turn on **Edit** (the pencil, or E) and click a value. In markdown, a click also opens paragraphs, headings and lists. **Add item** under a table and **Delete item** in the right-click menu change its items, except in JSON lines. JSON lines in a file over 50 MB can't be changed: a program may be adding to it.

> [!WARNING]
> When a change reaches the file depends on how you opened it:
>
> - **In the preview beside the text**, each change is saved at once. If the file has unsaved changes, yours is added to them, unsaved.
> - **In a tab from Open With…**, what you type is an unsaved change, as in a text editor, until you press Ctrl+S. Esc in a value takes it back to what was last saved in the field.
> - **In a file over 50 MB**, each change is saved at once, everywhere.

Ctrl+Z in the preview takes the last change back.

A column you rename keeps its options, such as its label or a mask. They follow it in the aui file when you save the data, and stay as they were if you don't. If you close VS Code before you save, it forgets which column was renamed. Then rename it in the aui file yourself.

In a file that isn't UTF-8, the preview refuses a character the encoding lacks, or writes it as an escape where the format has one. If you type it in VS Code's own editor, VS Code saves it as `?` without asking.

## Keep the view you made

**Save view**, the disk icon at the top of the preview, writes your sorting, filters, hidden columns and charts into an aui file beside the data: `orders.aui.json` for `orders.json`. The data file isn't touched. The icon is amber while something isn't saved, and its arrow has **Always save**. If you have unsaved changes in the aui file itself, they're saved along with the view.

**Show as** switches between the preview, an outline, and the structure: how the data is built, as boxes and lines. For a markdown file, the structure lists the files it shows and links to, with those that aren't there first ([more](https://github.com/FreHu/arbitrary-ui/blob/main/docs/web-app.md#the-files-a-markdown-file-links-to)).

![The Formulas button opens a row under the column names: "Per item = amount / items" is typed with the fields suggested, and the new column shows each order's amount per item in its own currency](media/formulas.gif)

## Export a page

**Export**, the download icon at the top of the preview, saves what you see as one interactive HTML page, unsaved text included. Whoever you send it to can open it offline in any browser. VS Code's save dialog opens beside the data, and the message after it has **Open in Browser**. For a PDF, print the page from there.

The arrow beside it has two more:

- **The data with added columns**: a copy with your formula columns written in as fields.
- **Data and settings, zipped**: the data, the files that customize it and the files it shows or links to, to open elsewhere.

A chart's image or a table's CSV saves through the same dialog.

**Export** first shows what is included, for a page and a zip: your document with its size, and how large the file gets. Press **Enter** to export. Under each file it says:

- **which fields are hidden**. They are still in the file you send: a hidden column, and one a `columns` option leaves out.
- **which are masked**. Their values are excluded.

Where your document shows or links to files, it lists those too:

- **What the document shows** is always included: pictures, embeds.
- **The files it links to** are ticked. What a linked file links to starts unticked: click the arrow before it to see those files.
- **What is excluded** has its reason, such as a file outside the folder.

Your ticks stay while the document is open. In the page, a link to a file you unticked shows as words. In a zip, your text stays as you wrote it.

> [!WARNING]
> Hidden fields are included in the files, masked values are excluded. A file you only mention in a sentence is excluded, and so is one whose path in the data shows as text. Check the files before you send them ([what a page holds](https://github.com/FreHu/arbitrary-ui/blob/main/docs/security.md#exported-pages)).

## Files beside the data

For `orders.json`, the preview also reads these files from its folder:

- **`orders.aui.json`**: how each field shows, such as its format, label and color. VS Code completes and checks it as you type ([all options](https://github.com/FreHu/arbitrary-ui/blob/main/docs/aui-file.md)).
- **`aui.json`**: the same for every data file in the folder, but not in its subfolders. It applies only to files in a folder you have open in VS Code.
- **`orders.schema.json`**: a JSON Schema the values are checked against. **Make JSON Schema from the Data with Arbitrary UI**, in the Command Palette and the Explorer's right-click menu, writes one, unsaved text included. Select several files to get one schema for all of them. The folder's `aui.json` can [name one schema for many files](https://github.com/FreHu/arbitrary-ui/blob/main/docs/json-schema.md#one-schema-for-many-files).
- **`orders.css`**: your own styles.

### JSON Schemas from the web

When a file, or an aui file beside it, names its schema by a web address (`"$schema": "https://…"`), the preview checks the data against it:

- **From a site that VS Code's own settings trust**, it loads by itself. The setting is `json.schemaDownload.trustedDomains`.
- **From any other site**, a note above the data offers **Load schema**. You can load it once, or always from that site.

Nothing loads while `json.schemaDownload.enable` is off, or in a workspace you haven't trusted. [What the site learns](https://github.com/FreHu/arbitrary-ui/blob/main/docs/security.md#schemas-from-the-web).

## Settings

- `arbitraryUi.theme`: the preview's theme: Slate (the default), Color-blind safe, Paper, Nord, Raw or Terminal.
- `arbitraryUi.followCursor`: show the value under the cursor in the preview. On by default.
- `arbitraryUi.colorColumns`: color a CSV or TSV file's text by column. On by default, off while Rainbow CSV is installed.
- `arbitraryUi.saveViewAutomatically`: save every change to the view into the aui file at once. Off by default.
- `arbitraryUi.whatsNew`: after which updates the preview shows what's new: a major version, new features (the default), every update, or never.
- `arbitraryUi.webMediaSites`: sites that images, audio and JSON Schemas load from without asking, such as `cdn.example.com` or `*.example.com`. Empty by default: asks before loading.
- `arbitraryUi.loadWebMedia`: load images and audio from every site without asking. Off by default.

An image or audio file whose address a formula builds from your data still asks, whatever these two say.

A workspace can't set the last two for you.

The **display settings** button at the top of the preview has the rest, such as number and date format, time zone, items per page, and the words that mean no value (`NULL`, `NA`). Settings Sync carries them along.

Fonts, light or dark, and the language follow VS Code. The extension speaks English, Czech, Slovak and Ukrainian.

## License

The extension is free for everyone, companies included, for any purpose.

The code is under the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0), with an added permission for the official builds. A company building on Arbitrary UI needs a license: see [ui.arbitrary.one/business](https://ui.arbitrary.one/business).

The extension's files hold the license (`build/LICENSE.md`) and the open-source components it ships (`THIRD-PARTY-NOTICES.txt` in `build/`, `build/webview/` and `build/export/`). What it reads and writes is in [the security doc](https://github.com/FreHu/arbitrary-ui/blob/main/docs/security.md#the-vs-code-extension).
