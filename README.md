# arbitrary-ui

Paste or open any JSON, YAML, XML, CSV, log or markdown file and get a readable page: tables you can sort, filter and group, formatted values, charts, comparisons, and what the [built-in plugins](#built-in-plugins) add: sounds that play, with their lyrics.

Everything happens in your browser. Nothing you open is uploaded, and opening a file fetches nothing from the internet. Images and sounds the data links to on the web load only when you ask, as loading one tells its site that you opened the file: an image stays a link (markdown says how many it holds and offers to show them), a sound asks before it plays. **Load images and sounds from the web** in the display settings (`arbitraryUi.loadWebMedia` in VS Code) shows and plays them without asking. For a company's security review, [docs/security.md](docs/security.md) says what each part asks for, what it reads and what leaves the machine.

- **Web app**: a live preview of the data with its text under it, an example library, and your own files and folders on the home page it opens on. The preview opens on top with most of the height; the layout buttons beside Export put the two side by side or show one alone, and the app remembers what you pick. The address follows what you see: copy it to send the example, or a file in a folder you opened, with its layout and panes (`?folder=handbook&file=docs/setup.md&layout=stacked&panes=preview,editor`); a link's layout shows for that visit, and yours stays until you change it. Drop files or folders anywhere to open them: a dropped folder is listed and saved back to as with Open folder (in a browser that can't keep files, its data files open once, leaving out `.git`, `node_modules` and what its `.gitignore` files name). Viewing works in any current browser, a phone's too: paste, or pick files to open. Keeping files listed between visits, opening a folder and saving back to a file need Chrome or Edge on a computer (the File System Access API). It installs from the address bar there, and on a phone through Add to Home Screen (on an iPhone: Share > Add to Home Screen); installed, it works offline, and Windows', macOS' and Linux's **Open with** offers it for data files (JSON, YAML, CSV, XML, logs, Markdown and the rest) and sounds: the file opens in the app as one picked there does, on its home page for next time, saved back to when edited. The browser asks once per kind of file before it opens one. The status bar shows the version, the date of the latest change; a click lists what changed ([CHANGELOG.md](CHANGELOG.md)), with a dot on it while there are changes you haven't seen.
- **[Browser extension](#browser-extension)**: shows the JSON a website loads, as tables, in the side panel or a DevTools tab.
- **[VS Code extension](#vs-code-extension)**: a preview beside the editor for the data files in your workspace.

To run it yourself, see [docs/development.md](docs/development.md).

## What it reads

- **JSON**, including JSONC (comments, trailing commas), and JSON wrapped the way APIs send it (anti-hijacking prefixes, chunked bodies). Files named `.json5`, `.geojson`, `.har` or `.ipynb` read as JSON wherever data files open: picked, dropped, in a folder, from VS Code's menus.
- **YAML** (`.yaml`, `.yml`), its comments shown as explanations of the keys they sit on.
- **XML** (`.xml`, `.rss`, `.atom`, or anything that opens with `<?xml` or is well-formed markup): feeds, test reports, sitemaps, build files. It becomes the same document JSON does, so tables, the outline, search and hints work on it: attributes as `@name`, an element repeated anywhere as a list wherever it occurs, so every row has the same shape. Comments explain the element below them, as YAML's do. Entities from a DTD are never expanded and nothing outside the file is read. How hints name its paths: [docs/customizing.md](docs/customizing.md#xml).
- **CSV and TSV**, the delimiter detected. A column only becomes numbers, dates or yes/no when every value agrees: `007`, ZIP codes, long IDs, versions (`1.10`) and codes (`7412.20`) stay text. Numbers read as any language writes them: `1 234,50`, `1.234.567`, `1’234.5`, `1,23,456`, Arabic or Devanagari digits. A column that could be read two ways (`1,234`: a thousand, or one and a bit) stays text, and so do phone numbers. Dates written as digits read as dates: `15.03.2024`, `15. 3. 2024 14:30`, `15/03/2024`. Dots are day first; with slashes, some cell must show the order (`15/03/2024`, `03/15/2024`), so a column of only `03/04/2024` stays text. A header written for readers (`Value (CZK)`, `Unit price`) shows as written; one shaped like a key (`unit_price`) reads as words. A column whose numbers are all written with the same decimals keeps them, in its totals and chart labels too: `1004.40` and `148.00` read 1,004.40 and 148.00 (markdown tables too).
- **Logs** (`.log`, `.jsonl`, `.ndjson`, or pasted lines), one row per entry:
  - JSON lines (pino, bunyan, zap, Serilog, Docker)
  - logfmt (`level=info msg="…"`)
  - Apache and Nginx access logs
  - syslog
  - plain `timestamp LEVEL [thread] logger - message` lines, with stack traces kept with their entry
  - every field gets its column, however few lines have it: the `err` on two lines out of 160 is what you opened the log for
- **Markdown** (`.md`): front matter as fields, the text rendered as GitHub reads it (struck-out text, task lists, bare links, footnotes that link there and back, alerts) and callouts as Obsidian (`> [!tip]`), VitePress or Docusaurus (`:::`) and MkDocs (`!!!`, `???`) write them, folding ones too, the HTML a README may hold (`<details>`, `<kbd>`, `<sub>`, `<picture>`; nothing that runs), its images from the opened folder, by their path as GitHub reads it (beside the file, below it, up with `../` or from the folder's root with `/`; one that isn't there shows its alt text and says so), its links to other files of the opened folder, which open there at the heading they name (in VS Code in a tab of their own, an image in VS Code's image viewer, a folder selected in the Explorer; in any letter case, on every disk: `SETUP.md` opens `setup.md`, and where `README.md` and `readme.md` both match, the link names each for you to pick; images too, when one file matches) or say under the link why they can't, offering to create a missing file, code blocks coloured by their language (SQL, JavaScript, YAML, Python, shell and more) and the ones other tools draw (Mermaid, GeoJSON, PlantUML…) named over their code, Mermaid's flowcharts, sequence and state diagrams, pie and XY charts drawn (the Diagrams plugin, below), and each table in it as a real table to sort, filter and chart, one row included, its headings as written. A fenced block of JSON, JSONC, CSV or TSV shows as the data it holds, like a file of its own (a CSV as a table, one row included, with the table's **Rows**, **Cards** and **Code** above it, however few its rows); one that doesn't read as its language stays code. A block of base64 alone, in a fence that names no language or `text`, shows as the JSON or CSV it decodes to, saying so at the end of its toolbar, also when an export's length limit cut it off: as far as it goes. A name after the language (` ```csv #sales `) is how hints reach the block, wherever the text around it moves it. A file with three headings or more gets an outline of them, wherever it shows (the web app, VS Code, the extension, an exported page, the `<arbitrary-ui>` tag): its headings beside the text where there's room, with no caption over them, hidden or shown again from a button in the document's corner, **Contents** to open above it where there isn't, the section you're reading marked as you scroll, a heading a click away, and a box that filters a long file's headings by their words. It lists the title, a click back to the top, then the two levels under it, the second for the section you're in.
- **Sound files and lyrics** (`.lrc`), with [Music](packages/music/README.md).

Repeated keys: JSON or YAML that writes a key twice in one object (`{"price": 10, "price": 12}`) shows its last value, as JSON parsers do, and a warning above the preview names each such key by its path and how many times it is written. A click on one selects it in the editor. YAML parsers usually refuse such a file; here it opens.

Stray quotes: a CSV cell that opens a quote the file never closes (`2,"oops`) would take the rows after it into that one cell, up to the end of the file or to the next quoted field. Here its row shows as written and the rows after it as their own, and a warning above the preview names the line each such quote is on; a click on one selects that row in the editor. Where the rows after the quote don't read as rows, or the file is cut off inside a quoted field, the rest of the file stays in that one cell, and a warning says so and names the line.

Uneven rows: a file named as CSV or TSV opens as a table when most of its rows are as wide as its header. One that doesn't (a separator that changes partway, say) opens as its text, with a warning naming the first row that isn't as wide; a click selects it in the editor. A row with more fields than the header (a value with an unquoted comma, `Smith, John`) gets a warning naming its line and how many fields it has: the values past the last column aren't shown, and the ones before may sit in the wrong columns. A row with fewer fields shows them empty, without a warning: exporters leave off empty fields at a row's end. Pasted text, which has no name to go by, is read as a table only when every row is as wide as the header.

Markdown that would freeze the page: some markdown takes far longer to lay out than its length suggests (thousands of unclosed `*`, lists nested hundreds deep), in micromark, the library that reads it. A long markdown file is first read in a background worker; if that takes more than two seconds, the worker is stopped and the file shows as its text, with a note saying why, instead of freezing the page. Where the host allows no workers (the browser extension), it is read as before.

Encodings: a file that isn't UTF-8 has its encoding guessed. The guess always shows above the preview, with the line a wrong guess would garble most, so you can pick another. Saving writes the file back in the encoding it was read as; when an edit adds a character that encoding can't hold, it writes UTF-8 and says so.

## What it shows

Values are recognised and formatted:

- Numbers, money (amounts whose currency the data names, in whole units or in cents and micros), percentages, sizes and durations (in the unit the key states: `durationMs`, `retentionInDays`, `elapsedMicros`, down to nanoseconds), with IDs left without thousands separators.
- Prices keep the digits their instrument has (`0.00001234`, `65,414.00`), and a change says its direction (`+2.64`, `-2.73%`) in a colour a level never gets; volumes and market caps read compactly (`41.7K`, `1.31T`).
- Dates, as dates or as "3 days ago", also as old ASP.NET and OData v2 (SAP Gateway, SharePoint) write them: `"\/Date(1700000000000)\/"`.
- Statuses and tags as coloured chips.
- Links, emails and colours.
- JSON inside a string, base64, and JSON Web Tokens, decoded (signatures aren't checked); a field holding JSON as text says so by its icon, base64 and tokens by a badge that shows the value as written when clicked.
- JSON cut short (a query's `left(json, 700)`, a cell a tool clipped with `…`, the last cell of a CSV export that stops inside its quotes), plain or base64, closed where it stops so it shows like any JSON, its field's icon the warning mark `⌇`; the value the cut fell inside gets a warning mark of its own, as it may be incomplete (`12.5` cut to `1`). Too little to close up, base64 shows the start it decodes to, marked.
- Images in the data (`data:image/…`, bare base64, PostgreSQL's `\x…` hex; PNG, JPEG, GIF, WebP and BMP) as thumbnails, also a picture an Access database stored as an OLE object (Northwind's photos). Image links show as links: nothing is downloaded.
- An object that wraps one image (`{ url, width, height, alt }`, as schema.org, Shopify, Contentful and Strapi write one) shows in a table cell as that image, the rest of it opening below. One with a name (a product and its picture) is still named by it.
- Images a database export wrote as bytes (PostgreSQL's `\x89504e47…`). Ones the export already damaged say so instead of showing garbage.
- Playwright accessibility snapshots, as an outline of roles and names.
- Code in a string (a logged SQL query, a minified stylesheet, HTML, XML), laid out a clause or rule per line and coloured.
- JSON that code carries as base64 (`from_base64('eyJ…')`, in a code block or a query), shown decoded and indented, under a **base64 JSON** badge; a click on it shows the literal as written, and a query's **Copy** copies the original.
- A code block with a line wider than itself (in markdown, code in a string, JSON) gets two buttons over its corner, shown while the pointer is on it (always on a touch screen): **Wrap lines** breaks its lines to fit, base64 included, up to most of the window's height and then scrolling inside, and **Maximize** fills the window with it, Esc restoring it. A table shown as code has them in a toolbar above it instead, as a table's, beside Rows, Cards, Code and Copy, Maximize always there.
- Markdown, only where it's certain: OpenAPI descriptions, fields named like `markdown`, or a hint.
- References: `$ref` pointers (OpenAPI, JSON Schema) open their target in place, .NET's `$id`/`$ref`/`$values` read as plain lists, and a JSON-LD `{ "@id": … }` (a page's schema.org data) opens the node of that id, named by it.

Structures get a layout that fits them:

- **Objects** as label and value, nested parts in sections that open and close.
- **Lists of objects** as tables:
  - sort (timestamps by when they happen, whatever their offset; amounts in several currencies by currency, then by amount, with a warning on the heading; objects by what their cells show, tags by their text, lists of items by how many), filter (right-click a value for only it or every row but it) and search; search ignores case and accents ("zofie" finds "Žofie", "strasse" "Straße"), as Unicode's default sort order compares letters. On a big table the first search builds its index a slice at a time: matches arrive as it goes, and the page doesn't freeze
  - a path or an ID (a GUID, a token) too wide for its column loses its middle, not its end: `3f2a8c4e-…41ab07`, `/srv/exp…/orders-november.csv`; copying it still gets all of it. The `ellipsis` hint puts the "…" in the middle or at the end of any column, or wraps it whole
  - **Empty only** and **Not empty only** in every column's filter; empty only tells a missing field, `null` and `""` apart when a column has more than one of them
  - group and total, pin columns to either edge, drag their edges to resize them
  - pull nested fields up as columns
  - the column chooser shows, hides or moves each column below its row; **Cards** in the toolbar puts every column below its row, so each row reads as a card of its fields. In cards and an object's fields, each label starts with a small icon for the kind of value it holds (text, Markdown, number, money, date, yes/no, link, list, JSON written as text, JSON cut short…), the same icon wherever the field appears, its kind named when you hover it
  - a column fewer than 1 in 20 rows fill (an old `fax`) starts hidden, so the rest fit; the columns button's tooltip names every hidden column
  - page through 100,000 items; the display settings pick how many items a page starts with (**Items per page**, over a table's `pageSize` hint) and where the page buttons sit: above the table, below it, or both
  - long cells show a glimpse and open in full under the row
  - **Rows**, **Cards** and **Code** in the table's toolbar switch how it shows, Cards with a box for how many sit side by side (fewer where the pane is too narrow). Code shows the table as the file writes it, comments and spacing kept, a markdown table as its pipes, coloured, with Copy; the same three buttons on it turn it back. **Show as code** is also in the right-click menu. A small table gets only the three, and one inside another value, a card or an object, none: there the right-click menu has Show as code
- **Grids of numbers** as heatmaps, **lists of numbers** as sparklines.
- **OHLC tables** (open, high, low, close, and volume) as candlesticks with a volume pane above the table.

**Search the whole document**: every value in every table, list and section, and every field's name, once per field however many rows have it. In the web app one box in the status bar along the bottom (Ctrl+F anywhere but the editor) searches whatever the panes show, named in the box ("Search orders.json…"); beside a folder's table, the folder or the file clicked beside it, whichever pane was last clicked. It lists the matches just above it, a line each with where they are ("Orders › #48 › Customer"), in a markdown file by the heading it sits under and what it is there ("10:49:37 · clone test ticket › SQL"), in a panel that covers nothing and stays open while you look at the data (drag its edge for more, Esc puts it away), the preview, the outline and the structure all mark them, and Enter and Shift+Enter step through them, each pane following to the same value, paging its table and opening its section. The down arrow goes into the list, the arrows move through it (Home and End to its ends, up from the first back to the box), and Enter opens the match. With only editors shown it is off; the editor keeps its own Ctrl+F, over the file's text. Elsewhere (the extension, VS Code, an exported page) each view has the same box of its own, the preview's under the magnifier at its top corner with the matches listed by where they are ("Orders › #48 › Customer"). Words match as the table search does, case and accents aside; `.*` reads the search as a regular expression. It runs beside the page, so typing never waits on a 20 MB file, and a pattern that runs away is stopped and said so. Pressed again in its box, Ctrl+F opens the browser's own find.

**Maximize** the whole document from the button in its top corner (shown while the pointer is on the document, always on a touch screen and while it is maximized), as a table's own button does with the table: a file embedded in someone else's page maximizes the same way. A table maximized inside it lies over it; Esc restores the table first and goes back to the document, still maximized, and Esc again restores that.

- **Networks** (rows that link a "from" to a "to") as graphs.

## Comparing files

Open several files together (**Open files…**, or drop them on the page) and they become one document.

- **Configs or translations** (`config.prod.json`, `config.test.json`; `messages.en.yaml`, `messages.cs.yaml`) show side by side, one row per key:
  - Differences are highlighted. In translation files, missing keys are.
  - Lists line up by an identifying field (`id`, `key`, `name`…), so reordered items still match.
  - YAML comments come along. A translation table shows them as a **Note** column, so translators see what each message is for.
- **Two tables** (two CSV exports, two JSON lists) are compared row by row:
  - Rows are matched by a key column, which you can change.
  - Each row is marked added, removed, changed or the same. A changed cell shows its old value struck through, and how much a number moved.
  - Totals show how far they moved. **Swap** compares the other way round.
- **Rules** say which differences don't count, so the ones that matter stand out: fields never compared (a request id, a timestamp), lists in any order, numbers within a tolerance, letter case, spaces at the ends of text. **Ignore…** turns them on; a `.hints.json` opened with the files keeps them for next time ([Comparison rules](docs/customizing.md#comparison-rules)).
- **Copy differences…** hands them on: a Markdown list to paste into a ticket, or a JSON Patch (RFC 6902) that turns the first file into the second. `arbitrary-ui diff a.json b.json` writes the same from a terminal ([docs/cli.md](docs/cli.md#the-differences-between-two-files)).

## Charts

- **Grouped tables** chart their groups:
  - bars of a count or a total, stacked by another column
  - columns and lines over time
  - pie; right-click it to put its slices largest first, or to copy or download its values as CSV
  - treemap: every group as a rectangle sized by its share, the biggest first, however many there are (a cloud bill's two dozen services); a pie with too many groups offers it. A table shown as a tree that sums a column draws as nested rectangles too (the toolbar's **Treemap**), each group framed with its name and total, a click opening it, a path above going back up: a folder's tree by size, for one
  - box plots (**Spread**) of a number per group
- **Histogram** of a number column, from its menu.
- **Scatter** of two number columns, coloured by a third, with the correlation; from a number column's menu, against the next one (an ID or a code isn't offered). As a **quadrant chart** (the `scatter` hint's `quadrants`): split into four at the middle of the scale the values are on (1–5 at 3), the quarters named, each dot named beside it where there's room (features by how useful and how cool).
- **Colour scales** behind a number column: shade, bars, or red and blue around zero.

The **Charts** examples show each.

## Built-in plugins

Features built as plugins ([what that means](docs/plugins.md)). This build ships all of them; each has its own README with what it adds, its hints and its CSS hooks.

- **[Music](packages/music/README.md)**: sound files and sounds inside data play with a waveform, a spectrogram or a visualization; synchronized lyrics follow them; notes draw as a piano roll; folders of songs play as playlists, on in the status bar while you open other files; a ` ```music ` block plays songs from the opened folder in markdown.
- **[Pictures](packages/pictures/README.md)**: picture files open as the picture with what their file says: size and colours, camera and exposure, when and where it was taken, the prompt an AI image tool wrote into a PNG; a folder of pictures opens as a gallery of thumbnails, with when and with what each was taken in a table.
- **[Video](packages/video/README.md)**: video files (MKV, WebM, MP4, MOV) play in the pane, streamed from the file, above what their headers say: length, size, the codecs of the picture and sound, the subtitle tracks, whose text ones are in the player's captions menu; a note says when the browser can't play it.
- **[Math](packages/math/README.md)**: formulas in markdown, written in TeX (`$x^2$`, `$$…$$`, math blocks), drawn as formulas the browser lays out and reads aloud.
- **[Diagrams](packages/diagrams/README.md)**: Mermaid's flowcharts, sequence and state diagrams in markdown drawn in the viewer's own colours, its pie charts as the viewer's own pie, its quadrant charts as the viewer's quadrant chart and its XY charts as the viewer's bar chart with their lines over the bars, laid out another way from a right-click, copied as SVG; other Mermaid diagrams stay their code.

## Opening files and folders

- **Open files…** in the header, or drop files anywhere on the page. Nothing is written back.
- **A link to an example** opens it: `https://arbitrary-ui.idempotent.space/app?example=csv-export`. The address follows the example shown, so it can be copied and sent, or put in a page that embeds websites; it never names a file of yours.
- **Folders** you open stay on the home page between visits, and open at once whatever their size: a folder lists what it holds itself, and a subfolder when you open it, as a file manager does. The tree lists every file below, filling in as it goes, each folder's line with its size and newest change and the footer with the whole folder's, sorting by size ranking folders beside files; it leaves out `.git` and what the folder's `.gitignore` files name. Columns that start hidden, shown from the column list, are read only once shown and only for the files on show: **Ignored** (what `.gitignore` leaves out), and those a plugin adds for its kind of file (a picture's dimensions, a song's length). Their files open with a click, and hints, CSS and labels are saved beside the file you're looking at. A folder's table keeps how you sorted, grouped and arranged it, per folder, in this browser: nothing is written into the folder for it.
- **A file another program writes to**, a log, follows along about once a second while the page is in view, in the VS Code preview too. With unsaved edits in the editor, you choose which to keep.
- **New file…** and **New folder…** under an opened folder's table make one there; **right-click** a file or folder in it to open, rename it in place (**F2**: its name turns into a field), duplicate or delete it (**Delete**), copy its path from the opened folder, or make a file or folder in a folder, the keys working on the row with focus. In the tree a folder's line has the same menu (Rename… asking the name there), with **Expand all** and **Collapse all** for everything below it, and the same two in the toolbar for the whole tree; in the examples, Open and those two. **Enter** opens it as a click does, **Shift+Enter** the other way (beside the table or in its place), **Backspace** goes up a folder. **Select items** picks several, in a table or among icons, to duplicate or delete at once, asked about once; on the home page, to forget them. A data file's hints, CSS, schema and labels files are renamed, copied and deleted with it. Deleting asks first and skips the recycle bin.
- **Paths to files beside the data** (`img/logo.png`) show when the data is opened from a folder.
- **Two panes**, side by side or one above the other: each shows the editor, the preview, the outline, the structure or nothing, so the data and its hints can sit next to each other, or two places in one long table.
- **The outline** shows the data as it is written: keys and values, indented, each object and list opened with a click. Nothing is guessed about its shape, so it is the view to fall back on when the preview's guess is wrong. Alt+click works between it and the editor as it does in the preview. The search (the header's in the web app, its own elsewhere) opens the way to each match in turn; a right-click on a line expands or collapses everything below it, or copies its path or value. The arrow keys move through it as through a file tree: Right opens, Left closes or steps out, Enter toggles, Shift+F10 opens the menu. A markdown file's outline is its headings, every level, with a box to filter them: a click brings one into view in the preview (in the editor where no preview shows; in VS Code, in the text), and the one the editor's cursor is under is marked. The header names where the cursor is in one the same way, by its headings ("Install › SQL"), its path in the tooltip and copied on a click.
- **The structure** draws a file as boxes, one per kind of object: a list of 100,000 orders is one box listing their fields, what each holds (a range, a few values, dates) and how many orders have it. Objects used as dictionaries (an API spec's `paths`) count as one box of their values. Big files start at their first levels; a row opens the box it leads to. What repeats a box, a schema inside a schema, a tree's `children`, an API's inline schemas, points to it ("↺ same as “schemas”") instead of being drawn again. The search marks the rows whose names or values match, in boxes drawn or not, with how many matches each holds, and opens the way to each; a minimap shows where you are once the drawing outgrows the pane. Drag to move, scroll to zoom.
- **Alt+click** a value in the preview to select it in the editor. **Alt+click** in the editor (or **Alt+Enter**) brings that value into view in the preview: sections open, tables page to the row. In a markdown file it finds each heading, paragraph, code block and table cell.
- **The path under the cursor** shows in the header beside the file name (`$.orders[3].customer`). A click copies it; as a key in the hints, it applies to that value.

## Exporting a page

**Export** saves what you see as one `.html` file:

- It keeps your hints, labels, CSS, theme and language.
- The data and the viewer inside are compressed: 100,000 rows of JSON (20 MB) make a 4.4 MB page, which opens no slower. The data can't be read by opening the page in a text editor; `--readable-data` on the command line leaves it readable.
- With **System fonts** picked in the display settings it carries no fonts and reads in the reader's own, which makes it about a third smaller.
- A heading you give it (the `heading` hint on `$`) tops the page in big letters, whatever the data says, and names the page and its file.
- It still sorts, filters and groups.
- It opens offline: everything is inside the file, and it fetches nothing.
- A small line under it names Arbitrary UI and links to its site; on screen only, not on paper. `arbitrary-ui export --brand "Acme" --brand-link https://acme.example/` puts another name there, `--no-brand` none. See [docs/embedding.md](docs/embedding.md).

The arrow beside **Export** offers a **PDF** instead: what is on screen, through the browser's print dialog, which saves it as a PDF or prints it. Only the rows and totals shown, the sort, the filters, the open groups and the charts; no toolbars. Light colours on paper, whatever the screen shows. A table too wide for the page turns it sideways and scales down; if it still doesn't fit, the columns that do are printed and a line under the table says how many of how many. Under the document, a line names its file and when it was printed. The third choice, **The files, to keep working on**, is a zip of the data with its hints, CSS, labels and schema, each a file of its own under the name the app finds it by, for someone who will open it in Arbitrary UI and change the view. Data with a `mask` hint goes in masked, as JSON. Several files opened together as a comparison go in as those files, each with what was opened beside it, until you change the data, hints or CSS. The fourth, **The data with the added columns**, saves a copy of the data file where the columns the hints add are real fields (below). The fifth, **JSON Schema of this data**, writes the schema `arbitrary-ui infer-schema` writes (below). Export remembers which of the five you picked last. An exported page prints the same way, its file named too.

`arbitrary-ui export orders.json --open` does the same from a terminal, so an agent can make the page: its own hints and CSS over the ones beside the data, a theme, a language, and with `--select '$.data.orders'` only the part of a large file a JSONPath query (RFC 9535) finds. See [docs/cli.md](docs/cli.md).

`arbitrary-ui report orders.json` prints, as JSON, the numbers that page counts: each table's rows, what its filters keep, its totals, its groups and the chart's value for each. An agent asked "what was revenue by region?" quotes those, counted by the page's own code over every row, instead of adding up what it read of the file. See [docs/cli.md](docs/cli.md#what-the-page-counts).

`arbitrary-ui select orders.json '$..orders[?@.total > 100]'` prints what a JSONPath query finds, and `arbitrary-ui search orders.json "nováková"` every key and value the app's search would find, each as JSON with its path (`$.orders[3].customer`) and the line of the file it's on, in a markdown file the headings it sits under too (`section`), or one a line for a pipe. Any file the app reads, markdown included: an agent with a file and a question takes the part it needs instead of reading the whole file. See [docs/cli.md](docs/cli.md#parts-of-a-file-as-data).

**The data with the added columns** under Export, or `arbitrary-ui add-fields orders.json` from a terminal, writes a copy of the data where the columns the hints add (a customer's name pulled up out of its object, the sum of an order's lines, money converted, the time between two dates) are real fields, for software that can't read the nesting. The copy is in the file's own format (JSON, YAML, CSV, TSV, JSON lines) and holds what the table shows, masks included. See [docs/cli.md](docs/cli.md#a-copy-with-the-added-columns).

## Making it yours

- **Hints** say how a field shows: its label, format, currency, columns, totals, chips' colours, a chart, and markdown's headings, bold, italic and underline (`"text": ["h2", "bold"]`) without writing CSS. See [docs/customizing.md](docs/customizing.md#hints). In the web app, **Reference** beside the Hints tab explains the option under the cursor and each of its values. What you set by clicking (sort, filters, totals, grouping and the period dates group by, hidden and pinned columns…) goes into them with **Save to hints**, so the file opens that way after a reload and in exports; **Always save** puts every later change in at once, until the settings turn it off. In an example they go into its hints at once, kept in the browser, and **Reset to the original** puts its own back.
- **One part of a large file**: a `select` hint on `$` with a JSONPath query (RFC 9535, `"$.data.products"`) shows only what it finds, one match where it sits, several as a list. It runs in the background, so a slow query never freezes the page.
- **Masking**: `"mask"` on a field hides its value everywhere, exported pages included, so a page made from real data can be shared: whole (`redact`), but for its end (`ends`: `•••• 4242`), a secret but for its kind (`prefix`: `sk_live_51Hx…`), an email but for its first letter and domain (`email`: `z•••@example.com`).
- **A JSON Schema** for the data is read as hints (titles, descriptions, formats, the order of columns) and checked: a value that breaks it carries a flag that says what the schema expects. Its `$ref`s into other files in the opened folder are followed. Where it says a value takes one of several forms (`oneOf`: a payment is a card, a bank transfer or PayPal), the forms show as tabs above the value, the one it takes open; in a table, the cell names it.
- **A JSON Schema written from the data**: Export's **JSON Schema of this data**, or `arbitrary-ui infer-schema orders.json -o orders.schema.json`, writes one from what the viewer detects: types, whole numbers, dates, emails and links, a field's few allowed values, the fields every row has. Each rule says what it rests on ("4 values in 1,200 rows, and 1 other (“shiped”)"). A rare odd value, 1 in 1,000 or fewer, is taken for a mistake and left outside the schema, so the page flags it. In an opened folder, or for a file opened from disk, the app writes `orders.schema.json` beside the data and checks the data against it at once; asks first when the data already has a schema; anywhere else it downloads it. A bar over the preview lists the values it left out, each a click from its place in the editor. See [docs/schema-inference.md](docs/schema-inference.md).
- **Labels files** word the data in another language: `orders.cs.labels.json` beside `orders.json`, or every language in one file, `orders.labels.json`. A `labels.json` keyed by field name words every file in its folder and the folders below it, so many small files in many languages need one file. The examples are worded that way: pick Czech, Slovak or Ukrainian in the display settings and their headings follow, but for those in a format's own shape (a Kubernetes manifest, a package.json, a JUnit report).
- **The UI's language**: English, Czech, Slovak and Ukrainian are built in. Add another with an `xx.ui.yaml` file directly in an opened folder. Numbers and dates are a choice of their own, and Chinese (Simplified and Traditional) is there before the words are: `1,234.5万`, `2024年3月5日`.
- **CSS and themes** restyle the preview; a theme's colours carry to the header and editor too. Themes are picked in the display settings, where light or dark is picked too, and a `name.theme.css` directly in an opened folder adds your own. A background or font the CSS names on the web loads only once **Load media from URLs in opened files** is on, so opening a file still fetches nothing. **Colour-blind safe** meets WCAG 2.2 AA contrast throughout, light and dark, and keeps good from bad and added from removed for readers who can't tell red from green or blue from yellow.
- **Text size** in the display settings makes everything in the preview larger or smaller, its tables and charts too; in VS Code it scales the editor's font size.

All of these live beside the data file (`orders.hints.json`, `orders.css`), so they travel with it. [docs/customizing.md](docs/customizing.md) covers each.

## Browser extension

A Chromium extension that shows the JSON a website loads, in the browser's side panel. Old admin pages that fetch their grids from an API become searchable, sortable tables.

- It reads a page only where you let it, and installing it asks the browser for no site:
  - A click on its toolbar button shows what that tab loads from then on. Nothing is asked, and nothing is kept once the tab leaves the site.
  - **Reload to capture**, in the panel, reads the page from its first response, which a tab that is only lent can't be. The browser asks once for the site, and from then on its pages are read from the start; **Turn off** takes that back.
  - **On for every site** does the same everywhere.
  - Until one of these, no script of the extension's is in any page.
- Every JSON or XML response the page loads while the panel is open is captured, up to 20 MB each; an XHR the page asked for as bytes (`blob`, `arraybuffer`) isn't. The page still gets its responses unchanged.
- With the panel closed, the pages of a site that is always on pay almost nothing: the extension notes what loaded but doesn't read it. Open the panel later and it lists those responses; **Reload to capture** reads them from the page's first response.
- The panel opens the newest response that holds a list, and follows new ones until you pick one.
- A response shows the ways a pane of the app shows a document: as the preview, as an outline, or as its structure. The app's display settings are there too: light or dark, the built-in themes (**Colour-blind safe** among them), fonts, language, how numbers and dates are written, headings, rows per page, images and sounds from the web. What you pick stays for the next panel, in the side panel and the DevTools tab alike.
- An **Arbitrary UI** tab in DevTools does the same from DevTools' own network log. It also sees workers and frames, but only what loaded while DevTools was open. A build with this tab alone (`npm run build:extension:devtools`) can read no page at all and asks the browser for nothing.
- A tab that shows a data file itself, opened by its address, is listed too: anything served as JSON, YAML or CSV, and a file served as plain text whose name says what it is (`package.json` on a code host's raw view, `config.yaml`, `app.log`). It is read from the tab as it is, so one click on the toolbar button shows it, with no reload.
- Pages rendered on the server send HTML, not JSON, but many write their data into it, and that is listed too, read from the page as it is, with no reload:
  - **Next.js** pages' state (`__NEXT_DATA__`), and each query a TanStack Query cache in it holds, named by its key (**Query** `cart`).
  - The responses a **SvelteKit** server fetched for the page, each as the response it was.
  - **JSON-LD**, the schema.org data written for search engines (a shop's products, prices and ratings, an article's author), the page's blocks as one.
  - A page's own responses open first; its state, then its JSON-LD, only when it loaded nothing else.

It isn't in the Chrome Web Store yet: build it and load it unpacked ([docs/development.md](docs/development.md#browser-extension)).

## VS Code extension

A preview beside the editor, rendered the same way. Not on the Marketplace yet ([docs/development.md](docs/development.md#vs-code-extension)).

- **Open Arbitrary UI Preview to the Side** on a data file opens one preview that follows the active file, like VS Code's Markdown preview.
- It updates on save, along with the file's hints, CSS, labels and schema, and the `labels.json` of its folder and those above it in the workspace folder. `*.hints.json` files get completion and checking.
- **Save to hints** writes what you set in the preview's tables into the file's `.hints.json`, made if there is none, as an edit Undo takes back.
- The value under the cursor comes into view in the preview. **Alt+click** in the preview selects the value in the editor.
- **Show as** on its top line shows the document the ways a pane of the web app does: as the preview, as an outline (which follows the cursor and takes Alt+click too), or as its structure. The next preview opens the way you last picked.
- **Compare in Arbitrary UI** on several files, or **Compare Folder in Arbitrary UI**, combines them as the web app does.
- **Make JSON Schema from the Data with Arbitrary UI** (Command Palette, or the preview's **…** menu) writes `orders.schema.json` beside the data, as `infer-schema` does, and opens it, asking before it replaces one. The preview stays on the data and flags the values the schema left out; a message names the first of them.
- **Open With… → Arbitrary UI** on a markdown file opens it as its page, in a tab of its own; on a sound file, as the web app's player: waveform, spectrogram, its tags, the lyrics of the `.lrc` beside it, the quality check. VS Code keeps its own editor as the default; the first time, it asks whether to open every file of that kind this way. Sounds and images the data names in its workspace folder (`clips/intro.mp3`, `../assets/logo.png`) play and show in the preview too.
- Images and sounds on the web load only when you agree, as in the web app: markdown offers to show its images, a sound asks before it plays. **Always load from the web** turns on `arbitraryUi.loadWebMedia`, and every preview then loads them without asking.
- `arbitraryUi.theme` picks a theme. VS Code's language picks the UI's.
- The **display settings** button on its top line sets the rest as the web app does: rows per page, where the page buttons go, fonts, number and date format, time zone, relative dates, headings as written in the data. Every preview uses them, they stay after VS Code restarts, and Settings Sync carries them; light or dark, the language and the theme stay VS Code's, so the menu leaves them out.

## In your own page

`<arbitrary-ui>` puts the view in any web page, whatever it is built with: one script, one tag, and the data set on it from script. The page's styles don't reach into it and its styles don't leak out. A small line under it names Arbitrary UI; a licensee puts its own name there or none. See [docs/embedding.md](docs/embedding.md).

## License

Free for personal use, noncommercial organizations, and companies with fewer than 100 people and under $1 million in revenue: the [PolyForm Noncommercial or PolyForm Small Business License 1.0.0](LICENSE.md), whichever fits. Bigger companies buy one license that covers every part: see [LICENSING.md](LICENSING.md).
