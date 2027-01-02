# The viewer

This is what you see and can do with an open file, wherever you open it: in the web app, in an editor, in the browser extension or on an exported page. What each of those adds is in its own doc ([README](../README.md#where-it-runs)).

## What it reads

JSON, YAML, TOML, XML, CSV and TSV, logs, markdown, Excel workbooks, Parquet, and audio, image and video files. The web app and DeepSeek Harness also show PDFs.

- **Name YAML files `.yaml` or `.yml`.** YAML pasted without a name shows as text, unless it starts with a `%YAML` line.
- **A damaged file still opens where it can**, with a warning that names the line. A key written twice shows its last value, marked. An exported page says the same to whoever you send it to. If the page itself arrives damaged, or a browser can't run it, it still shows its text and the first items of each table.
- **A big Parquet file opens with its first rows.** Totals and searches cover only those until you click **Read all**.
- **Test results**, such as JUnit's or Vitest's, read as a report, failures first.

- **An access token (JWT)** alone in a file, or pasted, shows its header and payload, and when it expires.

> [!WARNING]
> A token's signature isn't checked. A decoded token may be forged, so don't trust one because it opens here.

How each format is read, and what to do when a CSV is read wrong, is in [reading-formats.md](reading-formats.md).

## Keeping what you change

Sorting, filtering, hiding a column and other changes to the view last until you open another document. (The web app keeps them longer for [a file that has no aui file yet](web-app.md#changing-values).) **Save view** keeps them in a settings file beside the data, called the aui file ([aui-file.md](aui-file.md)). Your data isn't touched.

**Document heading…**, in the menu beside **Save view**, puts a title above the document. An exported page takes its title and file name from it.

## Values

Values show as what they are: money, dates, statuses, links, colors. A number whose name ends in a unit, such as `distance_km`, `Wait (ms)` or `Price [USD]`, shows that unit. JSON inside a string, base64 and tokens are decoded.

- **A column read as the wrong thing?** Right-click its heading, open **Settings** and pick a **Format**.
- **Settings about units, numbers and dates have up to two parts.** **In the file** says what the data has, such as numbers in kilograms or times written in UTC. It can change a total. **Shown as** changes the look alone, such as the decimals.
- **A date that doesn't exist**, such as `2026-02-30`, shows as written with a warning mark. It isn't counted as a date.
- **Codes written in digits**, such as an HTTP status, are counted, never summed.
- **Nothing loads from the web until you agree.** A link stays a link, and an image on a website waits for your click.
- **Characters that could fool you are marked**: invisible ones, ones that reverse the text, and a Cyrillic or Greek letter inside a Latin word. Copying still copies them.
- **Text a markdown file hides is counted above it**: comments, unused footnotes and link addresses, titles of links and images. An AI agent reads those too. **Show them** puts them in their places, dimmed.

## Markdown

- **A code block of data**, such as ` ```csv `, shows as that data, with everything a table can do.
- **A link titled `embed`** on a line of its own shows the file in its place, as it shows opened alone: `[Timings](timings.csv "embed")`. The file must be beside the document or below it, and be data or markdown. A file too large to show stays a link and says so, as does a markdown file that would freeze the page.
- **Front matter that isn't valid YAML or TOML** shows as its text, with the line that breaks it.
- **Links between notes** work as Obsidian writes them: `[[Shelf plan]]`, `![[stock.csv]]`. A note is found beside the current one or by its path, not anywhere in the vault.
- **Structure lists the files a markdown file shows and links to**, missing ones first ([the web app's page](web-app.md#the-files-a-markdown-file-links-to) says how).
- **A long file marks its headings** at the text's edge. Point at the marks to list them, and click one to go there. `[[_TOC_]]` on a line of its own lists them in the text.
- **Wide tables**: set **Page width** to **Full** in the display settings to give them the whole page.
- **A large diagram**: drag it to move it, and Ctrl+wheel to zoom.

## Showing one part

To see one nested object or list alone, right-click it and pick **Show only this**. The path above it, such as `$ › data › search`, leads back: click a step to widen the view, or `$` for the whole document.

## Tables

A list of objects becomes a table. Click a heading to sort by it, again to turn the order round, and a third time to undo it. Shift+click another heading to order the items the first sort leaves tied. A column whose values [have names](aui-file.md#how-a-value-shows) sorts by the names.

- **Right-click a heading or a cell**, or click the ⋮ on a heading, for what you can do with it: filter, group, total, chart, hide, pin, copy, and settings.
- **To change a heading**, point at it and press F2. It changes only what you see, not the file.
- **The toolbar** has search, the list of columns, charts, formulas, and cards in place of rows. A table of five items or fewer has no toolbar for most of these: use the right-click menu.
- **The … menu** has **Group by**, **Select items** and **Summarize columns**, which shows one line of figures per column.
- **Open a nested list or a long text** with the arrow in its cell. **Expand** in the column's menu opens the whole column.
- **A column of lists** offers **One item for each** in its menu: an order with three lines becomes three items. The line above the table says how many orders have none.

### Filters

Open a column's filter from its menu, or click a part of the small chart under its heading.

- **A column of mostly text with some dates or numbers**, such as dates among "unpaid", has both a from–to and the list of values.
- **Type a limit the way the cells show it**: `1h`, `€50` or `50%`, or a plain number.
- **A filter, total or chart that leaves out cells it can't read says so above the table**, with how many and one of them: `€50/mo` among prices, or a date written another way than the rest.
- **A filter applies when you close it**, by clicking outside or pressing Enter. Esc leaves the table as it was.
- **only** beside a value unticks all the others.
- **For numbers and dates**, drag across the bars or type the limits. Type a date in your own date format's order. With dots, the day comes first: `7.2.2024` is February 7. Where your format puts the year first, as in Swedish or Japanese, `3.5` is still March 5.

### Totals

Pick a **Total** in a column's menu, or one of the figures under **Spread**, such as the median. Money in several currencies gets a total for each. So do numbers whose unit is in a field beside them, such as `value` and `unit`, or `weight` and `weightUnit`: `46 kg · 3 L`. Units that convert make one total: 500 ms and 2 s are 2.5 s, 5 kg and 500 g are 5,500 g. Where metric meets imperial, it is metric: 5 kg and 7 lb are 8.18 kg. A sort, a from–to filter and the charts go by the same unit. Where units don't convert, a chart shows one of them at a time, and a histogram or a scatter has a plot for each. A total leaves out values it can't count, such as "about 20" among numbers, and says how many.

### Formulas

**Formulas** in the toolbar adds a column worked out from the others, such as `amount / items`. It suggests fields and functions as you type. Enter keeps the formula.

To check a column the data already has against a formula, use the aui file's `check` option ([aui-file.md](aui-file.md#tables)). Cells that differ are marked.

### Copying

Drag from one cell to another and press Ctrl+C. It pastes into a document as a table, and into Excel and Google Sheets as cells that still sum and sort. A block of one number column also shows its sum and average.

- **Ctrl+Shift+C** copies as CSV, Markdown, JSON or another format you pick.
- **CSV, TSV and JSON hold the values as written in the file** (`10.5`). **Markdown** and **HTML** hold them as shown (`$10.50`).
- **A group's total in several currencies** is copied as its cell shows it, a figure for each (`€64.00 · $26.00`). JSON holds each by its code.
- **To copy every matching item**, right-click and pick **Items as…** under **Copy**.

### Other layouts

Some data gets its own layout: a grid of numbers is a heatmap, prices over time are candlesticks, and linked items are a graph. In a table whose items join two values, such as an origin and a destination, the column's menu offers **Graph: Origin → Destination**.

Right-click a field of an object to hide it. The same menu brings it back.

## Search

There are two searches:

- **Find** (Ctrl+F) shows where something is. It covers the whole document and steps from match to match. The outline and the structure mark the same matches.
- **A table's search**, in its toolbar, keeps the items that match and hides the others.

They match differently, so one can find what the other doesn't:

|                     | Find                      | A table's search                               |
| ------------------- | ------------------------- | ---------------------------------------------- |
| **Several words**   | the text exactly as typed | each word, anywhere in the item                |
| **Numbers**         | in part: `4` finds 14     | only whole: `4` finds 4, not 14                |
| **Dates**           | in part                   | by a whole word, such as `Mar`, `15` or `2026` |
| **True and false**  | found as written          | not found: use the column's filter             |
| **Hidden columns**  | found                     | found if hidden only as few items fill them    |
| **Formula columns** | not found                 | found                                          |

Both ignore case and accents. Both find a value as written in the file and as shown on the page.

- **To find words in any order** with Find, turn on **Each word anywhere**, the button with a spacebar. `.*` beside it reads the text as a regular expression.
- **A match can be hidden** by a table's filter or search. The count says so, and the list of matches shows which. Pick one there to clear what hides it.

Neither search looks behind a mask. To find a masked value, search the file's text in an editor. The outline shows the file itself, so outside the web app its search finds the value too.

## Changing values

You can change CSV, TSV, JSON and markdown files in place, in the web app and in editors. In editors you can change JSON lines too. When the change reaches the file depends on where you are: see [the web app](web-app.md#changing-values) or [VS Code](../apps/vscode/README.md#edit-values-in-place).

- **Turn on Edit** first: the pencil, or E. With it off, nothing you do on the page changes the file. It stays as you left it, from file to file and the next time. On a file that can't be changed, the pencil is dimmed, and a click on a value says why.
- **Click what you want to change**: a table's cell, an object's field, a value on a card, or a markdown file's text. A click on a link changes the link.
- **Enter** writes a value and **Esc** drops it. In a markdown text, Esc writes too. **Ctrl+Z** takes the last change back.
- **Ctrl+S** saves with what you are typing. In a markdown text you can type on after it, and in VS Code's own tab in a value too.
- **?** lists all the keys.

Only the value you change is rewritten. Comments and layout in the file stay as they were. Keys, new fields and lists of texts are changed in the file's text.

**When another program changes the file while you type**, your change still goes to the value you opened. If that value changed too, or its place isn't certain, nothing is written, and a button copies what you typed.

### Cells

- **Type dates and numbers the way you write them**, with a unit or a percent sign where the page shows one. They are written in the file's own spelling. A date with dots, such as `7.2.2024`, [is read day first](#filters). A time typed with a date counts on the clock the page shows, and goes into the file in the zone the file writes it in. A time the file's spelling can't hold, or one the clock skips as summer time starts, is refused. In an empty cell or a new item, a date is written as most others of its column are, and where all of those have a time it needs one too. Where the file writes the value another way, F2 shows it as written there.
- **A value with a name is changed by its name.** Type "Austria", in any capitals, and the file gets `AT`. The code works too, and wins where it is also the name of another value. A name that several codes share is written as you typed it. F2 shows the code.
- **A list of numbers on one line**, such as `[ 1, 2, 3 ]`, opens whole. Change, add, move or take out numbers, with a comma between them.
- **Anything else over a number in JSON becomes text**, and a message says so.
- **A field breaks its lines where the value did** and grows as you type. The rows below move down for it.
- **Alt+Enter** starts a new line in a long text.

### Items and columns

Under a table from a CSV file, a markdown table or a JSON list, **Add item** shows once **Edit** is on. The new item shows even where a filter would leave it out, and you go on in its next cell. **Delete item** is at the top of an item's right-click menu.

In JSON, a new item is laid out as the ones before it and holds only the fields you fill in. Deleting an item takes the comment on its line along. An empty list, or a list with a single item, shows no table: add to it in the file's text.

In JSON lines you can change values and fill in a field an item leaves out. Add and delete items in the file's text.

In a CSV file or a markdown table, the same menu adds, renames and deletes columns. You type the name in the column's heading. A new column shows at once, empty, and goes into the file when you give it a name: Enter, Tab or a click elsewhere writes it, and Esc or an empty name drops it.

> [!WARNING]
> Options for an item by its place, such as `"$[2]"` in the aui file, stay with the place. Delete an item above it, and a mask set that way hides another item.

**Rename the column in the file…** changes the data. To change only the heading you see, set the column's **Label** in its settings instead. A column with a label keeps showing the label.

> [!NOTE]
> Save the view before you rename a column. A rename updates the file's own aui file once the data is saved, but not unsaved view changes, a folder's `aui.json` or comparison rules. Those keep the old name and stop applying to the column.

### Markdown text

With **Edit** on, click a paragraph, a heading or a list to edit it, and a task's box to tick it. What the page doesn't show, such as a comment or a link's definition, stands there as a dim line and opens the same way.

- **Esc**, **Ctrl+Enter** or clicking elsewhere writes the change. Enter only starts a new line.
- **Ctrl+Shift+9** makes a line a todo, and ticks or clears one that is. Typing `[]` and a space at a line's start does it too.
- **Paste several lines on an item** to make each an item. Copied items keep their ticks and nesting. Ctrl+Shift+V pastes the lines as they are.
- **In a list**, Enter starts the next item, and on an empty item it leaves the list. **Tab** puts an item under the one above, with its sub-items, and **Shift+Tab** takes it out. Backspace before an item's text takes off its box, then its marker, then joins it to the line above. **Alt+↑** and **Alt+↓** move an item with its sub-items. On a touch screen, buttons under the list do the same.
- **Ctrl+B**, **Ctrl+I** and **Ctrl+K** make bold, italic and a link. Inside bold or italic text, Ctrl+B or Ctrl+I takes it off. Inside a link, Ctrl+K selects its address, to type over.
- **Type `/`** at the start of a line to insert a table, a callout, a code block, a task list or a file.
- **Add item**, under each list, opens it on a new item at its end. **Delete done items**, beside it, takes out the ticked ones. One with an open item under it stays.
- **Add text between two parts** with the + that shows when you point between them.

## Maximizing

**Shift+F11** fills the window with the table, code block or diagram you last clicked. Esc brings the page back.

## Comparing files

Open several files together to compare them:

- **Two tables** are matched item by item, and show what was added, removed and changed.
- **Settings files and translations** show side by side, a column for each file. Translations that are missing, or whose placeholders differ from the source language's, are marked.
- **Two texts**, such as markdown or source code, are compared line by line.
- **Two access tokens (JWT)** are compared claim by claim. Their signatures aren't checked.

A column only one of two tables has is named beside the counts, "Column IBAN removed". Items that differ in nothing else count as unchanged.

If items are matched wrongly, pick another field beside **Items matched by**. **Ignore…** leaves out differences that don't count, such as letter case or small differences in numbers ([comparison-rules.md](comparison-rules.md)). **Copy differences…** copies them as a list or a JSON Patch.

## Charts

**Chart** in a table's toolbar lists the charts it can draw, such as one number against another, or when in the week things happen. Group a table to chart its groups.

- **Click a bar, slice or other group** to see the items in it.
- **A scatter chart of many items draws a sample**, and says so. It always includes the lowest, the highest and the outliers.
- **A line over dates keeps a pause as wide as it was long**, with a dot on each side of it. Columns leave an empty place for each period without items. When those don't all fit, a note says that they are left out.
- **A group with nothing the chart counts has no value**, such as percentages in a chart of amounts: no bar, no slice and a gap in the line. The heading names such groups.
- **Horizontal bars, box plots and candlesticks** always leave such periods out, so read their dates.
- **From the keyboard**, Tab reaches a chart and the arrows step through its figures.

The **Charts** examples in the web app show each kind.
