# The web app

The web app is at [ui.arbitrary.one/app](https://ui.arbitrary.one/app). It opens files and folders from your computer in your browser. Nothing is uploaded.

This doc is about opening, saving and exporting. What you see in an open file is in [viewer.md](viewer.md).

## Opening data

Use **Open files…** or **Open folder** on Home, drop files or a folder anywhere on the page, or paste data with Ctrl+V. On a phone, tap **Paste** on Home.

- **Open a folder** when a file uses others beside it, such as a markdown file's images and embeds. An aui file, CSS or schema can also be picked together with its data file.
- **A text file that isn't data**, such as a `.txt`, opens too. It opens once: it isn't listed on Home, and changes can't be saved back to it. In an opened folder, it can.
- **Several files together** are compared ([viewer.md](viewer.md#comparing-files)). In an opened folder, select them and use **Compare**.
- **Compare with…** in the header, or in the view menu on a phone, compares the open document with the next text you paste or file you open.
- **Two pasted texts**: after you paste the second, **Compare** above it shows both side by side, such as a token that works and one that doesn't. The first is held only until you open something else. Click a name in **Comparing** to change it, for example to "works" and "fails", or to open that text alone.
- **Offline**, the app works after your first visit, with every format and the examples. That visit stores the app in the background, so on a slow connection leave the page open for half a minute.
  - The browser may delete what it stored: when the disk runs low, when a private window closes, or in Safari after seven days of use without a visit here. The next visit online stores it again.
- **Install the app** for an icon and a window of its own:
  - on a computer with Chrome or Edge, from the address bar. Your system then offers it under **Open with** for data files.
  - on Android, from the browser's menu.
  - on an iPhone or iPad, with Share, then **Add to Home Screen**. In Safari on a Mac, with File, then **Add to Dock**.

Viewing works in any current browser. These need Chrome or Edge on a computer:

- opening a folder that stays listed on Home
- keeping files between visits
- saving back to a file

Elsewhere, a dropped folder opens once, up to 200 files and 4 levels of folders. The app says when it left some out.

### What a visit opens

The app opens what you had open last, a comparison included. If the browser no longer allows reading the files, Home shows **Reopen**: click it, and the browser asks.

## The page and its panel

The page shows the document as **Preview** or **Structure**, picked at the top. The icons at the edge open a panel beside it:

- **Files**: the folder you are in.
- **Editor**: the file's text, with tabs for its aui file, CSS and schema.
- **Outline**: the data as a tree.

**Alt+click** a value to jump to its place in the text, or from the text to the value. **Back** (Alt+←) returns. In compared files, it opens the file the value came from.

The address follows what you see, so a bookmark brings you back to it. A link doesn't carry the file: to share, use [Export](#export).

**?** lists the keys.

### The editor

- **Mistakes are marked**: keys written twice, CSV rows with too many values, and values that break the schema.
- **Hover a value** to see what it is read as, such as "Date and time · 25 Nov 2024, 14:00".

### The structure

**Structure** shows how the data is built, as boxes and lines. Use it on a file you don't know.

- **Overview** draws one box for each kind of object. **Objects** draws the objects one by one.
- **Alt+click a field** to see its first value. **Right-click** it to copy its path, such as `$.orders[].status`, for the aui file.
- **Right-click a box** and pick **Open as table** to list all its objects.
- **Follow a reference**, such as OpenAPI's `$ref`, with the arrow → on its field. In **Objects**, the arrow ← on a box lists what refers to it, and **Go to…** starts at any of them.
- **Schema** lays the file's schema over it ([json-schema.md](json-schema.md#the-schema-over-the-structure)).

> [!NOTE]
> In a long list, ranges, unique values and how often a field is filled come from the first items only. A note says so. **Items read to judge columns** in the settings raises the limit.

### The files a markdown file links to

For a markdown file, **Structure** lists the files it shows and links to. Use it to find a broken link, or to see what belongs to a report before you send it.

- **Not found** comes first: files the document names that aren't there. Open the folder, not the file alone, or the app can't tell.
- **Click the arrow** before a linked markdown file to list its own files under it.
- **Right-click**, or click **…** on a box of the diagram, to expand one document or the whole: **Expand one level** goes a step further each time. **Expand all** opens each document once, where it is met first, and none inside itself: the arrow does that. A document that would freeze the page stays unread, and its line says so.
- **Click a name** to open the file.
- **A code block with a name**, such as ` ```csv #orders `, stands in the list too. Click it to go to the block.
- **Diagram** draws the same as boxes, with a line to each document you open.

## Folders

**Files** works as a file manager: a tree, a flat list or icons. Right-click a file to rename, duplicate or delete it. Its aui file, CSS and schema go with it.

When another program changes an open file, or a file beside it such as its aui file or CSS, the page follows.

**Forget** in a file's or folder's menu on Home takes it off the list. The file on your disk stays.

Chrome doesn't give back a file opened from a folder it guards, such as `.claude` in your home folder. Home marks it on the next visit: open it from Explorer again.

## Changing values

You can change values in a CSV, TSV, JSON or markdown file: turn on **Edit** (the pencil, or E) and click one. You can also add and delete a table's items. [viewer.md](viewer.md#changing-values) says how. Files you compare can't be changed this way, nor can JSON lines: saving would write over the lines another program added since you opened the file.

- **Nothing is written until you save**: **Save** in the header, or Ctrl+S. Pasted data asks where to save. The new file opens with everything you set for the data, such as labels, masks and a sort. To keep that beside the file, click **Save view**. For CSS and a schema, click **Save beside the file…** in their tab of the editor.
- **A file opened by itself, outside a folder, keeps what you set on it until it has an aui file.** That lasts while the app is open, also when you open something else in between. **Forget** drops it. The browser asks before you close the tab while options, CSS or a schema aren't in a file yet.
- **Nothing drops unsaved changes to a file on disk without asking**: not opening something else, **Forget**, **Start over**, reading the file in another encoding, or closing the tab. Text in a field you haven't left yet counts too.
- **A pasted text is replaced by the next thing you open**, so save it to keep it. Click **Compare with…** first to compare the two instead.
- **A renamed column or data block keeps its options, also masks.** The aui file gets the new name when you save the data. Until then, the page shows the options under the new name, and the aui file's tab shows the file as it is on disk. If you save the view in between, the options stay under both names.
- **A file keeps its encoding.** For a character the encoding lacks, the app writes the format's own escape, such as `\u0159` in JSON, and says so. A CSV has none, so the app asks before it saves the file as UTF-8.

> [!WARNING]
> The browser refuses to save into some folders: hidden folders in your home folder (such as `.claude`), `.git`, and folders that hold programs and their settings. The files open, but you can't save changes to them. **Edit** warns you when you turn it on. Where it is on already, the warning comes at your first change.

## Making it yours

**Save view**, the disk icon in the header, keeps your sorting, filters and other changes to the view in an aui file beside the data. It is amber while something isn't saved.

For a file you opened by itself, the browser asks where the aui file goes the first time, and offers the right name. After that, **Save view** writes there without asking. If you cancel, the view stays as it is and unsaved. An aui file beside it in a folder you opened is found without asking, and the view goes into it. Files you compare keep theirs in [one file for the comparison](comparison-rules.md#setting-rules-by-clicking), and options you type in its tab are written there on **Save view** too, not as you type. **Always save** starts once the file has an aui file that the browser lets the app write, so the browser never asks by itself. The icon stays amber until then.

> [!WARNING]
> Don't pick an aui file that exists already in that dialog, unless you want to start it over: the browser empties a file as you pick it. To keep what it holds, open the file's folder, or pick both files together with **Open files…**.

To write options yourself, open the editor's tabs for the aui file, CSS and schema. **Reference** explains each option. [customizing.md](customizing.md) says what each file is for.

**Settings** has the theme, language, number and date format, text size, and the words that mean no value in a table, such as `NULL`.

**Number and date format** opens a list with a search. It finds a format by its language, its country, its tag (`de-CH`), or by a number or date as you know it: `1'234` finds the Swiss formats. The list has what your browser can write, with its own languages first.

## Export

**Export** saves what you see as one interactive HTML page that opens offline in any browser. An app that runs no JavaScript, such as a file preview on a phone, shows its text and the first items of each table. The arrow beside it has the other choices:

- **PDF**: what is on screen now, so only the items shown.
- **Data and settings, zipped**: the data, the files that customize it and the files it shows or links to, to open whole elsewhere.
- **The data with added columns**: a copy with your formula columns written in as fields.
- **JSON Schema of this data** ([schema-inference.md](schema-inference.md)).

**Export** first shows what is included, for a page and a zip: your document with its size, and how large the file gets. Press **Enter** to export. Under each file it says:

- **which fields are hidden**. They are still in the file you send: a hidden column, and one a `columns` option leaves out.
- **which are masked**. Their values are excluded.

Where your document shows or links to files, it lists those too:

- **What the document shows** is always included: pictures, embeds.
- **The files it links to** are ticked. What a linked file links to starts unticked: click the arrow before it to see those files.
- **What is excluded** has its reason, such as a file outside the folder.

Your ticks stay while the document is open. In the page, a link to a file you unticked shows as words. In a zip, your text stays as you wrote it.

> [!WARNING]
> Hidden fields are included in the files, masked values are excluded. A file you only mention in a sentence is excluded, and so is one whose path in the data shows as text. Check the files before you send them ([what a page holds](security.md#exported-pages)).

**A click on a link in the page opens the file it leads to**, in the document's place, if the page carries it: a table with its own labels and masks, a text, a picture, a PDF. The arrow above it and the browser's **Back** return to where you were. The address names the file, so a refresh stays there, and print and search take the file you see. With **Ctrl** held, or with the middle button, it opens in a tab. Any other link works as the browser has it, also one to a web page (`.html`), which can lie beside the exported page on a server.

A Parquet file, a workbook, a photo or a song goes into the zip as it is. The last two choices can be switched off, or write JSON where your file's format can't be written back. The menu says which before you click.

A big file that opened with its first items exports only those, and **Export** says so before it saves. Click **Read all** there to read every item, then export again.

**Export** saves nothing while the file doesn't read, such as broken JSON or YAML, or while an aui file doesn't, as its masks aren't known. The message says which file to fix.

It saves no page and no zip while a file that would go into it can't be read, such as one another program has locked. The message names the files, so you can export again once they can be read.

A formula that reads `today()` keeps the day of the export, and the page says which day that was.

The [command line](cli.md) makes the same page from a terminal.

## License

The app at its site is free for everyone and asks for no key. A company hosting its own copy needs a [license](https://ui.arbitrary.one/business#licensing). Enter its key in one of two ways:

- **For everyone:** put it in `license-key.txt` beside the app's pages.
- **For one person:** paste it into **License key** on the Settings page. It wins over the file.

The key is checked in the browser. Without a valid one, the app keeps working and shows a notice you can dismiss.

## Starting over

**Start over** on the Settings page forgets the files and folders you opened, your settings, and text you pasted.

> [!WARNING]
> Pasted text that you never saved to a file is gone after that. Files on your disk and your license key stay.

## What's new

**What's new** on Home lists what changed in each version. It also opens by itself after an update with new features. **What's new** on the Settings page changes that.
