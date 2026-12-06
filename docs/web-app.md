# The web app

The web app is at https://ui.arbitrary.one/app. It opens on your files: the home page has the files and folders you opened, the examples and the settings. A file you open shows its preview beside them, side by side. Its text is a pane you can add.

What the preview shows is in [viewer.md](viewer.md). This doc covers what the app adds around it.

## Opening data

You can open files or a folder, drop them anywhere on the page, or paste data: pasted anywhere but into a text field, it opens as the document. **Ctrl+S** saves pasted data, or an example, as a new file where you pick, and keeps that file open, so the next Ctrl+S saves to it. In browsers other than Chrome or Edge on a computer, a dropped folder opens at most 200 files and 4 levels of folders, and says when it was cut short. Several files picked or dropped together are compared, each with its own aui file, and so are files selected together in an opened folder (**Compare** over its table, or on a selected file's right-click menu). Their rules are kept in an aui file you pick once ([comparison-rules.md](comparison-rules.md)). If you install the app from the browser, it works offline and appears in the system's **Open with** menu for data files.

Viewing works in any current browser. These need Chrome or Edge on a computer:

- keeping files between visits
- opening folders
- saving back to a file

## Panes

The app has two panes. Each one shows **Files**, the editor, the preview, an outline of the data as written, or its **Structure**. On a phone the app shows one pane at a time. An empty file opens in the editor, in place of the preview, because there is nothing to show but what you write. Your panes come back with the next file.

The button beside the search at the bottom fills the window with the pane you last clicked in, and Esc shows the rest again. A table or code block still fills the window from its own corner.

**Alt+R** gives the keyboard to the line between the panes. The arrow keys along it resize them. The arrows across it move the pane you last clicked in to that side, so Right, Down, Left and Up take it round the window.

**Alt+click** jumps between a value in the preview and its place in the text. The pane you jump from stays, and **Back** (Alt+←, or the back gesture on a phone) returns to where you were. Jumps in a row from one pane are one step back. The address follows what you see and names the value you jumped to, so a link you copy opens there. In files compared, Alt+click opens the file the value came from, with the value selected in its text, as the VS Code extension does. Back shows the files compared again, with their rules file and the view choices you hadn't saved yet, until you reload the page. A value every file has, such as a row of a comparison table, has no one file to open.

The editor marks problems where they are written: keys written twice, CSV rows out of place, and values that break the schema. Hover a value to see what the preview reads it as and how it shows it, such as "Date and time · 25 Nov 2024, 14:00". In the aui file's and CSS tabs, the editor offers the data's field names as you type them. A CSV shows each column in its own color, so you can see which value lands in which column. An empty aui file or CSS tab says what it is for and offers a first option or two that name the file's own fields; a click puts one in.

The Structure pane reads the first items of each list, 5,000 unless **Items read to judge columns** in the display settings says otherwise. It still counts every item, but ranges, unique values and how often a field is filled come from those first ones. A note beside its buttons says so when a list is longer.

The Structure pane answers the preview and the outline the same way. Alt+click a value, and it marks the field the value belongs to. Alt+click a field there, and the preview shows its first value. A field's right-click menu copies its path, such as `$.orders[].status`, ready for the aui file, and opens or closes everything below it.

Click a field in the Structure pane to select it, then move with the keyboard:

- **Up** and **Down** move through its box.
- **Right** follows the field's line to the box it leads to, opening it if it is closed. **Left** goes back.
- On a field of references, such as OpenAPI's `$ref`, **Right** goes to the box they point to. An arrow → before the box's name says where they point, and a click on it goes there too. A field whose references point to other files says so; one whose references point to places the file doesn't have says they are missing.
- **Enter** opens or closes what the field holds. **Alt+Enter** does what Alt+click does.

With a schema, the Structure pane's **Schema** button lays the schema over the structure ([json-schema.md](json-schema.md#the-schema-over-the-structure)).

The Structure pane draws an overview or the objects themselves, by its **Overview** and **Objects** buttons:

- **Overview** draws one box for each kind of object, with every list's items merged into it. Right-click a box that stands for several objects and pick **Open as table** to see them all as a table, with its charts, filters and column menus. Each row starts with what it sits under: a column for each list above it, naming its parent there.
- **Objects** draws the objects themselves, one box each, opened one at a time from the field that holds them. A reference, such as `$ref`, opens the object it points to. A box that something refers to shows an arrow ← and how many places do. Click it for a list of those places, grouped by where they sit, and pick one to draw it beside the box.

In **Objects**, **Go to…** lists every object something refers to, the most referred to first. Type to narrow the list by name, and pick one to start there instead of at the top of the file. Search then looks inside that object only. The list's first line takes you back to the top.

## Folders

The **Files** pane browses folders: the home page, the examples and the folders you opened, as a tree, as a flat list of every file below the folder, or as icons. The file open beside it is marked, and a small folder or the examples start with every subfolder open. The examples, opened with nothing beside them, open their first. An opened folder stays on the home page. Files works as a file manager: you can open, create, rename, duplicate and delete files. A file's aui file and other settings move with it. Deleting the open file closes it, and so does forgetting the folder it is in.

A file you click opens in the preview beside Files, and the folder stays where it is. Shift-click opens it in Files' place instead. A middle click does what a click does. On a phone the file takes the screen, and Back returns to the folder. The path at the top names the open file. The folder Files shows is underlined in that path. When Files shows a folder off the file's path, it has a path of its own above it. In a path, Left and Right move between its folders.

When another program is writing to a file, the view follows along.

## Making it yours

Tabs beside the data's editor hold its aui file, CSS and schema, each tab named after its file ([customizing.md](customizing.md)). The aui file holds the data's options, labels among them, and **Reference** beside it opens the options reference. Pasted data's tab is `aui.json`. An empty **Schema** tab makes one from the data. **Save view** keeps what you set by clicking, such as sort and filters. The **Settings** page, from the home page or the sliders button at the top, chooses the theme, fonts, text size, language, number formats and the words that mean no value in a table (`NULL`, `NA`). It is a page of its own, so it fits a phone at any text size, and Back leaves it.

## Export

**Export** saves what you see as one page that opens offline and can still sort and filter. The other choices are:

- a PDF
- **Data and settings, zipped**: the data with its aui file, CSS and schema, and each folder's `aui.json` in its own folder, as on disk
- the data with the columns that its options add
- a JSON Schema written from the data ([schema-inference.md](schema-inference.md))

The [command line](cli.md) does the same from a terminal.

## License

The status bar names the license the app runs under: **Arbitrary UI · Free**, or the licensee's name under a license key. An exported page's line says the same. Clicking it opens the settings.

- **The terms, once.** A line at the top of the app says who the free license covers, with a link to the terms. Dismiss it and it stays away. It comes back once when a key expires.
- **A key per person:** paste it into **License key** on the Settings page. It is checked in the browser and kept there.
- **A key for everyone, self-hosted:** put it in `license-key.txt` beside the app's pages. The app reads it from its own host when it opens. A key pasted in the settings wins over it.

## Starting over

**Start over** on the Settings page puts the app back as on a first visit. It forgets the files and folders you opened, your settings and layout, and text you pasted that isn't in a file. The files themselves stay where they are, and so does your license key. It asks first.

## What's new

The **What's new** tile on the home page lists what changed in each version ([CHANGELOG.md](../CHANGELOG.md)). It is marked while it holds changes since your last look.
