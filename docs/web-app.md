# The web app

The web app is at https://ui.arbitrary.one/app. It opens on your files: the home page has the files and folders you opened, the examples and the settings. A file you open fills the page, Files staying beside it as a panel. Its text is a panel you can open.

What the preview shows is in [viewer.md](viewer.md). This doc covers what the app adds around it. [The Web app example](https://ui.arbitrary.one/app?example=web-app) sums up what it adds.

## Opening data

Open files or a folder, drop them anywhere on the page, or paste data. The site's home page takes files too: Open your worst file asks for one, and a file dropped on the page opens in the app.

- **Paste** anywhere but into a text field, and the data opens as the document.
- **Ctrl+S** saves pasted data, or an example, as a new file where you pick. That file stays open, so the next Ctrl+S saves to it.
- **A data file with its aui file**, picked or dropped together, opens as that file with its options applied. Its schema may come along too.
- **Several files** picked or dropped together are compared, each with its own aui file.
  - In an opened folder, select files and use **Compare** over its table or on a selected file's right-click menu.
  - The comparison rules are kept in an aui file you pick once ([comparison-rules.md](comparison-rules.md)).
  - A folder's `aui.json` picked, dropped or opened with them through **Open with** applies as their folder's. They're read once then, not kept in Files.
- **A PDF** shows in the browser's own PDF viewer, with **Open in a new tab** above it. In a folder, a link to a PDF opens it the same way. The installed app leaves PDFs in the system's **Open with** menu to their own viewers.
- **A dropped folder** in browsers other than Chrome or Edge on a computer opens at most 200 files and 4 levels of folders. The app says when it cut one short.
- **Install the app** from the browser, and it works offline and appears in the system's **Open with** menu for data files.

### What a visit opens

A new visit opens Files on Home, and beside it what you had open when you left.

- **A remembered file** opens again from disk when the browser still allows it, as the installed app often does. Otherwise Home names it with **Reopen**, and the browser asks in that click. Nothing of the file shows before.
- **Text you pasted or typed** shows again, if that is what you had open last.
- **A file forgotten, deleted or moved** since opens nothing; Files shows it as gone.
- **A refresh** keeps what the tab showed: on Home it stays on Home, with a file it shows the file. Clicking Home in the app opens nothing.
- **A link** opens what it names instead.

Viewing works in any current browser. These need Chrome or Edge on a computer:

- keeping files between visits
- opening folders
- saving back to a file

## The page and its panel

The page shows the document: **Preview** or **Structure**, picked at the top. With nothing open, it shows **Files**.

A rail of icons on the left opens one panel beside the page: **Files**, the editor, or an outline of the data as written. Beside the structure, the preview is a panel too, so Alt+click goes between a field and its first value.

- **A click on the lit icon**, or the **×** on the panel, closes it. **Alt+1** to **Alt+4** (⌥1 to ⌥4 on a Mac) do what the icons do, in their order, and give the panel the keyboard.
- **Each panel opens where you left it**: the editor below the page, the others beside it, until you move them. The button beside the × docks the panel below the page or back beside it.
- **On a phone** the rail is a bar along the bottom, and a panel takes the screen until you close it.
- **An empty file** opens in the editor, in place of the preview, since there is nothing to show yet. An empty markdown file opens in the preview: with **Edit values** on, you write in it there.

The button beside the search at the bottom fills the window with the pane you last clicked in, and Esc shows the rest again. A table or code block still fills the window from its own corner.

**F6** moves the keyboard to the page, the panel, then the search at the bottom, and **Shift+F6** back. Each gets it back where you left it.

**?**, or the keyboard icon at the foot of the rail, lists the keys, those of the place you are in first. The settings are the icon above it.

**Alt+R** gives the keyboard to the line beside the panel. The arrow keys along it resize the panel. The arrows across it move the panel to that side, so Right, Down, Left and Up take it round the window.

**Alt+click** jumps between a value in the preview and its place in the text. The pane you jump from stays. **Alt+Enter** does the same from the keyboard, on the table's cursor cell or a value's link.

- **Back** (Alt+←, or the back gesture on a phone) returns to where you were. Jumps in a row from one pane are one step back.
- **The address** follows what you see and names the value you jumped to. A link you copy opens there.
- **In compared files**, Alt+click opens the file the value came from, with the value selected in its text.
  - Back shows the compared files again, with their rules file and unsaved view choices, until you reload the page.
  - A value every file has, such as a row of a comparison table, has no one file to open.

The editor helps you write the data:

- **Problems** are marked where they are written: keys written twice, CSV rows out of place, and values that break the schema.
- **Hover a value** to see what the preview reads it as and how it shows it, such as "Date and time · 25 Nov 2024, 14:00".
- **Field names** are offered as you type in the aui file and CSS tabs.
- **CSV columns** each get their own color, so you can see which value lands in which column.
- **An empty aui file or CSS tab** says what it is for. It offers a first option or two that name the file's own fields, and a click puts one in.

The Structure pane judges columns from the first items of each list.

- **5,000 items** by default. **Items read to judge columns** in the display settings changes it.
- **Counts** still cover every item. Ranges, unique values and how often a field is filled come from the first items only.
- **A note** beside its buttons says so when a list is longer.

The Structure pane answers the preview and the outline the same way.

- **Alt+click a value**, and the Structure pane marks the field the value belongs to.
- **Alt+click a field** there, and the preview shows its first value.
- **Right-click a field** to copy its path, such as `$.orders[].status`, ready for the aui file. The same menu opens or closes everything below it.

Click a field in the Structure pane to select it, then move with the keyboard:

- **Up** and **Down** move through its box.
- **Right** follows the field's line to the box it leads to, opening it if it is closed. **Left** goes back.
- On a field of references, such as OpenAPI's `$ref`, **Right** goes to the box they point to.
  - An arrow → before the box's name says where they point. A click on it goes there too.
  - The field says so when its references point to other files, or to places the file doesn't have.
- **Enter** opens or closes what the field holds. **Alt+Enter** does what Alt+click does.

With a schema, the Structure pane's **Schema** button lays the schema over the structure ([json-schema.md](json-schema.md#the-schema-over-the-structure)).

The Structure pane draws an overview or the objects themselves, by its **Overview** and **Objects** buttons:

- **Overview** draws one box for each kind of object, with every list's items merged into it.
  - Right-click a box that stands for several objects and pick **Open as table**.
  - Each row starts with a column for each list above it, naming its parent there.
- **Objects** draws the objects themselves, one box each, opened one at a time from the field that holds them.
  - A reference, such as `$ref`, opens the object it points to.
  - A box that something refers to shows an arrow ← and how many places do. Click it for a list of those places, grouped by where they sit. Pick one to draw it beside the box.

In **Objects**, **Go to…** lists every object something refers to, the most referred to first. Type to narrow the list by name, and pick one to start there instead of at the top of the file. Search then looks inside that object only. The list's first line takes you back to the top.

## Folders

The **Files** pane browses folders: the home page, the examples and the folders you opened.

- **Three views:** a tree, a flat list of every file below the folder, or icons.
- **A small folder** or the examples start with every subfolder open.
- **The examples**, opened with nothing beside them, open their first.
- **A link in an example** to a file shipped beside it, such as a markdown page's embedded file, opens that file with its aui file, schema and CSS.
- **An opened folder** stays on the home page.
- **A file manager.** You can open, create, rename, duplicate and delete files. A file's aui file and other settings move with it.
  - **Its keys:** the arrows move between files, Enter opens one, F2 renames, Delete deletes after asking, Backspace goes up.
  - **A folder opened from the keyboard** keeps the keyboard in Files. Going up lands on the folder you came from.
- **Forgetting a file or folder** closes it, and files compared with it. The page keeps no copy of a remembered file's text: it is read from the file each time, once the browser allows it.

A file you click opens in the preview beside Files. A link in that preview opens its file, from the folder Files shows.

- **Shift-click** opens it in Files' place instead. A middle click does what a click does.
- **On a phone** the file takes the screen, and Back returns to the folder.
- **The path at the top** names the open file, with the folder Files shows underlined. When Files shows a folder off that path, the folder has a path of its own above it.
- **Left and Right** move between the folders of a path.

When another program is writing to a file, the view follows along.

## Changing values

A double-click on a table's cell changes it in place. **Edit values**, the pencil in the header (also E), makes a click enough, and also changes a markdown file's paragraphs, headings and lists, in a CSV, JSON or markdown document you opened or pasted ([viewer.md](viewer.md#changing-values)). Not in files compared, nor a file read from its bytes.

- **A change leaves the file unsaved**, as typing in the editor does. The editor, open or not, holds it, and keeps your cursor where it was.
- **Save** in the header, or Ctrl+S, writes the file. The header has Save while the editor is closed; the editor has its own.
- **A file keeps its encoding**, and its byte-order mark. Bytes outside your change stay as they were.
  - A character the encoding lacks is written the format's own way: `\u0159` for `ř` in a JSON string, a YAML text in double quotes or a TOML basic string, `&#x159;` in XML and HTML. A line above the page says so.
  - Where the format has none, such as a CSV, a Markdown file or a comment, the app asks before it writes anything: save the file as UTF-8, or go back to the text, where the character is selected.
  - A CSV saved as UTF-8 gets a byte-order mark, which Excel tells UTF-8 by. XML and HTML that state their encoding state the new one.
- **Some folders can't be saved to**, though their files open. Chrome keeps web pages from writing to the hidden folders in your home folder (such as `.claude`), to `.git` folders, and to the folders that hold programs and their settings. Turning on **Edit values** for such a file asks for write access and then warns you, before you change anything. With a double-click, that comes at your first change. Change those files in another editor.
- **Closing or reloading the tab** with unsaved changes asks first.
- **Ctrl+Z** outside a field takes the last change back, the editor open or not.
- **A column renamed in the file** is renamed in its aui file too, which is saved beside the file.

## Making it yours

Tabs beside the data's editor hold its aui file, CSS and schema, each tab named after its file ([customizing.md](customizing.md)).

- **The aui file** holds the data's options, labels among them. **Reference** beside it opens the options reference. Pasted data's tab is `aui.json`.
- **An empty Schema tab** makes one from the data.
- **Save view**, the save icon in the header, keeps what you set by clicking, such as sort and filters. It turns amber and filled while a change isn't saved; the arrow beside it lists the aui files the options come from.
- **The Settings page** opens from the home page or the sliders icon at the foot of the rail. It chooses the theme, fonts, whether exported pages carry them, text size, page width, language, number formats, the words that mean no value in a table (`NULL`, `NA`), and after which updates What's new opens by itself.

## Export

**Export** saves what you see as one page that opens offline and can still sort and filter. It carries the files beside the data that the document names, such as embedded files, images, songs, shaders and an opened PDF, so they show and play in the page. The other choices are:

- a PDF
- **Data and settings, zipped**: the data with its aui file, CSS and schema, and each folder's `aui.json` in its own folder, as on disk. The files the data names come along too, such as a markdown page's embedded files with their aui files, schemas and CSS, so it opens whole unzipped
- the data with the columns that its options add
- a JSON Schema written from the data ([schema-inference.md](schema-inference.md))

The [command line](cli.md) does the same from a terminal.

## License

The app at its site is free for everyone and asks for no key. A company hosting its own copy needs a license, and only a self-hosted copy asks for its key:

- **The terms, once.** Without a valid key, a line at the top says a company hosting its own copy needs a license, with a link to the terms. Dismiss it and it stays away. It comes back once when a key expires.
- **A key for everyone:** put it in `license-key.txt` beside the app's pages.
- **A key per person:** paste it into **License key** on the Settings page. It is checked in the browser and kept there, and wins over the file.

Under a valid key, the status bar and an exported page's line name the licensee: **Arbitrary UI · Acme Inc.** Clicking the status bar's opens the settings.

## Starting over

**Start over** on the Settings page puts the app back as on a first visit. It forgets the files and folders you opened, your settings and layout, and text you pasted that isn't in a file. The files themselves stay where they are, and so does your license key. It asks first.

## What's new

The **What's new** tile on the home page lists what changed in each version ([CHANGELOG.md](../CHANGELOG.md)). It is marked while it holds changes since your last look.

After an update with new features, What's new opens by itself, once. A first visit opens nothing. **What's new** under **Updates** on the Settings page picks after which updates it opens: a major version, new features (the default), every update, or never. An update it doesn't open for still marks the tile.
