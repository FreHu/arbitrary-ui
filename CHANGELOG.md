# Changelog

What changed in the app, newest first, shown to readers under **What's new** in the web app. One line per change a reader sees, worded as the commit subject is.

## 2026-11-26

- Files lists every file in one scrolling table, without pages; a table of thousands opens at once.
- Going to a search match in Files scrolls to it and flashes its row, as the preview does.
- Summarize columns, in a table's … menu, shows one row per column with its counts and how its values spread.
- The bars under a heading mark the median and quartiles, and hovering them gives the column's median, average, spread and p95.
- Picked cells are summed up under the table: how many, and for one column of amounts their sum, average, lowest and highest.
- A column's footer shows the median, standard deviation, range or a percentile, and dates their median.
- Back returns to where you were after Alt+click, which no longer closes the pane you clicked in, and a copied link opens at the value.
- Cells copied into Excel or Google Sheets land as numbers, dates and true or false, with the decimals and currency they show here.
- Alt+click in a CSV's text shows that cell in the preview, and hovering a cell says what it reads as.
- In the Copy as menu, a number picks its format, and menus show their keys as key caps.
- The editor colours each column of a CSV in its own colour.
- Typing in a file of many megabytes on one line keeps up with the keys.
- Copied cells paste as a table into email and documents, and Ctrl+Shift+C copies them as CSV, Markdown, JSON or HTML.
- A grouped table has no Count column: a bar behind each group's items compares their sizes.
- A column of lists of objects filters by how many items each holds, from one number to another.
- A column of lists of objects has no strip of shares under its heading.
- Drag across cells to pick a block of them and copy it with Ctrl+C; while selecting items, Shift with the arrows does too.
- Shift+click on a row's or a column's checkbox ticks that box too, not only the ones before it.
- While selecting items, a heading's checkbox picks its column, and copying takes only the picked columns.
- A column's filter offers Group, Total, Chart and the rest of its menu at its foot.
- A summed list column takes the currency of its items, or of the row.
- Tables sort by several columns: Shift+click a second heading.
- A table the search or filters leave empty offers to clear them.
- The editor offers the data's field names and values as you write hints, labels and CSS.
- The editor marks keys written twice, CSV rows out of place and schema errors where they are written.
- Hovering a value in the editor says what the preview reads it as and how it shows it.
- The `pinned` hint takes `"start"` and `"end"` in place of `"left"` and `"right"`.

## 2026-11-25

- The editor loads with the app, takes the theme's colours, and types and selects well on a phone.
- Markdown written in Arabic or Hebrew runs right to left, its list markers, quote bars and callouts on the right.
- In an Arabic or Hebrew heading, the filter button no longer covers the sort arrows, and spacing in such cells sits on the right side.
- Going to a search match in a tree opens the folders above it.
- Arabic, Hebrew and other text written right to left reads in its own direction, numbers and Latin words inside it in place, and lines up on the right in a table.
- A CSV from R reads a bare `NA` as missing and a quoted `"NA"` as text, in columns of text too.
- The words that mean no value in a table (`NULL`, `NA`) are a setting: add a dash, or take out one your data means as itself.
- A CSV column of numbers or dates with `NULL`, `NA` or `\N` in some cells still reads as numbers or dates, those cells missing.
- An empty file opens, in the editor, where it used to leave the page as it was.
- A CSV that writes both `""` and empty cells, as PostgreSQL exports do, reads `""` as an empty text and an empty cell as a missing value.
- Copied and downloaded CSV writes an empty text as `""` and a missing value as nothing, so the two read back apart, as PostgreSQL writes them.
- A column of lists splits into rows from its menu, each row starting with what it sat in, as far down as the data goes.
- HTTP status codes show as chips coloured by class, with their name on hover, and a number under a key like `type` or `state` reads as a category rather than an amount.
- Request timings example: measurements pasted as they come.
- A box in the diagram that stands for several objects opens them as a table, with its charts and filters, each row starting with what it sits under.
- A middle click on a file or folder in Files opens it as a click does, rather than saying it couldn't be opened.
- A date filter takes days typed in your date format, says which day it read, and a drag across a number or date column's bars picks the span.
- A cell's menu filters with Only this and Except this, the second with an icon of its own.
- The Structure pane is called Diagram: it draws the data itself too, not only its structure.
- Under each heading of a longer table, a strip shows how the column's values divide up; a click filters to a part.
- A table's search waits for a pause in typing, so a word redraws the table once; Enter searches at once.
- A column's filter applies when you close it, so unticking several values redraws the table once; Esc leaves it as it was, and **only** beside a value keeps just that one.
- The structure of a long list opens at once: it reads the first 5,000 items, and a note beside its buttons says so.
- A column's menu says what its values were read as, and when every one is different it leaves out the grouping and totals that would only count the rows.
- The structure's Fit to the pane button has an icon of its own, no longer the one that fills the window.
- A table's toolbar is shorter: Select items, Show as code and filling the window are in its … menu.
- The button that fills the window sits in the status bar and fills it with the pane you last clicked in; Esc shows the rest again.
- Folders are a pane of their own, Files: a file opens in the preview beside it, and on a phone the two take turns.
- The default theme has a name, Slate; it and light or dark share a line, which offers System, Light and Dark.
- Settings are a page of their own, opened from the home page or the sliders button: it fits a phone at any text size, and Back leaves it.
- On a touch screen a tap shows a tooltip where the tap does nothing else, and the next touch hides it; in the structure view one no longer stays stuck.
- The pager keeps only Previous and Next: no first and last page buttons.
- A scatter's two drop-downs (against what, coloured by what) wrap onto a new line together.
- A grouped table's toolbar is shorter: × ungroups, one drop-down picks the chart, and stacking reads "by channel".
- Switching a group's rows between cards and rows no longer freezes the page.
- On a phone the top bar shows the logo without the app's name, leaving the path the room.
- A changed example says so in a few words: “This example is modified”.
- The selection bar drops Clear: Done unpicks everything too.
- The selection bar's Copy and Download are an icon and CSV, short enough for a phone.
- On a phone, cards drop the number of cards per line: only one fits.
- The home page and the examples no longer offer Select items; a tile's menu still forgets it.
- A tile's mark, such as the lock on a folder to reconnect, sits by its icon on a phone too.
- The places that refer to a box are listed under it, grouped by where they sit and written as the preview's breadcrumbs.
- References in the diagram show as arrows: → and the name of what a field points to, ← and how many places point to a box.
- A field holding several categories shows the list icon; the category icon marks a single one.
- Go to… starts the data diagram at any object something refers to, found by its name.
- The structure can draw the data itself, one box per object opened as you go, references leading to what they point to and each box listing what refers to it.
- A field with one true or false value says which, in the structure and the data.
- A `$ref` field in the structure says which box its references point to, and goes there on a click or Right; objects that are only a reference draw no box of their own.
- The structure calls a field "same as" a box above only where the same key leads to the same kind again, as `children` in `children`; other fields get boxes of their own.
- Click a field in the structure to select it; the arrow keys then move through its box and follow its lines to other boxes and back.

