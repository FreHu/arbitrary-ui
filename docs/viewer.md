# The viewer

This is what every part of Arbitrary UI shows the same way. The web app, the VS Code preview, the browser extension, an exported page and the `<arbitrary-ui>` tag all use this one viewer. What each part adds around it is in that part's own doc ([README](../README.md#the-parts)).

## What it reads

- **JSON**, including comments and trailing commas.
- **YAML**. Its comments show as notes on their keys. Text is read as YAML only when its file is named `.yaml` or `.yml`, or it starts with a `%YAML` line. YAML takes almost any line with a colon for a field, so text without a name shows as text, not as broken YAML.
- **TOML**. Settings files such as `Cargo.toml` and `pyproject.toml` read as their tables, dates as dates. Its comments show as notes on their keys, as YAML's do. Text is read as TOML only when its file is named `.toml`. Hugo's and Zola's `+++` front matter in markdown reads as TOML too.
- **XML**. It is read into the same kind of document as JSON, so everything below works on it ([reading-formats.md](reading-formats.md#xml)).
- **CSV and TSV**. Numbers and dates are recognized, but ZIP codes, IDs and other codes stay exactly as written. Details written before the table, as bank statements write the account and its balances, show as fields above it. An empty cell is a missing value, and so are words exporters write for one (`NULL`, `NA`, `\N`, `N/A`) among numbers, dates or true and false. A column of text keeps them as written, unless it quotes its text and writes the word bare, as R does: there `NA` is missing and `"NA"` is text. The words are a display setting, **Words for no value**. In a file that also writes `""`, as PostgreSQL's export does, `""` is an empty text, and copying or downloading the table as CSV writes the two apart the same way. A row with more fields than the header shows the extra ones in columns named by their place, such as Column 4, and a warning names the row. Rows with fewer fields are read with the missing ones empty. A file of only a header shows as an empty table with its headings.
- **Logs**, one item per entry.
- **Markdown**. Its tables are real tables. A code block in any format above shows as that data, as the file would on its own. A link titled `embed` on a line of its own, such as `[Timings](timings.csv "embed")`, shows that file in its place, with its own aui file. That way, several people or agents each write their own data file, and a report lists them. The file must be beside the document or below it, and up to 10 MB. An embedded markdown file reads as a section of the document. Its headings sit under the heading above the link, and the outline lists them. When it opens with a heading, that heading links to the file in place of a caption. Its own embeds stay links. Where the file can't be read, the link stays and says why. That happens on a host that reads no files beside the document, such as the browser extension or an exported page. Links between notes as Obsidian and other note apps write them work too: `[[Shelf plan]]` links to `Shelf plan.md` beside the note, `[[Shelf plan#Zone C|the plan]]` to a heading in it under a text of its own, and `![[floor.png|300]]` shows the image 300 px wide. `![[Shelf plan]]` or `![[stock.csv]]` on a line of its own shows that file in place, as an `embed` link does. A note's name is found beside the note or by its path, not anywhere in the vault as Obsidian finds it. A long file gets an outline of its headings. A table of contents marker on a line of its own, as GitLab, MkDocs and VitePress write it (`[[_TOC_]]`, `[TOC]`, `[[toc]]`), lists the headings in its place.
- **Excel workbooks** (`.xlsx`), a table per sheet. Its columns show as the workbook formats them: money, percentages, dates, and codes that keep their leading zeros.
- **Parquet files** (`.parquet`), as their table, and above it a table of their columns: each column's type, empty values, lowest and highest value, and a text column's distinct values. Structs and lists stay nested in their cells. A file of more than 100,000 rows opens as its first rows; a strip says how many of how many, and Read all reads the rest.
- **Sound files, images and video**, with what their files say about them.

A file that other tools break on still opens. A broken quote or an unexpected encoding gets a warning that names the line. A key written twice in one object shows its last value, marked beside the key. A file too complex to read, such as one whose parts repeat each other into billions of entries or that nests thousands of levels deep, shows as its text and says why. Nothing in it runs.

## While the text changes

Every host shows a document the same way while its text changes:

- Text that doesn't read, such as JSON half typed, leaves the last document that read up, faded, with why above it. That lasts until another file opens: a new file that doesn't read shows nothing of the one before. Why it doesn't read shows on screen only, not on paper.
- Empty text shows a line saying so.
- The same text again isn't read again, so nothing draws twice when only a setting changes.
- JSON that came wrapped, such as behind a `)]}'` guard or in HTTP chunks, shows with a line saying how it was wrapped.
- The strip saying only a file's first items show goes once you edit its text.
- What the file states about how it shows, such as a workbook's number formats, sits under the text's own comments, which sit under the schema's options and yours.
- **Save view** writes what you changed by clicking into the aui file. While the aui file isn't JSON, Save view is off and nothing saves at once.
- What you change by clicking stays with the document until you save it, discard it or open another document. It stays while the text changes, and in a table opened in a row after you close the row. A change there applies to every row's table, as Save view writes it.
- The outline shows numbers as the text writes them, such as `1.50`.

## How values read

Values are formatted as what they are, such as numbers, money, dates, sizes, durations, statuses and links. A number whose name ends in a unit, such as `distance_km`, `weightKg` or `tempC`, shows that unit after it, and **Auto** in its column's **Format** says the unit came from the name. A code written in digits, such as an HTTP status, is a category: it is counted, never summed. Encoded data, such as JSON in a string, base64 or tokens, is decoded. Embedded images show, and references open what they point to. A reference to another file in the opened folder opens what it points to there; a URL stays unread. External links stay links, and nothing is fetched.

Characters you can't see or tell apart are marked in values, keys, headings, markdown and code. These include invisible characters, ones that turn the direction of the text, unusual spaces, control characters, and a Cyrillic or Greek letter inside a Latin word. Each mark's tooltip names the character. Copying the text still copies it as written.

Text written right to left, such as Arabic, Hebrew, Persian or Urdu, reads in its own direction, whatever the language of the page. The numbers and Latin words inside it stay where its reader expects them. In a table, such a cell and its heading line up on the right. In markdown, each paragraph, heading, list, quote and callout runs the way its text does, its list markers and bars on that side; code stays left to right. Charts still lay their labels out left to right.

## Tables

A list of objects becomes a table you can sort, filter, search, group, total and chart. You can:

- pin, resize, hide and reorder columns, from the side panel beside the table (below it where the window is narrow)
- show nested fields as columns
- add a column worked out by a formula
- show items as cards or as the file's own text

Among cards, a column's settings offer **Show label**. Off, the column's value takes the room of its name, so a name or title column reads as the card's heading. **Save view** writes it as the aui file's `"labelHidden": true` ([aui-file.md](aui-file.md#what-a-field-is-called-and-whether-it-shows)).

Large tables are split into pages.

**New column** in a column's right-click menu lists what the column can add: its nested fields, and formulas to start from, such as a text's first word or a date's year. **Formulas** in the toolbar opens the formula row under the column names, on a new column when the table has no computed one. A computed column's mark on its heading, its menu's **Edit the formula…** and a chip open the row on that column.

The row runs across the table, sticks with the names, and shows one column as `name = formula`:

- **+** adds a column with a formula.
- The name renames the column. Its list switches to another computed column.
- The formula suggests the table's fields and the functions that fit as you type, and says what's wrong, with a fix where it knows one.
- The column follows as you type. Enter or leaving a field keeps it; Esc puts back what was there.
- The column's menu removes it.
- The row's close button, or Esc with nothing to put back, closes the row.

A formula that can't run keeps an empty column, marked on its name, so you can fix it in place. What went wrong with a formula also shows as a chip above the table, which puts the cursor into it. **Save view** writes the formulas as the aui file's `compute` option ([aui-file.md](aui-file.md#tables)).

A column's footer can total it, or say how its values spread: the median, the standard deviation, the range or a percentile. A money column whose items use different currencies gets one total per currency, in the footer and in each group's row. Its histogram and its grouped charts are split by currency too. A percentile with too few values shows none, and says how many it needs.

A column's right-click menu says what its values were read as, such as an identifier or a date, and when no two of them are the same. Such a column offers no total that would only count its items, and no grouping unless it holds dates, which group by a period. An identifier offers no histogram either. Only the first items are read for this, 5,000 unless **Items read to judge columns** in the display settings says otherwise. In a longer table the menu says those are unique and keeps every option.

A column that holds lists of objects offers **Split into rows** in its menu. The table then has an item for each object in those lists, and each item starts with what it sat in. Split again to go a level deeper, as far as the data goes. A line above the table names the lists it was split along; click one to go back to it. Alt+click on a cell still finds its place in the text.

Click a heading to sort by it. To order the items it leaves tied, Shift+click another heading, or pick **Then by this column** in that column's menu. With several, each heading's arrow shows its place in the sort.

When the search or the filters leave no items, the table says so and offers to clear them.

A column's filter takes effect when you close it: click outside it or press Enter. Esc closes it and leaves the table as it was. So you can untick several values and the table redraws once. **only** beside a value unticks all the others. At its foot, the filter offers what you often do next with the column: group by it, total it or chart it. **More** opens the column's whole menu.

A number or date column's filter shows how its values spread. Drag across the bars to keep that span; the fields below fill in. You type dates in the order your date format writes them (`25. 11. 2026`, or `11/25/2026` in American English), with or without the year, or with the month as a word (`3 Mar 2026`, as the filter's chips show it), and the line under each field says which day it read. A date pasted with a time reads as its day. Up and Down move a day. The calendar button opens your browser's calendar. A column of lists of objects filters by how many items each holds, from one number to another.

A table of 20 items or more shows under each heading how the column's values divide up, up to the same **Items read to judge columns**. A bigger table doesn't, because counting every item would slow opening; an option turns them on ([aui-file.md](aui-file.md#tables)). A comparison doesn't either: its columns are the sides compared, each holding unrelated fields. A column of a few values gets a bar of their shares, each value in its label's color where the cells show it as one; numbers and dates get bars of how they spread. Marks over the bars show the quartiles, the median strongest. Hovering the bars of numbers also gives the count, the lowest, median, average and highest, the standard deviation and p95. For dates, it gives the earliest, median and latest. A column of identifiers, every value different, gets none, however few items the filters leave. Neither does a column of lists of objects, whose cells only say how many items each holds. So does a column whose remaining items each hold a value of their own, and one of amounts in several currencies: a converted column of them gets one. It counts the same items as the column's filter menu, so what the column's own filter leaves out stays there, faint. Click a part to filter to it, and click it again to clear the filter.

A table's toolbar keeps search, the columns, and rows or cards in view. Its **…** menu holds the rest: **Select items** to pick some and act on them together, **Summarize columns**, **Show as code**, and filling the window with the table. Shown as code, a file that isn't text, such as Parquet, has its items written out as JSON, and the toolbar says so. A table read from CSV or TSV colors each column in its own color, so you can tell which value lands in which column. Code in a markdown code block or a value is colored by its language. Shown as code, a value written in the file has its lines numbered as the file numbers them. A markdown code block reads the marks that docs written for VitePress and other Shiki sites carry, and hides them. `// [!code ++]` and `[!code --]` mark lines added and removed. `[!code highlight]`, `focus`, `error`, `warning` and `info` mark a line. `[!code word:total]` marks a word.

**Summarize columns** shows one row per column in the items' place, over the items the search and filters leave. A column of amounts in several currencies gets a row per currency. Each row counts the column's values, its empty cells and its distinct values. For numbers and dates, it adds where the values lie: average, standard deviation, lowest, quartiles, median and highest, in the column's own format. It is a table, so it sorts, copies and exports. **Show the items** goes back.

While you select items, each heading has a checkbox too, and Shift picks a run of columns. Copying then takes the picked items' cells in the picked columns, with their headings. With columns picked and no items, it takes every item the table shows.

To copy a block of cells, drag from one corner to the other, then press Ctrl+C. A line under the table counts the cells in the block. When the block holds one column of amounts, the line adds their sum, average, lowest and highest. A drag within one cell still selects its text.

Ctrl+C copies the block once, in two forms. Email and documents paste it as a table, with the values as the cells show them. Excel and Google Sheets paste it as cells holding numbers, dates and true or false, so they sum and sort there. A number keeps the decimals and the currency it shows. Plain text gets the data's own values, tab-separated. Ctrl+Shift+C, or **Copy as…** in the selection bar, copies it in a format you pick: CSV, TSV, a Markdown table, JSON or HTML. In that menu, the number beside a format picks it. Esc or a click elsewhere lets go of the block. While you select items, you can also grow a block from the keyboard: click a cell or move to it with the arrows, then hold Shift and use the arrows.

The arrow keys work as in a file manager. Left and Right move between a toolbar's buttons. In a table, Up and Down move between rows, from a row's link or from the table itself, which Tab reaches. While you select items, Left and Right move between a row's cells too; in a tree, Right opens a folder or steps into it, and Left closes it or steps out. Among tiles, all four arrows move from tile to tile. Expand all opens 32 levels at most: deeper than anyone reads, and opening more could freeze the page.

Other shapes get their own layout:

- objects as sections
- grids of numbers as heatmaps
- price data as candlesticks
- linked items as a graph

## Search

One search covers every value and field name in the document, or what the `select` option finds of it. It lists where the first 1,000 matches are, and Enter and Shift+Enter step through all of them. On a big file the matches come in as they are found, and **Stop** ends the search, keeping what it found. A table's own search box keeps the items that hold every word, and reads each cell by what it shows. Text, such as a name or an order number, matches anywhere inside it. A number or an amount matches only whole, as written or as shown: "4" finds 4, not 14 or 2024, and an order's number finds that order. A date matches by its words, such as "Mar", "15" or "2026". True and false show as an icon, so the search doesn't look at them: the column's filter does. It searches once you pause typing, or at once when you press Enter.

The words you search for are marked wherever they show, each time they occur, and the one you are at more strongly. Enter and Shift+Enter step one occurrence at a time, so "3 of 17" counts occurrences, even several in one paragraph or cell. A search of several words finds a value that holds them all, and counts it once. In a markdown file, each match is named by the paragraph, list or heading it is in. A value that matches only as written in the file, such as a date shown in another form, is marked as a whole. A masked value is found too, because the file you opened holds it. The list of matches shows it as written; the preview keeps the mask. An exported page doesn't hold the value, so it isn't found there.

## Maximizing

The document or a code block can fill the window from the button in its corner, and a table from its toolbar's **…** menu. Shift+F11 does the same for the one you last clicked, and Esc or Shift+F11 again restores it.

## Comparing files

When you open several files together, they become one document:

- Configs and translations show side by side, one item per key.
- Two tables are compared item by item, and each item is marked added, removed or changed. A computed column is worked out on each file and compared like the rest. What fails only in the first file, which may have another shape, shows as a chip above the table.
- Two texts, such as markdown files, notes or source code, are compared side by side and line by line, with the words that changed marked. A line changed is paired with the most alike of the lines that replaced it. Long stretches that didn't change fold away, a click from showing. Masks apply to each text as written, a markdown file's front matter and tables included.

Rules leave out differences that don't count ([comparison-rules.md](comparison-rules.md)). You can copy the differences as a list or as a JSON Patch.

## Charts

- A grouped table charts its groups.
- A number column charts its spread, or its relation to another column.
- Color scales shade a column.

The **Charts** examples in the web app show each one.
