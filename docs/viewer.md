# The viewer

This is what every part of Arbitrary UI shows the same way. The web app, the VS Code preview, the browser extension, an exported page and the `<arbitrary-ui>` tag all use this one viewer. What each part adds around it is in that part's own doc ([README](../README.md#the-parts)).

## What it reads

JSON, YAML, TOML, XML, CSV and TSV, logs, markdown, Excel workbooks, Parquet, and sound, image and video files. PDFs show in the browser's own PDF viewer, with a link that opens them in a new tab, everywhere but VS Code, which shows them in its own preview.

- **YAML is known by the file's name** (`.yaml`, `.yml`) or a `%YAML` line, and pasted without either it shows as text. **TOML** by its name (`.toml`), or without one when it has a table (`[lints]`) or a value running over lines: flat `key = value` lines stay text, as an `.env` file or prose would.
- **YAML merge keys** (`<<: *base`) are applied, as most tools read them. Alt+click on a merged field lands where its anchor writes it.
- **Comments in YAML and TOML** show as notes on their keys ([reading-formats.md](reading-formats.md)).
- **Words for no value** in a CSV, such as `NULL` and `NA`, are a display setting ([reading-formats.md](reading-formats.md#csv)).
- **Numeric levels in a JSON log**, as pino writes them, show by their names, such as `error` for `50`. The numbers stay as written ([reading-formats.md](reading-formats.md#levels-in-a-json-log)).
- **Serilog's compact logs** show each message filled in, and their `@` fields under readable names. The fields stay as written ([reading-formats.md](reading-formats.md#serilogs-compact-logs)).
- **Test results** (JUnit, Jest, Vitest, CTRF, TRX) read as a test report: the run's counts, then every test, failures first with their message, then the slowest ([reading-formats.md](reading-formats.md#test-results)).
- **Times in a trace** count microseconds, as its format says: a `ts` shows as the time since the trace began, not as a date ([reading-formats.md](reading-formats.md#units-a-format-states)).
- **A Parquet file over 100,000 rows** opens with its first rows. **Read all** reads the rest.

A file that other tools break on still opens, with a warning that names the line. A key written twice shows its last value, marked. A file too complex to read shows as its text and says why. A file that can't be read as its format, such as a damaged workbook or a truncated video, opens as its name, size and format and what is wrong with it. So does an Office or OpenDocument file no reader here takes, such as an `.xls` workbook or a `.docx`: it says it isn't read, rather than showing its bytes as text.

When options come from more than one aui file, such as a folder's `aui.json` and the data's own, a note above the document names each file ([aui-file.md](aui-file.md#options-for-a-whole-folder)).

## Markdown

- **The page reads in a column** of a readable width, in the middle, its tables and charts too: a table wider than the column scrolls sideways in it. **Page width** in the display settings runs it across the whole page instead, where wide tables have the room.
- **A diagram too wide for the column to read** shows in a pane at a size its text can be read, with a small map of where you are. Drag it to move it; Ctrl+wheel or a pinch zooms it, and the plain wheel scrolls the page. With the pane focused, the arrows move it, + and - zoom, and 0 fits it again.
- **A code block in a data format** shows as that data.
- **A diff in a code block** (` ```diff `) shows without the indentation all its lines share after their `+`, `-` or space, as when it was copied from inside a function. Selecting and copying it gives the text as shown.
- **A link titled `embed`** on a line of its own, such as `[Timings](timings.csv "embed")`, shows that file in its place, as it shows opened alone: with the aui file, JSON Schema and CSS beside it. The schema names its fields and flags the values it refuses; the CSS restyles that file alone. A Parquet file or a workbook shows as it does opened alone, a big Parquet file as its first rows. A file over 10 MB, or a workbook over 3 MB, stays a link.
  - The file must be beside the document or below it, and up to 10 MB. It must be data or markdown the page reads as text: a Parquet file or a workbook stays a link that says it can't show here.
  - An embedded markdown file reads as a section: its headings sit under the heading above the link, and the outline lists them.
  - Where the file can't be read, such as in the browser extension, the link stays and says why. An exported page carries the file, so it shows there too.
- **Links between notes**, as Obsidian writes them: `[[Shelf plan]]`, `[[Shelf plan#Zone C|the plan]]`, `![[floor.png|300]]`. `![[stock.csv]]` on a line of its own embeds the file, and `![[Shelf plan#Zone C]]` the whole note, not only that section. A note is found beside the note or by its path, not anywhere in the vault.
- **A long file gets an outline** of its headings: a rail at the text's end, with a dash where each top-level heading sits in the file and the section you read marked. Point at it and it lists every heading, each level indented, the one nearest the pointer in the list's middle; a click goes to that heading. A tap or a key opens the list. Once they don't fit, a box over them filters them by their words. A table of contents marker on its own line (`[[_TOC_]]`, `[TOC]`, `[[toc]]`) lists them in place.

## While the text changes

- Text that doesn't read, such as JSON half typed, leaves the last document that read up, faded, with why above it. That lasts until another file opens: a new file that doesn't read shows nothing of the one before.
- JSON that came wrapped, such as behind a `)]}'` guard or in HTTP chunks, shows with a line saying how it was wrapped. A value per line gets that line only where the file's name doesn't say so: a `.jsonl`, `.ndjson` or `.log` file needs none.
- What the file states about how it shows, such as a workbook's number formats, sits under the text's own comments, which sit under the schema's options and yours.
- **Save view** writes what you changed by clicking into the aui file. While the aui file isn't JSON, Save view is off and nothing saves at once.
- A control that takes back what it did gives the aui file's own value again: **Table** after **Show as code** shows the graph the file sets. One that says it clears something (**None**, **Clear**, **Don't convert**) takes the file's value off too.
- What you change by clicking stays with the document until you save it, discard it or open another document. It stays while the text changes, and in a table opened in a row after you close the row. A change there applies to every row's table, as Save view writes it.
- The outline shows numbers as written in the text, such as `1.50`.

## How values read

Values show as what they are, such as money, dates and statuses.

- **Units from the name**: a number whose name ends in a unit, such as `distance_km`, shows that unit after it. **Auto** in the column's **Format** says the unit came from the name.
- **Codes written in digits**, such as an HTTP status, are categories. They are counted, never summed.
- **Encoded data**, such as JSON in a string, base64 or tokens, is decoded.
- **References** to another file in the opened folder open that file.
- **External links stay links.** A URL stays unread, and nothing is fetched.

Characters you can't see or tell apart are marked in values, keys, headings, markdown and code.

- **What gets marked**: invisible characters, characters that turn the text's direction, unusual spaces, control characters, and a Cyrillic or Greek letter inside a Latin word.
- **Copying** still copies the text as written.

Text written right to left, such as Arabic or Hebrew, reads in its own direction, whatever the language of the page.

- **In markdown**, each block runs the way its text does. Code stays left to right.
- **Charts** still lay out their labels left to right.

## Showing one part

**Show only this**, in the menu of a nested object or list, shows that part of the document alone: from a table cell, an outline line, or a box of the structure that stands for one place.

- **A path above it**, such as `$ › data › search › nodes`, says which part shows. Each step widens the view to it, and `$` shows the whole document.
- **It is the `select` option**, set from the view ([aui-file.md](aui-file.md)). **Save view** writes it into the aui file. A `select` the aui file sets shows the same path, when it names one place.
- **Search covers the part shown**, and marks what it finds there.
- **Markdown** has no such part: `select` doesn't reach it.

## Tables

A list of objects becomes a table you can sort, filter, search, group, total and chart. You can:

- pin, resize, hide and reorder columns, from the side panel beside the table (below it where the window is narrow)
- show nested fields as columns
- add a column worked out by a formula
- show items as cards or as the file's own text

A link shows its whole address, less the `https://` and the query, as wide as the other columns leave room for. Only a column too narrow for it cuts it, keeping its last segment (`…/Orders(10248)`).

A cell that holds a list or a nested object shows its count or title behind a chevron, such as `› [ 3 items ]`. A click opens it in a row below, and the chevron turns down. A grouped table's groups open their items the same way. Cards show these values in full. A value nested deeper than 32 levels waits behind a button with the same chevron.

Among cards, a column's settings offer **Show label**. Off, the column's value takes the room of its name, so a name or title column reads as the card's heading. **Save view** writes it as the aui file's `"labelHidden": true` ([aui-file.md](aui-file.md#what-a-field-is-called-and-whether-it-shows)).

- **New column** in the column right-click menu lists what the column can add. That is its nested fields, and formulas to start from, such as a date's year.
- **Formulas** in the toolbar opens the formula row under the column names. When the table has no computed column, it starts a new one.
- **To edit a formula**, click the mark on a computed column's heading, **Edit the formula…** in its menu, or a chip. Each opens the row on that column.

The row shows one column as `name = formula`:

- The formula suggests the table's fields and the functions that fit as you type, and says what's wrong, with a fix where it knows one.
- Enter or leaving a field keeps it; Esc puts back what was there.
- Esc with nothing to put back closes the row.

A formula that can't run keeps an empty column, marked on its name, so you can fix it in place. What went wrong with a formula also shows as a chip above the table, which puts the cursor into it. **Save view** writes the formulas as the aui file's `compute` option ([aui-file.md](aui-file.md#tables)).

A formula named as a column the data already has adds no column: the data's values show. Its chip above the table offers what the formula does instead.

- **Check the column against the formula** keeps the formula as the aui file's `check` option.
- **Show the formula, hide the column** gives the formula's column a name of its own.
- **Remove the formula** leaves the column as it was.

A checked column flags each cell that holds something else than its formula gives, and the cell's tooltip says what the formula gives.

- **A formula that gives true or false** is a condition instead: the cell is flagged where the item doesn't meet it, and the tooltip shows the formula.
- **An empty cell** shows what the formula gives, in italics. Under a condition it stays empty, flagged when the condition is false.
- **A chip above the table** counts the items that differ. It shows the formula's values as a column beside the checked one, or removes the check.
- **Cards and an opened item** show the values without the flags.

The column footer can total the column, or say how its values spread.

- **Spread** is the median, the standard deviation, the range or a percentile.
- **Money in several currencies** gets one total per currency, in the footer and in each group row. Its histogram, scatter plot and grouped charts split by currency too.
- **A percentile with too few values** shows none, and says how many it needs.
- **Values a total can't count**, such as "about 20" among numbers, are left out, and the total says so: "2 of 3 counted". A group's total and a chart of the column say it too. Point at the total to see which. Empty cells and words for no value ("N/A") aren't counted as left out.
- **A total the file writes itself**, as a CSV's totals row, shows under the footer as written. Where you total the same column, a figure the rows don't add up to is marked, and pointing at it shows the rows' sum.

The column right-click menu says what the values were read as, such as an identifier or a date.

- **Unique values**: the menu also says when no two values are the same. Such a column offers no total that would only count its items.
- **No grouping** on unique values, unless they are dates, which group by a period. An identifier offers no histogram either.
- **Only the first 5,000 items are read** for this, or as many as **Items read to judge columns** in the display settings says. In a longer table, the menu says those first values are unique and keeps every option.

A column of lists of objects offers **Split into rows** in its menu.

- **Each object becomes an item**, starting with the fields of the item it sat in.
- **Split again** to go a level deeper.
- **A line above the table** names the lists it was split along.
- **Alt+click on a cell** still finds its place in the text.

A click on a heading sorts by that column, a second one turns it round, and a third gives back the order the aui file sets, or the data's own.

To order the items a sort leaves tied, Shift+click another heading, or pick **Then by this column** in that column's menu. Save view keeps every column of the sort, in turn.

A column filter takes effect when you close it.

- **To close it**, click outside it or press Enter. Esc closes it and leaves the table as it was.
- **only** beside a value unticks all the others.
- **At its foot**, the filter offers what you often do next: group by the column, total it or chart it. **More** opens the whole column menu.

A number or date column filter shows how its values spread.

- **Drag across the bars** to keep that span.
- **Type dates** in the order your date format writes them, with or without the year. The month may be a word (`3 Mar 2026`). The line under each field says which day it read.
- **Up and Down** move a day. A date pasted with a time reads as its day.
- **Type numbers** with your number format's decimal separator or a dot: `1,5` in Czech.
- **A column of lists of objects** filters by how many items each list holds.

Under each column heading, a small chart shows what the column holds:

- **A column of a few values** gets a bar of their shares, in their colors.
- **Numbers and dates** get bars of how they spread, with the median and quartiles marked. Hover for the count, the lowest, average and highest, and the like.
- **Dates** are counted as their cells show them, in whole days, or in hours, minutes or seconds when they span less than two days: a morning of requests gets a bar per hour, not one for the day. A bar ends on its last day or minute (`9:00 – 9:59 AM`), and so does the filter a click on it makes.
- **Click a part** to filter to it, and again to undo that: a filter the aui file sets comes back. What the column's own filter leaves out stays there, faint.
- **It shows on tables of 20 to 5,000 items.** The 5,000 is the display setting **Items read to judge columns**, and **Charts under headings** in the table's **…** menu turns them off or on for one table. **Save view** keeps that as the `valueDistribution` option ([aui-file.md](aui-file.md#tables)).
- **No chart** where it would say nothing: a column where every value differs (identifiers), lists of objects, amounts in several currencies, and a comparison's columns.

- **The … menu** holds the rest: **Group by** a column, **Select items** to act on several at once, **Summarize columns**, **Charts under headings**, a CSV file's **The first line is data**, **Show as code**, and filling the window with the table. A table of five items or fewer has no toolbar, so no **Chart** or **Group by** either: its columns' menus still have them.
- **Chart**, a button before the formulas, lists the charts the table can draw, each by its title: a scatter plot of two number columns (of a date and a number, where there is one number column), a histogram of each, a date column's weekday × hour heatmap, and in a grouped table its charts of the groups. A column's filter has **Chart** too, with the charts about that column alone.
- **Show as code** writes out the items of a file that isn't text, such as Parquet, as JSON, and the toolbar says so. A value written in the file keeps the file's line numbers.
- **CSV and TSV** text gets a color per column.

- **Marks from VitePress and other Shiki sites** in a markdown code block are read and hidden. They mark lines added, removed or highlighted, and single words.

**Summarize columns** shows one row per column in place of the items, over the items search and filters leave.

- **Each row counts** the values, empty cells and distinct values.
- **Numbers and dates** add the average, standard deviation, lowest, quartiles, median and highest, in the column format.
- **Amounts in several currencies** get a row per currency.
- **It is a table**, so it sorts, copies and exports.

While you select items, each heading has a checkbox too, and Shift picks a run of columns. Copying then takes the picked items' cells in the picked columns, with their headings. With columns picked and no items, it takes every item the table shows.

To copy a block of cells, drag from one corner to the other, then press Ctrl+C. When the block holds one column of amounts, the line adds their sum, average, lowest and highest. A drag within one cell still selects its text.

How it pastes depends on where you paste it.

- **Email and documents** paste it as a table, with the values as shown.
- **Excel and Google Sheets** paste it as cells holding numbers, dates and true or false, so they sum and sort there. A number keeps the decimals and currency it shows.
- **Plain text** gets the values as written, tab-separated.
- **Ctrl+Shift+C**, or **Copy as…** in the selection bar, copies in a format you pick: CSV, TSV, a Markdown table, JSON or HTML. The number beside a format picks it.
  - **CSV, TSV and JSON** copy the values as written. **Markdown** and **HTML** copy them as shown (`$10.50`), to read on GitHub or in a document.
  - **Markdown as written** copies `10.50`, for a markdown file you read here, where the column's options show it again.
- **Copy → Items as…** in the right-click menu does the same for every matching item, to turn a CSV file into a Markdown table or JSON, or the other way round.
- **From the keyboard**, move to a cell with the arrows, then hold Shift and use the arrows, as a drag does. Esc lets go.

The arrow keys work as in a file manager.

- **In a table**, Up and Down move between rows, from a row link or from the table itself, which Tab reaches. On the table itself, Left and Right move between cells too.
- **Shift+F10 or the menu key** on the table opens the menu a right-click on the cell under its cursor opens.
- **Tab passes the rows' links in one step**, however many rows show, and comes back to the one you moved to last. Tiles work the same way, with all four arrows.
- **Expand all** opens 32 levels at most.

Other shapes get their own layout:

- objects as sections
- grids of numbers as heatmaps
- price data as candlesticks
- linked items as a graph

Right-click a field of an object to hide it or open its settings. Hidden fields come back in two ways:

- **A line under the object's fields**, such as "3 hidden fields", lists them. The items of a list don't show it, as it would repeat in each one.
- **The right-click menu** of a field, or of the object beside its fields, lists them everywhere, in a list's items too.

A table whose items join two values, such as an origin and a destination, offers **Graph: Origin → Destination** in either column's menu. Two drop-downs in the graph's heading pick other columns for its ends. **Save view** keeps the graph. Closing it gives back the graph the aui file sets, and closing that one takes it off the file.

## Search

There are two searches, for two questions:

- **Find** (Ctrl+F) asks where something is. It covers the whole document, or what the `select` option finds of it, and steps from match to match.
- **A table's search box** asks which items to keep. It hides the others.

|                                 | Find                                                                            | A table's search box                                |
| ------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| **What you type**               | the text as typed, in one value; or each word anywhere; or a regular expression | each word anywhere in the item                      |
| **Field names**                 | match                                                                           | don't match                                         |
| **Numbers and amounts**         | match in part: "4" finds 14                                                     | match only whole: "4" finds 4, not 14               |
| **Dates**                       | match in part                                                                   | match by whole words, such as "Mar", "15" or "2026" |
| **True, false and null**        | match as written                                                                | don't match; use the column filter                  |
| **Hidden columns**              | match                                                                           | don't match                                         |
| **Computed, converted columns** | don't match: the document doesn't hold them                                     | match                                               |

Both ignore case and accents, except a regular expression. Both find a value as written in the file and as shown on the page. "Paid" finds a status `P` that the aui file names so, and "1,234" an amount written `1234.5`. Neither matches the braces and quotes a nested object is written in.

### Find

- **It finds the text as typed**, as a find does in a browser: one value holds it. `.*` reads the text as a regular expression, in which case matters.
- **The button with a spacebar** finds each word anywhere instead. An item matches when every word is somewhere in it, in any of its values, its nested objects and lists included: "Vienna lamp" finds an order to Vienna that lists a desk lamp. A file with no list at its top, such as a config, is one item. In markdown, each table row, paragraph or list counts on its own.
  - Each word is marked in the value that holds it. The count and the list go by item, and each item in the list shows the words it found. Enter and the arrows step through an item's marked values, then on to the next item.
- **A field name** is one match, at its first item, with how many items have it.
- **It opens as a bar** over the buttons it opened from, as a find does elsewhere: the count, and the arrows, Enter and Shift+Enter to step through every match. Esc closes it and brings the buttons back.
- **Enter and Shift+Enter** step one occurrence at a time. So "3 of 17" counts occurrences, even several in one cell.
- **The list button** shows where the matches are, under the box, and hides them again. It lists the first 1,000 values that match, and every field name up to as many. The choice holds for every document on the page until it reloads.
- **A match goes into view** wherever the page shows it: the group or cell of items it is in opens, and its table pages to it.
- **A match a table's filter or search hides** is marked hidden in the list, and the count says how many are. The position counts only the matches on show: "1 of 2, 1 hidden" for three matches. With every match hidden, it reads "3 matches, all hidden". The arrows and Enter skip hidden matches. Pick one in the list to clear the filter or search that hides it. Nothing is cleared unless you ask, since the filter is part of the view you saved.
- **On a big file**, matches come in as they are found. **Stop** ends the search and keeps what it found. The first search takes longest, as it works out what every value shows.
- **In markdown**, each match is named by the paragraph, list or heading it is in.
- **Embedded files** are searched with the markdown file, as far as the page shows them. The list names the file: `Timings › steps.csv › #2 › Step`.
  - A file is searched once it is read into the page. Until then only its caption is.
  - A big Parquet file is searched in the rows shown.
  - An embed inside an embedded file is a link, so only its text is searched. The same goes for a file that can't show.
  - A masked value in an embedded file isn't found.
- **A number typed as written in a file**, such as `1.50`, `1e3` or YAML's `0x1F`, finds the numbers of that value. A number with more digits than a JavaScript number holds, such as `0.1234567890123456789012`, is found by every digit written.
- **A value that matches only as written**, such as a date shown in another form, is marked as a whole. One that matches only as shown is listed as shown.
- **Masked values** are found by their value as written. The match list shows that value, and the preview keeps the mask. An exported page doesn't hold the value, so it isn't found there.
- **The outline and the structure**, shown on their own, find values as written: that is how they show them.

### A table's search box

- **An item stays** when each word is in one of its cells. The words may be in different cells.
- **A nested object or list** is searched by the values in it, each as it shows once you open the cell. A field the aui file hides isn't.

## Changing values

Where the host can write the document's text, a table's cells and a markdown file's text can be changed in place: in the web app ([web-app.md](web-app.md#changing-values)) and the VS Code preview, for a CSV, TSV, JSON or markdown document.

- **A double-click on a cell** opens that one cell as a field, its whole value selected, so Ctrl+C still copies it. It needs a mouse: on a touch screen, turn on **Edit values**.
  - It leaves alone what a click already does something with: a list or a record, a link, an image, a sound, a button. It doesn't flip true and false.
  - A cell that can't be changed says why, and the word is selected as in any text.
- **Edit values** makes a single click enough, for changing many. It turns on with the pencil or E. Then a click on a cell, or F2 or Enter on the table's cursor cell, opens the cell as a field. `?` lists these keys.
- **The field lies over the cell**, as wide as what it holds: the columns don't move.
- **The field holds the value as written in the file**, such as `10.50` where the table shows `$10.50`.
- **A date and a number open the way you write one**, and are written back in the file's spelling:
  - **A date** opens as its day in your date format's order (`7/12/2026`). Type the new day; the month may be a word. Its spelling in the file is kept (`20.03.2024`, `2026-07-20T08:00:00Z`), and so is the time it had. A date held as seconds or milliseconds moves by whole days.
  - **A number** opens with your decimal separator and without grouping. Its decimal separator and grouping in the file are kept, and at least as many digits after the point as were written: `8.2` typed into a column of `7.00` is written `8.20`.
  - **F2 in the field** shows the value as written in the file, to change a time or anything else, and F2 again shows it the way you write it.
  - **What isn't a date or a number is written as typed**, such as `TBD`.
  - **A date or number whose spelling can't be written back** opens as written in the file: a month written as a word, a number that could be read two ways (`1,234`), a day shown on another day than it is written on.
- **True or false flips on a click**, with **Edit values** on.
- **Enter or leaving the field writes it.** Esc leaves the cell as it was.
- **The keys go on as in a spreadsheet.** Enter moves down a row once the value is written, Shift+Enter up. Tab opens the next cell that can be changed, on into the next row, and Shift+Tab the one before. After Enter or Esc, the arrows move from the cell you changed.
- **Only that value's characters change.** Comments, layout and line ends stay. A CSV field is quoted when it has to be, and a JSON string stays a string.
- **An empty cell can be filled**, also where the file leaves the value out: a short CSV row, a key a JSON object lacks, a markdown table's missing cell.
- **Ctrl+Z takes the last change back**, and Ctrl+Shift+Z or Ctrl+Y makes it again.
- **A cell that can't be changed says so**: its cursor, and why in its tooltip. That is a computed or converted column's cell, and one holding a list or a record.
- **A change that can't be written says why under the field.** That is a value the file doesn't write by itself, such as a computed column, or one that would make the file read as other rows.
- **Items and columns** of a CSV file or a markdown table, a block of CSV in a markdown file among them:
  - **Add item**, under the table, asks for the new item's value in the first column and adds it as the last. Its other cells are filled in place.
  - **Delete item** is in an item's right-click menu.
  - **Add a column after this one…**, **Rename the column in the file…** and **Delete column** are in a column's right-click menu. The name is asked for under the table.
  - **Renaming a column in the file is not the same as its label**: the label is how the column reads, the name is what the file calls it.
  - **A renamed column keeps its options.** The file's own aui file is changed with it: the key that names the column, what the table groups, sorts and charts by, and the formulas that read it. Ctrl+Z takes both back.
  - **Not followed:** a folder's `aui.json`, a comparison's rules, and what you changed in the view and haven't saved. Those still name the column by its old name.
  - **A table's only column stays.**
- **A markdown file's text** is changed as its markdown, where it is on the page:
  - **A click on a paragraph, a heading or a list** opens its markdown in a field in its place, the cursor where you clicked. It reads as the page does: away from the cursor's line, `**`, `#` and a link's address hide and what they mark shows bold, as a heading, as a link, and a task's box ticks there too. A list opens whole, so its items can be reordered and renumbered. Enter on one in focus opens it too. Ctrl+click follows a link.
  - **A task's box ticks or clears on a click**, nested tasks too, written as `[x]` or `[ ]`.
  - **Leaving the field or Ctrl+Enter writes it**, and Esc puts it back as it was.
    - **Ctrl+B and Ctrl+I** make the selection or the word at the cursor bold or italic, or plain again. In code they leave it as it is, as Ctrl+K does.
    - **Ctrl+K** makes it a link, the cursor where its address goes. A web address selected becomes the address.
    - **Enter** starts a new line. In a list or a quote, it starts the next item (a task unticked) or quoted line. On an item left empty, it ends the list.
    - **A code block's backticks** are out of sight: its language is a field over it, typed or picked from the ones the page colors.
    - **A block drawn as a diagram, formula or music** keeps its drawing under the field, redrawn from what you type once you pause. While the code doesn't draw, the last drawing stays, dimmed, with a note saying so.
    - **A callout** (`> [!WARNING]`) reads as its box. Its kind is a list over its title: GitHub's five kinds, plus a type written otherwise, which stays as written.
    - **`/` at the start of a line** lists blocks to put down: a callout, a code block, a table, a task list, a file shown in place (`/embed data/timings.csv`). After `/embed `, it lists the files at and below the document's folder that can show in place, narrowed as you type, where the host has the folder (the web app with a folder open, VS Code). What follows the block's name makes it: `/table id,name,total` names a table's columns, `/table 3x2` gives it 3 columns (named Column 1 to 3, the first selected to type over) and 2 rows, `/code sql` a code block's language, `/warning Zone C is full` a callout's first line. The names work in English in every language.
    - **`[!` at the start of a line** lists the callout kinds.
  - **A table written in the field** shows as a table once the field closes, its first cell open to type into.
  - **What you typed stays when the file changes elsewhere**, as when an agent or another editor writes it. If the part you edit changed too, the field says so: writing puts your text in place of it, and Esc keeps the file's.
  - **It may become something else**: a heading another level, a paragraph a list, two paragraphs where a blank line splits it, nothing where you cleared it.
  - **A change that would make the rest of the file read differently is refused**, and the field says why. That is a code fence left open, which would swallow what follows, or a line of `---` that would turn the paragraph above into a heading.
  - **New text goes between two parts** of the file, or before the first: a + shows on a line between them under the pointer or the keyboard, and a click opens an empty field there. It is written a blank line apart from what is around it; an empty field writes nothing. What you typed stays when the file changes elsewhere. An empty markdown file offers **Add text here** instead, and **Add a block…**, which opens the field with the `/` list showing.
  - **A block of data's name** (` ```csv #sales `) is a field above it. Renaming it renames the aui file's keys that name the block, as renaming a column does.
  - **The front matter** opens as its YAML (or TOML) on a click, and is refused where it no longer reads as front matter. Its fields one by one are not changed yet.
  - **Not changed this way:** a file another embeds, and text written with its own HTML.
- **Not changed in place:** a pivot, a table split into rows, a document shown masked or through `select`, and anything outside a table but a markdown file's text.
- **Another value in the column may read differently afterwards.** A word typed into a CSV column of numbers makes the column's values text.

## Maximizing

The document, a code block or a diagram's pane can fill the window from the button in its corner, and a table from its toolbar's **…** menu. Shift+F11 does the same for the one you last clicked, and Esc or Shift+F11 again restores it.

## Comparing files

When you open several files together, they become one document:

- **Numbers compare by every digit written**, also past the 17 a JavaScript number holds: two amounts with 18 decimals that differ in the last one differ. A tolerance compares them by their exact difference.
- **Configs and translations** show side by side, one item per key.
  - The placeholders in a translation are colored (`{name}`, `{count, plural, one {# order} …}`), so the words to translate stand out. A message with plural or select branches is colored in any other data too.
  - A translation whose placeholders differ from the source language's is marked, with what is wrong on hover: French says `{cout}` where English says `{count}`. So is a message that can't be read, such as one with a brace left open. **Wrong placeholders** above the table shows these alone.
  - Another order and other plural forms are no mistake. ICU messages, `{name}`, `{{name}}`, `%{name}`, `%(name)s` and `%s` are read, one of them per set of translations. Where a set mixes them, nothing is marked. HTML that only dresses the text (`<strong>`, `<br>`) may differ.
  - The source language is underlined in the heading. It is English where English is nearly complete, else the language with the fewest missing texts. **Source language** in a column's menu picks another, and **Save view** keeps it.
- **Two tables** are compared item by item. What fails only in the first file shows as a chip above the table.
  - In two CSV files, a column of numbers in one compares by value in the other, however they are written in each file (`2.30`, `2.3`), even where a word among them keeps that file's column text.
- **Two texts**, such as markdown or source code, are compared side by side and line by line.
  - **Changed words** are marked.
  - **Unchanged stretches** fold away, a click from showing.
  - **Masks** apply to each text as written, front matter and tables included.

Rules leave out differences that don't count ([comparison-rules.md](comparison-rules.md)). You can copy the differences as a list or as a JSON Patch.

## Charts

- A grouped table charts its groups. Clicking a bar, slice, box, treemap cell or period filters the table to those rows and returns to it.
- A grouped table's filters apply to its items before they are grouped, and show once, beside **Grouped by**. A filter on Revenue keeps the items in its range, whatever the groups' sums come to.
- A number column charts its spread, or its relation to another column as a scatter plot. Clicking a histogram bar filters the table to that bin; clicking it again clears the filter.
- A scatter plot's drop-downs pick the column on either axis, and a column with a few values to color the dots by. The horizontal axis takes a date column too.
- **A scatter plot with a date across** has an axis of time: each dot sits at its moment, read as its cell shows it. A time written without a time zone stays as written.
- **A scatter plot with no dot to draw says why** in its place, such as a column that holds no numbers.
- **A scatter plot of more than 3,000 items draws a sample**, and its caption says how many it draws. The sample keeps the lowest and highest on each axis, and the outliers. The correlation counts every item.
- A date column with times of day charts when in the week they fall: a heatmap of weekdays by hours, the working week outlined. A time written with an offset counts on its own clock. Clicking a cell filters the table to its items.
- Color scales shade a column.
- Past eight groups, a pie or split chart folds the smallest into “Other”. Point at it to see which groups it holds.
- **A split bar chart stacks amounts below zero under the zero line**, such as refunds under sales. The total beside a bar is what it nets to. The biggest series sits nearest the zero line, counted by how far from zero its amounts are.
- **From the keyboard**, Tab reaches a chart and the arrows show each bar, slice, point or cell's tooltip in turn, as pointing at it does. Home and End go to the first and last, Esc hides it. Screen readers read the tooltip.
- Where the page can't copy images, as in some frames and in VS Code, copying a chart offers to download it as a PNG instead.

The **Charts** examples in the web app show each one.