## 2026-11-24

- The structure draws a small object as its own box instead of calling it the same as a bigger one above it that shares its fields.
- The structure lists a field's two or three numbers rather than a range, and writes ports, years and ids as the preview does, without separators.
- The structure has larger boxes, each coloured by its name, values coloured by type, and lines that leave each row from a handle you click to open or close what it holds.
- A field's short list of values shows as chips in the structure, the schema's allowed ones faded where the data lacks them; other values are described ("text, 9–13 chars · 5 unique"), not listed.
- A chain of nested objects runs down the structure like stairs instead of along one long line.
- With the schema over the structure, each form of a `oneOf` the data doesn't take shows as a faded box of its fields.
- The structure lays the schema over the data: fields either lacks, the allowed values and ranges the data uses, the kinds of a `oneOf` it takes, and what breaks it.
- The structure fits its pane again when the pane changes size, until you move the drawing yourself.
- The editor has a Schema tab: it shows the data's JSON Schema to read and change, and makes one from the data.
- A schema made from the data no longer lists a log's messages, paths, URLs, threads or loggers as the only values allowed.
- Alt+click links the structure with the preview both ways, and a field in the structure has a right-click menu that copies its path.
- The structure view marks each field with the kind of value it holds, with the icons the preview shows.
- Text picked on a page that isn't data shows as the text it is, and a code block's as code, instead of "not JSON".
- The browser extension shows a part of the page you pick: right-click, **Show in Arbitrary UI…**, then click a table or code block, or have text selected.
- A new Messy data example: ten lines of YAML whose aliases expand to ten billion entries, shown as its text with why.
- Examples that showed one behaviour each are gone: the credit notes, seller ratings, contacts with a rare fax, orders with added columns, the on-call rota and the Keycloak realms. Values that read themselves shows the rare column.
- A new example, More formats: syslog, a Java app's log, logfmt, a sitemap, a Maven POM and DynamoDB and Firestore exports, each a block as its tool writes it. It replaces the seven examples that showed one each.
- A new example, More charts: stacked bars, a pie, a treemap, lines over time, spreads, quadrants, a heatmap and candlesticks, each a block with the hints that draw it. It replaces the Charts category.
- A new example, Values that read themselves: a profile, numbers in disguise, strings that hold JSON or a token, sparklines, a register of mixed columns, empty values and characters you can't see. It replaces the examples that showed one each, and the Text and encodings category.
- A new example, Reading an API response: rows inside an envelope, records keyed by ID, rows as arrays, GraphQL, .NET references, OpenAPI pointers and JSON-LD, each a block as the API returns it. It replaces the seven examples that showed one shape each.
- A code block of data in a markdown page resolves its own `$ref`s and unwraps GraphQL connections and .NET `$values`, as its file would.
- The Damaged data examples are now Messy data, with the problem child among them; the mixed bag and comment thread examples are gone.
- A CSV file of one column, such as a list of e-mails under its heading, shows as a table instead of as its text.
- A YAML, XML, log or TSV code block in a markdown file shows as its data, as the file would on its own.
- A date, ID or number in a narrow card wraps inside it instead of running out of the card.
- New example: an on-call rota, a three-row table to switch between rows and cards.
- The welcome page says where its text is in any layout.
- A table exported or copied as CSV or TSV keeps `-0` as the data has it.
- A screen reader names a table's search box and a column filter's search box.
- TRX and JTL test results, .resx resources and XLIFF translations open as XML by their name.
- An example shows its own file name in the header: a markdown example ends in `.md`, not `.markdown`.
- A masked email address, or a masked value with a link template, no longer links anywhere.
- A feed with one item, a test report with one test and other common XML files with one of something still show it as a table.
- Expand all opens 32 levels at most, so a deeply nested file no longer freezes the page.
- A file too complex to read shows as its text, saying in plain words why, instead of the parser's error.
- A big table's column menu opens at once instead of freezing the page for seconds.
- A search through a big file can be stopped, keeping the matches found so far.
- "not compared" in a comparison is readable in every theme.
- A workbook column formatted as a month and year shows as "Jan 2026", and a date column's menu offers the same.

## 2026-11-23

- A workbook's columns show as its author formatted them: money in its currency, percentages, dates, and headings as written.
- Excel workbooks open, a table per sheet, with an example in the library.

- The mark on a right-to-left override says the text beside it shows as written.
- Code in a line of markdown is in the text's colour, so it no longer looks like a link; top headings get a faint line under them.
- A field named `__proto__` shows like any other, in data, logs, hints and the schema Export writes.
- In the menu of ways to export, Up from the menu itself goes to the last choice, as in every other menu.
- Tables turn pages about three times as fast, and wide tables scroll sideways faster.
- Searching a large table finds every match in about a third less time.
- A table of a million rows no longer freezes the page for most of a second per column soon after it opens.
- Characters you can't see are marked in values, keys, headings, markdown and code: a zero-width space, a right-to-left override that turns `invoice_fdp.exe` round, a Cyrillic letter in `paypal.com`.
- Alt+R puts the keyboard on the line between the panes: the arrows along it resize them, and the arrows across it glide the pane you last clicked in to that side, round the window.

## 2026-11-22

- The home page shows your folders and files first, and Examples, Open folder and Open files… on a line of their own below them, which Select items leaves out.

- A table or a gallery takes the keyboard itself: Tab to it and the arrow keys move a cursor row or tile, with no need to turn on Select items.

- Arrow keys move through tables, trees and tiles as a file manager's do, and Left and Right move between a toolbar's buttons; a focused button among the folder's layout buttons shows its whole focus ring.

- A folder's layout buttons (Details, Tree, icon sizes) and New file and New folder sit at the start of its toolbar, in the same place in every layout; Rows, Cards and Code are gone there.

- Shift+F11 maximizes the view you last clicked (the document, a table or a code block) and restores it; maximizing and restoring ease in.

- A maximized markdown file is a column in the middle of the window, its tables lined up with its text.

- A log whose lines start with a clock time, as Vite and Gulp write them (`2:39:25 AM [vite] …`, `[14:02:11] …`), reads as rows of time, source and message.

- Serilog's compact JSON logs (`.clef`) read as log rows: each event's time, level, message filled in from its template, exception and trace IDs.

- A bank statement CSV with the account's details before its table reads as those details with the transactions under them. A new example, Bank statement, shows it.

- Two CSV exports joined into one file read as one table: the header written again is no row, and a warning names where the second part starts.

- Text reads as a number by one rule everywhere: `"0x1F"` or `" 12 "` is no price or coordinate, and a database decimal too large for a number shows as written.

- The `pinned` hint takes `"left"` or `"right"`; `true` and `false` are gone.

- A column heading's filter funnel takes a click anywhere in the 24-pixel square around it, as WCAG 2.2 asks of a button beside another, without the heading growing to make room.

- A date column's earliest or latest in the totals row no longer says its dates "aren't numbers and are left out": that note is for a sum or an average, the only totals that leave out what isn't an amount.

- Cards of a table that sits in a section card keep clear of the card's border, lined up with the table's toolbar.

- A maximized table or code block over a see-through card stays opaque: the app's header no longer shows through it.

- An OData Atom feed reads as a table of its records: each entry's properties are its columns, a relation it expanded holds its records, and the entry's address, type and version tag sit with OData's other fields, hidden to start with.

- In an OData v2 record (SAP Gateway, SharePoint), a decimal written as text (`"32.3800"`) is a number with its digits as written, an amount with its currency, and `"PT14H30M00S"` the time of day 14:30:00; an ID, a code or digits with no point stay as written.

- An OData Atom feed's properties read as their values: `<d:Freight m:type="Edm.Decimal">32.3800</d:Freight>` is 32.3800, not a section holding its type and text; `m:null="true"` is empty, `Edm.Time` the time of day it is, and a property typed as a string keeps its digits as written.

- A count written as a string past 2^53 (an Int64 as OData v2 sends one, `"9007199254740993"`) shows its own digits, not the nearest double's.

- A link too wide for its table column keeps its end, where a column of them differs: `services.odata.org/V2/…/Orders(10248)`, not the same `services.odata.org/V2/Northwind/North…` in every row.

- XML's headings leave the namespace prefix out: OData's `d:CustomerID` reads "Customer ID" and `dc:creator` "Creator", not "D Customer ID" and "Dc Creator"; where a field beside it has the same name without one (RSS's `link` and `atom:link`), the prefix stays.

- A table of OData records (SAP Gateway, SharePoint, Dynamics) starts with the fields OData adds beside the data hidden, still in the column menu: `__metadata`, links to related records it left out, `@odata.*`; the record's type stays when rows differ in it.

- A version tag an API sends (`etag`, `ETag`, `@odata.etag`, a weak `W/"…"` under any key) shows as written with a tooltip saying what it is and whether weak, instead of as a coloured chip, a shortened hash or a number to add up.

- A BMP image carried in the data shows as one, and so does a picture an Access database stored as an OLE object, as Northwind's employee photos come in its OData service and its SQL Server and PostgreSQL copies; an image's size no longer counts base64's padding.

- A date as old ASP.NET and OData v2 (SAP Gateway, SharePoint) write it, `"\/Date(1700000000000)\/"`, reads as a date and sorts by when it is; one at midnight UTC, as OData writes a day, shows that day.

- A candlestick chart draws a gridline at each price on its axis, and the line under the volume, as the other charts draw theirs.

- An integer past 2^53 reads as what its key names (a `timeUnixNano` as a moment, a `price_usd` as money), and stays exact under a hint's format, value names and multiplier, in a filter hint, in a JSONPath filter's results and in JSON written inside a string.

- Counts in the tiles' selection bar, the Chrome side panel, the web app's folder notices, its delete confirmation and its shared labels follow the number format the reader picked.
- GeoJSON, JSON5, HAR and Jupyter notebook files open from a dropped file, a folder and VS Code's menus like other data files, and the file picker offers them.
- A schema's `$ref` reads `%2F` as a separator and resolves one with a stray `%` instead of failing, as a `$ref` in data does, and a schema no longer finds a key the data lacks (`constructor`, `__proto__`).
- A folder dropped on the page leaves out what its `.gitignore` names and `.git`, as an opened folder does: other hidden folders such as `.vscode` are read.
- A path in a folder's table (a picture for a tile, a video) reads like one in an open file: `..`, a leading `/` and another letter case work.
- Graphs and treemaps with exactly 8 groups show 8 colours instead of 7 plus "Other", and a bar chart's overlay lines no longer reuse a series' colour or "Other".
- The structure view's find status says how many matches there are before one is selected, as the other views do, instead of "1 of N".
- Mermaid diagrams read labels the same way: character codes, line breaks and quotes work in pie, quadrant, XY and state diagrams too.
- Dismiss on the banner that says a schema was made keeps its size and underlines on hover, like the other banners' buttons.

- A decimal written with more digits than a number holds (an 18-decimal token amount, a `numeric(38,18)` export) keeps them: its tooltip shows them, a `decimals` hint shows them in the cell, the column's total adds them digit for digit, and copies and exports write them as written. In JSON, YAML and CSV alike; the number still sorts, filters and charts as before.
- A column's total adds its numbers as the decimals they're written as: 100,000 prices of two decimals come to exactly what they add up to, not a few billionths off, and amounts too small for nine decimals are no longer rounded to 0. Amounts written as text ("19.99"), which totals already counted, now count in the range filter, histogram, colour scale, treemap, grouped charts and list sums too; "Only this value" on an integer past 2^53 matches that value alone.
- An integer past 2^53 (a Snowflake ID, a token amount in its smallest unit) no longer breaks what meets it: a schema still checks the document holding one, Copy differences as JSON Patch and the command line's `report`, `select`, `search` and `diff --format patch` write it as written instead of failing, a column of them is offered to match rows by, and a bare token amount reads at its decimals.
- A field named as something every JavaScript object has (`constructor`, `toString`, `valueOf`) shows its own heading and values: a row without it has an empty cell, not `function Object() { [native code] }`, and a field whose name ends in such a word no longer stops its value from showing. The same goes for a code language, picture type, callout kind or label named that way.
- A number too large or too small to hold (`1e400`, `1e-400`) shows as written, in JSON, YAML, CSV and text alike, instead of as Infinity or 0; a YAML `!!timestamp` shows as the date it names instead of `{}`.
- A markdown file that would take more than two seconds to lay out shows as its text, with a note saying why, instead of freezing the page.
- A markdown file opens in about two thirds of the time, and in under half where its text is slow to read: it is read once for its view, its HTML and where its parts sit, not three times.
- A CSV file that doesn't read as a table opens as its text instead of being skipped, with a warning naming the first row that isn't as wide as the header, a click selecting it in the editor.
- A CSV file with a row or two wider than its header opens instead of being turned down, with a warning above the preview naming each such row's line and how many fields it has; a file with lines ended by a carriage return alone opens too.
- JSON in a text value opens up however short it is (`{"by":"support"}` reads as its field); only JSON that would show nothing opened up (`[]`, `{}`, `[""]`) stays as written.
- A CSV row with a stray quote shows as written, and the rows after it read as their own rows instead of one cell holding the rest of the file or everything up to the next quoted field; a warning above the preview names the line of each such quote, a click selecting it in the editor. A quote that still leaves the rest of the file in one cell, a file cut off inside a quoted field among them, gets a warning naming its line.

## 2026-11-21

- A Mermaid diagram's `accTitle` and `accDescr` name and describe it to a screen reader, in every kind of diagram drawn; a quadrant chart's dot names keep clear of the quarters' names, and one with no points yet names each quarter in its middle.
- Mermaid quadrant charts in markdown are drawn as the viewer's own quadrant chart, laid out as Mermaid lays them out: a square of four named quarters, each axis named by its ends, each point named beside it.
- A scatter can be a quadrant chart (`quadrants` on the `scatter` hint): split into four at the middle of the scale its values are on, the quarters named, each dot named beside it; the new Quadrant chart example sorts feature ideas by how useful and how cool they are.
- A table shown as a tree that sums a column draws as a treemap from its toolbar: each group a frame with its name and total around its own cells, a click opening it and a path above going back up; a folder's tree by size, for one.
- A folder's tree gives each folder's size and newest change on its line, and the whole folder's in the footer; sorted by size, folders rank beside files.
- In a table shown as a tree, each group's line totals its own rows under every column the table totals, and sorting by such a column ranks each level's groups by their totals beside its rows.
- Grouped tables chart as a treemap: every group a rectangle sized by its share, the biggest first, however many there are; a pie with too many groups offers it, and the new Treemap example shows a month's cloud bill by service.
- A table shown as a tree has Expand all and Collapse all in its toolbar, for the whole tree: its top level, a folder's own files, has no line to right-click.
- A right-click on a file or folder in a folder's table shows what can be done with it, each with an icon, and no longer the column's filters, sorts, totals and copies under them: those stay on the column's heading.
- A right-click on a folder's line in the tree opens its menu: open it as a table, new file or folder in it, rename, delete, copy its path, and expand or collapse everything below; a folder's row makes a file or folder in it too, and every file and folder copies its path.
- The installed web app is in the system's Open with for data files (JSON, YAML, CSV, XML, logs, Markdown and the rest) and sounds: the file opens in it as one picked does, kept on the home page, saved back to when edited.
- A folder whose subfolders couldn't be listed names the first three and counts the rest, rather than every path: a folder deleted while it was being listed no longer fills the screen.
- The cards-per-row box is a plain number, stepped with the arrow keys and no spin buttons; left empty, it is one.
- A markdown file's data block shows like any table at the top of a document: Rows, Cards and Code above it however few its rows, a base64 block's "decoded from" note at the end of that toolbar, and cards with one frame each, lined up with the toolbar, JSON written in a cell under its label.
- A table shown as code has the table's toolbar above it, not small buttons over its corner: Rows, Cards and Code, Copy, wrapping the lines and Maximize, always in sight.
- Cards and code are turned on from the table's toolbar only: the column chooser no longer has Show as cards, nor the column list Show as code.
- A table's toolbar switches it between rows, cards and code, with a box beside Cards for how many sit side by side; the same buttons above the code turn it back, as rows or as cards.
- Cards start right under the table's buttons and end at its edge: the space above the first and under the last is gone.
- Cards can sit side by side: a table's `cardsPerRow` hint lays up to that many on a line, fewer where the pane is too narrow, each card with its checkbox in its corner while picking.
- In cards, an object, list or table goes under its label, indented on a guide line as a nested section is, instead of squeezed into the column beside it.
- Tiles show a page at a time, as a table does, with the same page buttons where the hints or the display settings put them: a list of 100,000 shown as tiles opens in under half a second instead of freezing the page.
- A big file opened from the home page shows at once: it was first drawn with the home page's view, every row as a tile, which froze the page for 40 seconds at 100,000 rows.
- A folder's table can show what .gitignore leaves out (Ignored), a picture's dimensions, when and with what it was taken, and a song's artist, album and length: hidden at first, read only once shown and only for the files on show.
- A table with page buttons below it fits the pane with them: the buttons no longer push the pane into a scrollbar of its own.
- A folder's page buttons sit under its files only, in every view of it; a table's `pager` hint puts them above, below or both, whatever the display settings say.
- Open folder and Open files… start where you last picked a folder or files, each remembering its own place.
- A folder opens at once whatever its size, node_modules and all: it lists what it holds itself, a subfolder when you open it, and its tree every file below but .git and what .gitignore names, filling in as it goes; a subfolder's row no longer counts its files.
- A decoded value's badge (base64 JSON, JWT) shows the value as written when clicked, and hides it again: the raw link beside it is gone.
- The icon before a field's name says the kind of value it holds when you hover it: Date and time, Category, Amount of money.
- A field holding JSON as text, or JSON cut short, says so by the icon before its name instead of a badge over its value.
- Markdown text in a field has its own icon before the field's name, apart from plain text.
- An unsorted column's sort arrows show only while its heading is hovered or focused; the sorted column keeps its arrow.
- A column of objects sorts by what its cells show (a name, a title), tags by their text, and lists of items by how many, instead of by the objects' JSON text.
- The welcome page is a markdown file now: it explains the app in its text and shows it on the data in its code blocks.
- A `mask` hint reaches the data in a markdown file too: its code blocks, its tables and its front matter.
- A new example, Shaping a table: orders with nested customers and lines, the order number pinned, the customer's name and e-mail and the subtotal pulled up as columns, the e-mail masked, and what each export keeps.
- A new example, Charts: a table grouped into bars, columns over time and a scatter, step by step; the welcome page leaves its chart to it.
- Scatter from a column's menu leaves ID columns out: an amount plots against the next amount, and an ID offers no scatter.
- A markdown file's code block of data is named on its fence (` ```csv #sales `) and its hints reach it by that name, `$.blocks.sales`, wherever the text moves it; Save to hints writes the name, and no longer writes one block's sort or filter for every block.
- The outline of a markdown file lists its title too, first: a click on it goes back to the top, and it is marked while you read the text before the first section.
- The outline beside a markdown page has no caption over it: the headings alone. A button in the document's corner hides it or shows it again, and the corner's buttons stay in sight as the document scrolls.
- A click on a heading in the outline scrolls the document's own box, and no longer the page around it, where a page's header could cover the heading.
- A document filling the window keeps the colour it sat on (an embed's box, a panel) instead of the viewer's page colour.
- A new example, What tools get wrong: the values a spreadsheet rewrites when it opens a CSV (ZIP codes, long IDs, gene names, versions, formulas), a table per kind of damage, read here as written, with what Excel does to each. It replaces the What spreadsheets change example, and the landing page shows it.
- A new example, Songs and notes: the spoken song with its lyrics and the four-chord MIDI tune in one markdown page, each with what to try.
- A value missing from one side of a comparison (a translation one language lacks) shows as a tinted cell with an icon instead of a "missing" badge, which sat off the line.
- The Orders with nested objects example has no notes column: mostly empty lists that only made the table wider.
- A new theme, Raw: black on white, square, rules in the ink, links blue and underlined, a hard shadow under buttons. It replaces Outline, which changed little.
- Opening your files says which folder it is listing and how far it has got, and after a few seconds offers Skip; each remembered folder joins the home page as soon as it is listed.
- A table's column headings have a faint divider at each edge where a drag resizes the column, so the grip can be found before it's hovered.
- Tiles (the home page, a folder's icons) draw their own icons: a light fill in each kind's colour under its outline, folders amber with their tab behind, a file's corner folded and a mark for what it holds.
- Scrollbars are thin, without arrows, and show only on the box under the pointer or with the keyboard in it; a code block fades out at the side with more to scroll to.
- The Raw theme reaches the app's own buttons too, frames only a document's top sections, keeps a table inside a section from doubling its edge and a pinned column's edge faint, and in dark mode draws its rules and shadows in grey under a softer white.

## 2026-11-20

- JSON cut short is marked with a wavy line where it broke off, on its badge, its chip in a table and the value the cut fell in, in place of a warning triangle.
- A markdown file's block of base64 that an export's length limit cut off shows as the JSON or CSV it decodes to, as far as it goes.
- **Show as code** is under the column list of a table's columns button too, not only in the right-click menu.
- A markdown file's block of base64 alone shows as the JSON or CSV it decodes to, saying so.
- A CSV export cut off inside its last quoted cell shows that cell as the text it holds, its quotes no longer doubled, so JSON in it reads as JSON, cut short.
- A markdown file's fenced blocks of JSON and CSV show as the data they hold, a CSV as a table.
- A theme is a few colours: the page, the text, the accent and, if it wants, what good, bad, a warning and a note look like; every other colour is mixed from them, in light and dark. The built-in themes are rewritten this way, and a value's chip with no meaning of its own takes the theme's colours too.
- The status bar's search names what it searches and, beside a folder's table, searches the pane last clicked: the folder or the file clicked beside it, which has no search of its own.
- Shift-clicking to pick items up to one no longer selects their text, so the browser's Copy menu stays away.
- Tables, folders and tiles call what they hold items, not rows: Select items, Items per page, Search items, 1,200 items.
- A grouped table's group headings are a 24-pixel target to click, its rows as tall as before.
- A file or folder is renamed in place, its name a field with the part before the extension picked, and deleting asks in the app's own dialog.
- Opening a home page tile whose folder isn't there says so in a warning note that goes by itself, not a banner that stays.
- A note at the bottom of the window is in the colours of what it says: a warning amber, a failure red, as a banner of it is.
- A home page tile whose folder isn't there, can't be read or needs a click shows it as a small icon with the reason on hover, its name left as it is.
- Beside a folder the layout menu offers only what can show: the folder's pane is its preview, the other the clicked file or nothing.
- Tiles are picked as a table's rows are: Select items over a folder's icons or the home page, arrows and Space, then act on the picked ones.
- Several files picked in a folder's table (Select items) are duplicated or deleted at once, asked about once; picked home page tiles are forgotten together.
- A folder's files take a file manager's keys: Enter opens, Shift+Enter the other way, F2 renames, Delete deletes, Backspace goes up; the menu names each key.
- A folder holding one file shows it as a row of its table, with its menu, not as that file's details.
- A folder's table is never data in the editor, and keeps how you sorted, grouped and arranged it, per folder, in this browser.
- Duplicating a big file in a folder (a film) copies it without first reading all of it into the page.
- An opened folder's table follows what another program changed in it, listed again when you come back to the page.
- New file… and New folder… under an opened folder's table make one there, asking its name.
- A home page tile says when its folder or file needs a click to reconnect, isn't there or can't be read.
- A folder's table says what it leaves out: subfolders the system refused, files past the first 1,000, folders more than 4 levels down.
- Beside a folder the second pane shows the last file clicked, even when an earlier one took longer to read, and stays closed once closed.
- Two opened folders of the same name are two tiles on the home page, each opening its own files; a folder called Examples opens itself.
- What opens clears what the document before it left: no "Skipped …" about earlier files, and a handed-over response is not named after them.
- A YAML key written as null is found where the document has it.
- The outline writes NaN and Infinity as they are, where it wrote null, and the search finds a negative zero as `-0`.

## 2026-11-19

- Beside a folder the second pane shows the file you click, saying so until you do, instead of the folder listing's JSON in the editor.

- A text file (.txt, .nfo, LICENSE…) shows its text rather than an error about JSON; it opens as data only when it plainly is JSON, a log or CSV.

- Open on a file shown beside a folder opens it, rather than closing the pane, and a video shown there plays from its folder.

- A video's own WebM file plays as video, not as a song.

- Clicking a remembered folder or file whose drive is unplugged, or that was moved or deleted, says so in a banner instead of doing nothing.

- A video's subtitles inside the file (SRT, ASS and WebVTT in MKV, timed text in MP4) are in the player's captions menu, each read from the file when picked; a forced track shows on its own.

- A video file (MKV, WebM, MP4, MOV) plays in the preview, streamed from the file, above its length, size, codecs and subtitle tracks; a note says when the browser can't play it.

- A video in a folder (MKV, MP4, MOV, AVI…) shows in its list without a link, rather than opening as text and failing as JSON.

- Ogg Vorbis, Opus and M4A songs show their title, artist, album, track, cover and lyrics from their tags, as MP3 and FLAC songs do, in a playlist too when an M4A keeps its tags at the end of a long file.
- **Text size** in the display settings makes everything in the preview larger or smaller, its tables and charts too, still lined up; in VS Code it scales the editor's font size.
- A playlist in a markdown page shows its song and its list of songs in step at any width, instead of squeezing the song into a sliver beside the list, and without the page's list numbers. Where there's no room beside the song, the list comes first, the song playing under it, and a long album scrolls in its own box that keeps the song playing in view. A playlist has play, pause and the song before and after over its list, and a song without a cover shows a note in its place. A song's waveform comes back at once when the page is drawn again as you edit, rather than reading the whole song again.
- A ` ```music ` block can name a visualizer of your own, a shader in Shadertoy's terms (`.frag`), as one more picture over its song. The **Claude md with a soundtrack** example has one.
- Searching a markdown file finds each table cell once, where it shows: matches in how the file keeps a table (its cells again as markdown, a block's kind) are gone, and every match listed opens where it is.
- In VS Code, a markdown file shows as its page only, with no Outline or Structure to pick, and its folded contents and the search and settings buttons share one line that stays at the top. The preview's top line stays at the top for every file, and the preview takes VS Code's editor background instead of a shade darker.

## 2026-11-18

- A markdown file reads as a page: more room between lines and paragraphs, and headings sized to break it into sections. A margin beside it where there's room, as in VS Code's own preview. Markdown in a table cell or a field stays compact.
- The VS Code preview reads in VS Code's own font, your editor's font for code, at your editor's font size, and its display settings no longer offer fonts. Its stylesheet is a quarter of the size, without the bundled fonts.
- A new **Audio** example, **Claude md with a soundtrack**: an agent's instructions with a song to learn them by, its lyrics shown in full and sung word by word.
- A ` ```music ` block in markdown plays the songs it lists from the opened folder: one with its cover, waveform and the lyric line being sung in the text, several as a playlist. A `.lrc` it lists shows in full under its song. Songs play on while you edit the markdown. Links in it aren't played.
- A playlist plays on while you open other files: a small player in the status bar shows the song, its time and the lyric line being sung where there's room, with play, pause, the song before and after, and stop. Your keyboard's media keys work too.
- Songs or pictures opened together (an album, a gallery) show as the preview alone: no editor and no layout picker, as their text is made from the files' tags and editing it changed nothing in them. The next document brings your panes back.
- A table cell's text shows the hand and opens on a click only when its two lines hide some of it.
- A playlist shows the playing song's cover large over its list, and its **Check the songs' quality** button is small, under the list; a song's **Check quality** sits at its right edge.
- The logo under an exported page centres on its text instead of sitting below it.
- **Export PDF** shows the page in the print preview again, instead of a blank sheet and an error after it closes.
- A printed or exported PDF starts with the file's name and "Exported from Arbitrary UI", numbers its pages instead of printing the page's address, and no longer leaves a section's title or an empty toolbar's space at the foot of a sheet.
- The outline's and a markdown file's contents' chevrons centre on their text's capitals, and an open branch of the outline turns its chevron down.
- A filter's checkboxes centre on their values' capitals instead of sitting above them.
- The display settings' **Theme** dropdown lists the themes without a "Built in" heading unless you have themes of your own, and the choice the keys are on is tinted without a dark ring around it.
- The display settings' checkboxes are shorter: **Load media from URLs in opened files** and **Auto-save layout changes to hints**.
- A checkbox beside a label sits by the label's first line, centred on its capitals, instead of between its lines when the label wraps.
- A group's chevron, the warning in a JSON string's badge, the filter's "unique" tick and the logo under the document centre on their text's capitals; the "JSON string" label follows the page's font size.
- In markdown, a task's checkbox and a callout's icon and chevron centre on their text's capitals; the checkbox follows the text's size.
- A section's chevron, a cell's opener chevron and the warning on a damaged or cut-short value centre on their text's capitals in every theme and font.
- A table's heading icons centre on the heading in every theme and font, and a list of chips in a cell sits on its row's line instead of above it.
- A field's icon, a yes/no mark and a chip centre on the label's capitals in every theme, with the system's fonts and at any font size; badges such as "not found" take the chips' pill shape, and rows with an ID or `null` are no longer taller than the rest.
- A list that mixes yes/no values with others (`[true, "left", "right", false]`) shows them as written, `true` and `false`, instead of as a tick and a cross.
- Chips, field icons and yes/no marks share one size and centre on one line: a chip no longer makes its row taller, and a field's icon follows its label's size.
- A card's chips wrap within the card instead of running past its edge, and a yes/no mark sits level with the words beside it.
- The Hints schema example shows each option's values as well as the list explaining them.
- A small table that hides columns shows its column chooser, with how many it hides, instead of leaving them unmentioned.
- An object whose every field the hints hide says so when opened, instead of opening to nothing.
- Code inside a line of markdown text is set off in the theme's accent colour, a darker shade in light mode and a lighter one in dark, so it reads apart from the words around it.
- Themes restyle code inside a line of markdown text with `--color-code-background` and `--color-code`, apart from code blocks.
- **Reference** beside the Hints tab shows what the option under the cursor does, each of its values explained and the one you wrote in bold; elsewhere it lists every option.
- The Hints schema example reads as a reference: each option a card with its description set as markdown, its values listed with what each does.
- Cards are one hint on the table, `"cards": true`: Save to hints writes that instead of a `detail` for every column.
- The hints editor explains each value of an option on its own as you pick it or hover it ("code" says what "code" does, not every view), with names and examples set as code.
- A structure shown as JSON (`"view": "json"`) is coloured and has a Copy button, as code blocks in markdown do.
- A table shows as the file writes it, from **Show as code** in its right-click menu: comments and spacing kept, a markdown table as its pipes, coloured, with Copy; **Show as table** turns it back, and **Save to hints** keeps it (`"view": "code"`).
- A chart's values downloaded as CSV open in Excel with their accents intact, written as the table's CSV is: marked as UTF-8, each line ending in a line break.
- The web app's file search and the browser extension's URL filter find words without their accents, as the document's search does: "zofie" finds "Žofie".
- A file that fails to read with something other than an error says what it said, instead of "undefined": in the preview, the web app's editor and reread notice, and the browser extension's list.
- A table cell's .NET reference to a list counts its items in the reader's number format.
- A scatter chart of a table with very many rows (300,000) draws instead of failing.
- Counts in a total's note on left-out values, in the structure and in the outline's find follow the reader's number format.
- Mermaid flowcharts and sequence diagrams read the same character codes in their text: #semi;, #amp;, #lt;, #gt;, #nbsp; and #quot; show as the characters they name in both.
- The command line's export reads the select hint as the app does: a blank one selects nothing, and a markdown file exports whole instead of failing.
- The VS Code preview and comparisons read a data file saved as UTF-16 or in an older single-byte encoding, as the web app and command line do.
- A latitude or longitude beside a partner that isn't a number no longer links to a map.
- An opened picture file shows its picture large, fitted to the pane, above its details.
- Cards and an object's fields show a small icon before each label for the kind of value it holds.
- Right-clicking a table inside a row's detail or a card opens only that table's menu.
- The column chooser shows each column as a column or below its row, and a button beside **Show all columns** turns the table into cards.
- A folder of pictures opens as a gallery: thumbnails by name or date taken, one large with its details, and a table of them that filters the thumbnails.
- The VS Code preview's top line holds the document's search beside Show as and the display settings, one height, and the preview no longer keeps a corner for it.
- The web app's address names the layout, what each pane shows and a file in a remembered folder, so a copied link opens the same view.
- A folder dropped on the web app opens as Open folder opens it, listed and saving back; a dropped file saves back like one from Open files…
- The web app opens with the preview on top, taking two thirds of the height, and the editor under it.
- In the display settings, the choice between light and dark is called **Light or dark** (in Ukrainian **Режим**), no longer **Theme** right above **Themes**.
- A Mermaid XY chart whose values don't all fit its y range ignores the range and draws on its usual scale, from zero to the highest value, instead of cutting bars and lines at the plot's edge; a range every value fits is still the scale.
- `arbitrary-ui select` and `search` name each match in a markdown file by the headings it sits under, as a `section` field beside its path (`"section": "[3.4.2] - 2026-11-11 › Fixed"`); the path stays as it was, so one from `search` still goes straight into `select`.
- On a markdown file the Outline (the web app's pane, VS Code's **Show as → Outline**) lists its headings, not the parts it is read into, and places in it are named by the headings they sit under: search's matches ("10:49:37 · clone test ticket 1879 locally › SQL" for "Blocks › #51 › Text") and the web app's header, where the cursor is (the path stays in its tooltip and is what a click copies).
- An exported markdown file shows as its page, its text rendered, its tables, headings and outline as the app shows them, where it showed the parts it is read into (`blocks`, `text`) as data.
- A markdown file with three headings or more has an outline of them, part of the page: **On this page** beside the text where there's room (closed from its own heading), **Contents** to open above it where there isn't. It marks the section you're reading as you scroll, goes to a heading on a click, and in a long file filters the headings by their words: a query log's 58 entries, a changelog's versions.
- The document's own buttons (fill the window, and the search where the preview has its own) sit in its top corner, 24px with room around the icon, in a gutter of their own beside the content, shown while the pointer is on the document, instead of taking a line above it: the document starts at the top.
- A Mermaid XY chart in markdown draws as one chart: its lines over its bars on one scale, several bar series side by side, the axis titles along the axes and the y range as the scale; unquoted text keeps its spaces (`title Orders per month`).
- A file's CSS loads nothing from the web until you turn on **Load images and sounds from the web**: a background or font it names on another site waits for that setting, the rest of the CSS applies at once, and images by a relative path or `data:` show as before.
- The web app's sidebar starts with its Themes folded, as a theme is picked in the display settings too; once you open them, they stay open on your next visit.
- The VS Code preview has the display settings: rows per page, where the page buttons go, fonts, number and date format, time zone, relative dates and headings as written in the data, kept for every preview and after VS Code restarts; light or dark, the language and the theme stay VS Code's.
- In VS Code, **Make JSON Schema from the Data with Arbitrary UI** (Command Palette, or the preview's **…** menu) writes `orders.schema.json` beside the data, as `arbitrary-ui infer-schema` does, and opens it; it asks before replacing one, names the values it left out as likely mistakes, and the preview, still on the data, flags them.
- Mermaid XY charts in markdown show as the viewer's own bar and line charts: a ` ```mermaid ` block with `xychart-beta` or `xychart` draws its bars as columns (across with `horizontal`) and its lines together in one chart, with the viewer's colours, tooltips and right-click menu, which copies or downloads it as a picture or CSV and shows the code.
- `arbitrary-ui select <file> <jsonpath>` prints what the query finds, and `arbitrary-ui search <file> <text>` every key and value the app's search finds, as JSON or one a line: each with its path as the app writes it and the line of the file it's on, from JSON, YAML, CSV, XML, logs and markdown alike.
- Export makes a JSON Schema from the data, as `arbitrary-ui infer-schema` does: **JSON Schema of this data** writes `orders.schema.json` beside a file opened from disk, where the page checks the data against it at once (it asks before replacing a schema the data has), or downloads it; a bar lists the values it left out as likely mistakes, each a click from its place in the editor.
- The browser extension's side panel and DevTools tab show a response in the theme you pick: their display settings list the built-in themes, **Colour-blind safe** among them, as the web app's now do too, and the next panel opens in the one you picked.
- The VS Code preview shows the document as an outline or as its structure too, picked under **Show as** on its top line as in the browser extension's panel; the outline follows the cursor and Alt+click selects in the editor, and the next preview opens the way you last picked.
- A code block with a line wider than itself can wrap its lines or fill the window: two buttons over its corner while the pointer is on it, in markdown and in code or JSON in a value, wrap the lines (a SQL query or base64 with no spaces too, up to most of the window's height, then it scrolls inside) or show the block over the window until Esc.
- A link or image in markdown finds its file in any letter case, alike in the web app and VS Code on every disk: `SETUP.md` opens `setup.md`, and where `README.md` and `readme.md` both match, the link opens neither and names each for you to pick.
- A link in markdown to a heading in another file opens that file at the heading, in the web app and VS Code; a link that can't open says why under it (the file isn't in the opened folder, lies outside it, or is a folder) and offers to create a missing file, in place of a blank tab or nothing at all.
- In VS Code, a link in markdown to another file opens it: markdown and data in Arbitrary UI's preview, an image in VS Code's image viewer, anything else in VS Code's editor for it.
- A number in a CSV or markdown table keeps the decimals it was written with: a column of `1004.40` and `148.00` reads 1,004.40 and 148.00, its totals and chart labels too, not 1,004.4 and 148; a `decimals` hint now applies to counts as well.
- A table heading a person wrote shows as written: "Value (CZK)" in a markdown table or a CSV header stays "Value (CZK)", not "Value (czk)", and a key with a word in capitals keeps them (`priceCZK` reads "Price CZK").
- In VS Code, images and sounds on the web load when you agree, as in the web app: markdown offers to show its images, a sound asks before it plays, and **Always load from the web** turns on the `arbitraryUi.loadWebMedia` setting, so every preview loads them without asking.
- Markdown with images from the web says how many it holds and offers to show them, on that page or always; until then a badge inside a link shows its alt text in that link, so a click goes where the author meant, not to the image.
- Markdown shows its images from the opened folder, in the web app and VS Code: beside the file, below it, up with `../` or from the folder's root with `/`, as GitHub reads them, names with spaces and HTML `<img>` and `<picture>` included; one that isn't there shows its alt text and says it's missing, and the page no longer asks the app's own address for them.

## 2026-11-17

- A markdown example with a table of 72 stock movements, to sort, filter, total and chart.
- In VS Code, markdown files open with Arbitrary UI from **Open With…**, beside VS Code's own preview, and the extension's menu items say Arbitrary UI, so they're told apart from VS Code's own.
- Column sums and averages count prices written as digits in a string ("19.99"), and say in their tooltip how many values weren't numbers; a bar chart leaves those values out and says so, instead of drawing them as 0.
- The command line stops with exit code 1 on a hints file beside the data that isn't JSON, as it says it does, and `diff` reads UTF-16 and Windows-1250 files in their own encoding.
- A song's quality check that couldn't run says why: it couldn't be read, the check stopped, or it's a link on the web, which isn't checked; in a playlist, a song too long to check says so too.
- An image or sound beside the data that's there but couldn't be read says why, instead of claiming it isn't in the opened folder.
- The browser extension's side panel lists a response over 20 MB, or one the page read as bytes, as not captured with why, and says when the page itself is a file too large to read, instead of showing nothing.
- A file whose remembered hints, CSS or labels were deleted opens without them, naming what was left out, and renaming or deleting in a folder changed outside the app says why it couldn't and shows what's there now.
- In VS Code, a previewed file that's deleted, renamed or locked says the preview isn't up to date, and a compared file that can't be read is left out and named, not compared as empty.
- What's wrong in a file beside the data is said wherever it's read: a labels file in another language, a schema that isn't JSON or a file its references reach, in the web app, VS Code and comparisons, not only on the command line.
- A remembered folder that's gone or refused shows with Reconnect and why, and the others still list, instead of the whole sidebar coming up empty; a subfolder the system won't list is named and left out, and a file gone from a comparison or playlist is skipped with why while the rest open.
- An action that fails says so wherever the viewer runs, in VS Code, the browser extension and exported pages too: saving a setting, opening a file from the preview, downloading a chart's picture, a playlist's quality check.
- When something you did fails and nothing else says so, a message at the bottom of the window says what went wrong, instead of the click doing nothing.
- A document whose schema couldn't be checked says so above it, with why, instead of looking as if nothing breaks the schema; the command line warns the same.
- The display settings pick how many rows a table's page starts with, and whether its page buttons sit above the table, below it, or both.
- A CSV column of dates written as digits (`15.03.2024`, `15. 3. 2024 14:30`, `15/03/2024`) reads as dates: it sorts, groups and filters as one.
- A zero duration reads in its data's unit: 0 h, not 0 µs.
- Box plots can be copied or downloaded as a picture too.
- Bar and column charts can be copied or downloaded as a picture too.
- A candle chart's price axis reads in round amounts in the prices' format, and hovering a candle shows its day.
- A candlestick example: a stock's trading days drawn as candles over their volume.
- The lists of dropdowns open as rounded panels with rounded choices and the chosen one accented, in Chrome and Edge.
- Line, pie, scatter, histogram, candlestick and heatmap charts can be copied or downloaded as a picture, with their title and legend.
- Every chart's right-click menu copies or downloads the values it shows as CSV.
- A network chart can be laid out in layers, and copied or downloaded as an image.
- The status bar shows the version, and **What's new** lists what changed, with a dot while there are changes you haven't seen.
- Mermaid pie charts in markdown show as the viewer's own pie chart.
- A pie chart's right-click menu puts its slices largest first or copies them as CSV.
- Dates read in the Gregorian calendar in every locale: Thai month labels say 2024, not 2567.
- A short Japanese or Korean file opens in the encoding its reader's files use when the detector can't tell.

## 2026-11-16

- Mermaid flowcharts, sequence diagrams and state diagrams in markdown are drawn, in the viewer's own colours.
- Formulas in markdown draw as formulas: `$x^2$`, `$$…$$` and math blocks.
- Markdown shows callouts (GitHub's alerts, Obsidian's, `:::` blocks, MkDocs' `!!!`), footnotes, task lists, struck-out text and the HTML a README may hold.
- A markdown link opens its file in the app, and a `#heading` scrolls there.
- Code blocks in markdown and queries in strings are coloured by their language.
- JSON cut short shows closed up, with a warning on it and on the value the cut fell in.
- Base64 JSON, wrapped into lines or cut short, shows decoded.
- The search moves to a status bar along the bottom, its matches in a panel just above.
- Switching between two large files no longer freezes the page for seconds.
- New example categories: Markdown, and Damaged data.

## 2026-11-15

- A table of OHLC bars opens as a candlestick chart with its volume.
- Picture files open as the picture with what their file says: size, camera, exposure, when, where.
- A song can be checked for the quality it claims, and a playlist all at once.
- Numbers and dates can be Chinese while the UI's words stay English; Chinese names sort by pinyin.
- Durations, sizes, bitrates, money, percentages and basis points read their unit only when the data states it; what can't be read shows as written.
- Nested fields open in the column menu like an accordion, and a field can be pulled up as a column or below the rows.
- A `linkTemplate` hint makes a value a link to the site its author chose.
- Exported pages are 0.5 MB smaller.

## 2026-11-14

- Hints are saved with Always save: table changes then go into every file.
- A value that fails to show costs its own place, not the page.
- A link keeps its `#fragment`.
- A maximized table keeps its width and sits in the middle of the window.

## 2026-11-13

- The site opens on a landing page, the app at `/app`; `/business` is for companies buying a license.
- One search box in the header finds across the preview, the outline and the structure, and can match field names.
- The whole document fills the window from a button at its top corner.

## 2026-11-12

- A link opens an example: `?example=csv-export`.
- Examples read in Czech, Slovak or Ukrainian, and keep what you change in their tables.
- Selecting rows, the table is the grid a screen reader hears.

## 2026-11-11

- `<arbitrary-ui>` shows a document in anyone's page: one script, one tag.
- A pane can show the structure: one box per kind of object, with a search and a minimap.
- The browser extension asks for no site at install, and captures XML responses too.
- Export offers a PDF, the files of a comparison zipped, and the data with its added columns.
- `arbitrary-ui infer-schema <file>` writes a JSON Schema of the data.
