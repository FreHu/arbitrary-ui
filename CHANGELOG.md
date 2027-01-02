# Changelog

## [0.25.0] - 2027-01-02

You can now follow a markdown document's linked files right inside **Structure** and take them along in exported pages and zips. Settings, masks, and **Save view** also stay consistent across renames, comparisons, embedded files, and the command line.

### Linked files in markdown

- **Structure** lists the files a markdown document shows (**Shown in it**) and links to (**Linked**), with missing files first under **Not found** and web pages under **web links**.
- Switch between **List** and **Diagram** to expand linked documents in place, click a file or named code block to open it, and use **Back** to return.
- VS Code, Orca, DeepSeek Harness, and an agent's chat now show the **Preview** / **Structure** picker for markdown documents.

### Exports

- **Export** opens one dialog for every **Interactive page** and **ZIP**, showing the size, hidden or masked fields.
- Tick or untick linked files to carry along; by default, exports take what the document shows, what it links to, and what those files show.
- Links in an exported page open carried files in place with their own options and masks, with **Back to …** and browser Back/Forward.
- `arbitrary-ui export` builds pages the same way as the app, carrying embedded files and their CSS as files.
- **Fixed:** Exported pages and zips now find relative and escaped paths such as `./i/a.png` or `Report%20%281%29.json`.

### Settings and comparisons

- Renaming a column keeps its options and masks for that table alone (including in an agent's chat) and waits until the data file is saved.
- Embedded files are shown with their own `aui.json` options and schema, just as when opened alone.
- **Save view** on a comparison saves labels, masks, sorts, and filters, and suggests a name from the files compared.
- For a single file without an aui file yet, **Save view** asks where to save it and stays unsaved until it is on disk.
- Column labels from the aui file appear across comparisons.
- **Fixed:** A mask on a column of lists split into rows now hides its values in the app and in exports.
- **Fixed:** Files beside the data are read in their original encoding everywhere, so UTF-16 or Windows code-page aui files keep their masks and letters.

### Editing and reading

- Times typed into a cell are written in the column's `sourceZone`, and times in an empty cell match the column's spelling and timezone.
- Names for values from a schema show for lists of any length, sort by their shown names, and turn into their code when typed (**F2** shows the code).
- **Fixed:** Logs with progress bars keep the first letter after each redraw and open as logs instead of plain text.
- **Fixed:** Column menus and chart offers read filled values up to your sample limit instead of only the first 200 rows.

### Everywhere

- A folder's **Treemap** moved into the **Chart** menu.
- The sum symbol (`∑`) draws as an icon in titles, menus, drop-downs, and filters.
- **Fixed:** Hints and refusals under a cell's field appear in full instead of being clipped at the bottom of the table.

### Web app

- **Maximize** moved to the start of the status bar, centered under the rail.
- **Fixed:** A remembered file that the browser never answers for no longer stalls **Opening your files…**.

### Browser extension

- Responses open with the shared viewer, keeping sorts and filters across views and offering **Show only this**.

### Agent's chat

- **Ctrl+S** saves edits, invalid aui files are reported above the document, and markdown files open as pages.

## [0.24.0] - 2026-12-31

### Aui in an agent's chat (local MCP app)

Ask Claude to show you a data file, and it opens in the conversation: tested in Claude Desktop, and in Claude chats in Orca. Files remain interactive and editable inside the chat. Opening it sends the agent only the file's name. What you change and save is reported back to the agent.

```sh
claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui
```

- The plugin sets up both the chat and the agent skill. For Claude Desktop's Chat tab, see the [chat guide](https://github.com/FreHu/arbitrary-ui/blob/main/docs/chat.md).
- With **Edit** on, changes wait until you save them all at once. Nothing is saved when the same line has changed in the file since.
- Images, embedded files, and links to other files in the same repository work in markdown documents.
- The agent skill has been shortened, and it now leaves simpler tasks that aui can also do to the agent's own scripts, as it doesn't add much value there.

### Units

- Totals, sorts, filters, charts, and formulas read the unit in a field beside each number, so `4 ms` and `2 s` no longer total 6.
- Weights, lengths, areas, volumes, speeds, frequencies, and temperatures convert, such as kg with lb, or °C with °F.
- Units in a heading's brackets are recognized, as in `Wait (ms)`.
- `pause_s` counts as seconds beside a column such as `wait_ms`.
- Durations with a space, such as `4 ms` or `1 h 30 min`, count like `4ms`.
- Any number column can be given a unit under **Unit** in **Column settings…**, or with `sourceUnit` in the aui file.

### Everywhere

- **Column settings…** separates what is in the file from how it is shown, and each default shows where it came from, such as `kg, from the name`.
- Values in JSON lines files can be edited in VS Code, Orca, DeepSeek Harness, and an agent's chat. The web app can't edit them for now.
- Dates that don't exist, such as `2026-02-30`, stay as written with a warning mark, and no longer overflow to a day in March.
- Averages of money keep the currency's decimals, so an average reads €598.86, not €598.864.
- The outline now always shows values as written in the file.
- Details in square brackets in syslog lines show as columns, and can be searched, filtered, and masked.
- An empty file opens with a note that it is empty.
- One search in the toolbar covers the preview, the outline, and the structure.
- Screen readers announce a table's name and size, which item a cell belongs to, and what is left after filtering.
- **Fixed:** A short CSV line after a blank one could be read as the heading of a new table. A mask on its column then didn't cover it, so its values could end up in an export.
- **Fixed:** Stripe amounts in forints showed 100 times too high, and amounts in disputes and other less common Stripe objects were not converted from cents.
- **Fixed:** Search now scrolls to a match in a column that is out of view.
- **Fixed:** Accented CSV headings such as `číslo` get a capital letter like the others.
- **Fixed:** Exported pages no longer start with empty space at the top.

### Web app

- A comparison stays open after a reload, with **Swap** and the way items are matched.
- **Fixed:** A file opened once keeps its name after a reload.

## [0.23.0] - 2026-12-29

You can now edit nearly any markdown file, and far less is left out without a word.

### Editing

- Markdown files with HTML, comments, badges, or masked fields (outside the mask itself) can now be edited.
- With **Edit** on, hidden parts between blocks show as dimmed lines you can edit.
- Opening a markdown block keeps the page still and dims markdown syntax like `**`.
- **Add a column after this one…** and **Rename the column in the file…** use their field instead of opening a separate one.
- A number list like `[ 1, 2, 3 ]` opens as one field.
- An unclosed code fence or `$$` block closes automatically when you save.
- Wrapped table cells stay wrapped while you edit, and rows grow as you type.
- **VS Code:** `F1`, `Ctrl+P`, and `Ctrl+Shift+P` work inside table fields without losing focus.

### Reading markdown

- Text in angle brackets like `List<int>` shows as written instead of disappearing.
- Images beside text or other images sit in a row and wrap.
- Hidden text in markdown (like html comments) is counted above the page; **Show them** reveals it dimmed.
- Invalid front matter shows as written under its error and line number.

### Numbers and money

- Amounts like `$9.50` stay as written and count in totals, filters, charts, and sorts.
- Grouped numbers like `1,120` count in CSV and markdown cells everywhere.
- An odd cell no longer changes other numbers in the column, so `1.10` stays `1.10`.
- Ambiguous prices like `$45.125` wait for a decimal separator to be chosen instead of totaling.
- Averages show one extra decimal, so `$10`, `$20.50`, and `$5.25` average `$11.917`.
- Range filters accept values like `1h`, and figures show how many cells were skipped.
- Groups with mixed currencies like `€64.00 · $26.00` never copy as one combined sum.
- Number and date formats (user display setting or the file's) show more options and can be searched.

### Less left out without a word

- Excel files show formulas without saved results dimmed, such as `=B2*C2`. Aui does not evaluate them or convert to its own formula.
- Compared tables list one-sided columns beside the counts, such as `Column IBAN removed`.
- **Download**, **Items as…**, and exported plain text include columns hidden automatically.
- Options and formulas warn on missing fields like `sum(lines[].prce)` with the closest match.
- **One item for each** counts items left without a row above the table.
- JSON Schema validation now reports broken `not`, `contains`, `dependencies`, `dependentRequired`, and `propertyNames` rules.
- Saved chart images keep axis dates, values, titles, counts, and notes like `First 40 of 55`.

### Web images and your data

With a site allowed, a file's formulas or styles could send it values from your data without asking. These edge cases matter only if you opened a hostile crafted aui file with a link template - unlikely given the current user numbers.

- Addresses built from your data by formulas ask first, even when their site is allowed.
- Pictures loaded by a file's own CSS ask first, even when their site is allowed.

### Command line

- Commands stop after 60 seconds unless you change it with `--time-limit`.
- `report` adds `timeZone` information to the output when figures depend on the local clock.

### Smaller changes and fixes

- A final row labeled `Total` with every cell filled counts as a totals row.
- Items without a date group as **No date** in tables, charts, and `report`.
- **Text size** in **Settings** reads "Small, Medium, Large, Larger", not "Small, Default, Large, Larger"

#### Fixes

- Weekday filters like `{ "weekday": 7 }` keep date-only columns.
- `.log` files starting with `[INFO]` open as logs instead of failing as JSON.
- Values like `lint:markdown` stay text instead of becoming markdown.
- Text ending in a file name like `taken again, with og.png` stays text.
- Paths and repositories like `git@github.com:a/b.git` no longer become email links.
- The outline list opens beside its rail on wide headings.
- Callout and panel dropdowns match the page theme.
- Pressing `E` in an open dropdown leaves **Edit** on.
- `Alt+Enter` in a field starts a new line instead of jumping to text.
- Renaming a markdown block to a name already in use is refused.

## [0.22.0] - 2026-12-28

### Formulas and cents

Formulas, or more precisely, the data types behind them, were reworked, and a lot of things compute sensibly now, like:

- On a €19.99 order stored as `1999`, a fee of 2.9% and 30 cents (`total_cents * 0.029 + 30`) reads €0.88 instead of `87.971`.
- Adding a plain number to an amount uses its unit, so `price + 5` adds €5.
- Cents add to whole amounts (`total_cents + shipping_fee` gives €24.99).
- Columns like `shipping_cents` read €7.50 instead of `750`.
- Groups and conversions show whole amounts: €24.99 becomes $27.49 at `1.1`, not $2,748.90.
- Range filters on cents take shown limits: `20` keeps €20.00 and up.
- `multiplier` replaces the factor a name implies: `total_cents` with `0.01` reads €24.99, not €0.2499.
- A sum that could mean two things is refused, and the message says what to write.

### Mixed columns and totals

- One `0` among timestamps no longer breaks totals or formulas.
- Totals say how many items they left out.
- Dates or amounts among `"unpaid"` notes keep totals, charts, and from–to filters.
- Money totals show extra decimals only when most items do (`$19.99` and `$1.23456789` total `$21.22`).

### Dates and durations

- A column like `20240105` works in formulas as the date it shows.
- The later of two dates is a date, even in different spellings.
- `shipped_date - order_date` on `20240301` and `20240228` gives two days instead of `73`.
- With times in Unix seconds, `finished_at - started_at > 600` finds what took over ten minutes.
- Dates typed with dots read day first unless the language puts the year first.

### Files

- VS Code reads aui files, schemas, and CSS saved in UTF-16.
- A masked YAML or JSONC file keeps its comments in a zip export.
- Compared files sharing a name show their folders (`staging/logo.png`).

### Settings, keyboard, and smaller changes

- **Settings** gets larger headings with icons and a **Saving and exporting** section.
- Compared translations keep placeholder colors and show each description once.
- **Enter** and **Esc** no longer end fields during Japanese or Chinese input.
- **Ctrl+B** and **Ctrl+K** keep Markdown links and web addresses intact.
- **Alt+Left** and **Alt+Right** go back and forward.
- **Go to…** and `/` ignore accents.
- Code block buttons sit beside the scrollbar.
- Labels like `HTML` or `SQL` follow a cell's text.
- `set` warns when a new date turns others into text.
- Many texts are clearer.

## [0.21.0] - 2026-12-27

### Excel workbooks

Values show as in the sheet, so `6.7%` no longer reads `0.067`.

- Cells keep their formatting, with minus signs on negatives and `0` for zeros. Workbooks from web apps (like SheetJS) keep theirs too.
- Errors show codes like `#DIV/0!`, hours past a day read `37:30`, and impossible dates show as numbers.
- Hidden sheets, columns, and rows are marked and faded; comparisons keep each side's formatting.
- Charts, pictures, text boxes, and comments that are not shown are listed above the document. A workbook with a chart sheet now opens, without that sheet.
- Password-protected workbooks are reported as protected, not old `.xls` files.

### File locale

You can now pick one country's style for every column.

- Pick **Numbers and dates in the file** beside **Save view**, or set `sourceLocale` inside `"$"`. Override one column with **Decimal separator** or `sourceDecimalSeparator`:

```json
{
	"$": { "sourceLocale": "de-DE" },
	"weight": { "sourceDecimalSeparator": "." }
}
```

- Covers CSV, Markdown, XML, and text in JSON, YAML, and TOML, identically in browsers and the command line.
- Mismatches stay as written and skip totals, listed by column above the document. Filters, labels, colors, and copies keep the original text.

### Totals and formulas

A `total_cents` column of `19.99` and `5` totaled `2,499`; it totals `24.99` now, keeping units like bitrates or weights.

- Text durations, percentages, and grouped numbers (`PT45M`, `9%`, `1,234.50`) total, filter, chart, and sort by value.
- Text prices in several currencies total separately; empty chart groups leave a gap, not `0`.
- Totals and averages show up to six exact decimals; `multiplier` scales cells and totals alike.
- Formulas compare and add text durations, percentages, and amounts (`actual > planned`, `start + planned`), suggesting `price * (tax / 100)` when multiplying by percentages.
- `check` compares values by meaning, not spelling.

### CSV warnings

- Rows switching from commas to semicolons mid-file warn with the line number, including under a title line.
- Numbers like `6,420` that could be thousands or decimals show the same warning as `1.420`.

### IP addresses

- IPv4, IPv6, and ranges like `10.0.0.0/8` are detected automatically, or set with **Format** › **IP address** (`"format": "ip"`).
- They sort by address, match across spellings, and are no longer read as numbers.

### Smaller changes

- **Export > Data and settings, zipped:** a masked CSV, YAML or JSON lines file stays in its format instead of becoming JSON.
- Editor fold arrows match the table chevron.
- In the web app, **Back** returns to the landing page in one click.

### Breaking changes

- **Exported JSON Schemas:** Removed more overengineering on masked values - masks cover data only, so exports keep the schema as written (`examples` and `default` included). Remove sensitive values from the schema first.
- **Chip CSS:** `.au-chip[data-value='cancelled']` no longer matches; use `tones` or `scale` in the aui file.
- **`kindOf` on digits in text columns:** Returns `"text"`, not `"number"`. Set `"format": "number"`, or drop the check.
- **`+` on text durations or percentages:** Adds instead of joining; set `"format": "text"` to join.
- **Versions:** Columns ending in `release` put `1.10` after `1.9` (`"format": "text"` or `"number"` overrides). Other text decimals sort by value (`"format": "version"` or `"text"` overrides).
- **Semicolon CSVs with `1.420`:** Read as `1.42` before and now stay text (even beside `950`). Set `sourceLocale` or `sourceDecimalSeparator`.
- **Ambiguous text in formulas:** `+`, `<`, and `>` on `6,420` acted letter by letter before and now fail. Use `replace()` as suggested, or set `sourceLocale` or `sourceDecimalSeparator`.

## [0.20.0] - 2026-12-27

### Comparing

You no longer need two saved files to compare data in the web app.

- Click **Compare with…** to compare the open document with the next text you paste or file you open.
- Paste a second text of the same kind, and **Compare** above it puts both side by side.
- Click a side's name under **Comparing** to **Rename…** a pasted text or **Open alone**.

### JSON Schema

One schema can now cover many files, and VS Code can load schemas from the web. The command line makes no network requests.

- Set `schema` inside `"$"` in an aui file or `aui.json` to share one schema across many files. See the **One schema for every month** example.
- Give `arbitrary-ui infer-schema` several files to write one schema that fits them all, along with the `aui.json` entry to paste.
- In VS Code, **Make JSON Schema from the Data with Arbitrary UI** runs from the Explorer for several files and offers to update `aui.json`.
- In the VS Code preview, web schemas load from sites in `json.schemaDownload.trustedDomains` when `json.schemaDownload.enable` is on and the workspace is trusted. Other sites offer **Load schema** and ask first.
- Improvements to schema inference.

### Access tokens

Paste a JSON Web Token to read its header and claims. The signature is not checked.

- A token opened alone shows its header and payload, whether pasted bare, wrapped over lines, behind `Bearer` or cut short. An encrypted one shows its header.
- Two tokens compare claim by claim.
- Standard RFC 7519 and OpenID Connect fields are named and checked by a built-in JSON Schema.
- Exported pages leave out the signature, though claims and unsigned tokens still go in.
- In the web app, a pasted token alone or a comparison containing one is not kept for the next visit.

### Phones

- **Paste** on Home opens clipboard text with a tap, or opens a field for long-press paste if the browser refuses.
- On a slow network, the web app opens its cached copy instead of waiting for the server.
- Touch targets for buttons, menus and filters are larger, while table columns stay narrow and keyboard shortcuts stay hidden.
- Column and field menus show the field's description at the top, since hover tooltips don't work on touch.
- Narrow comparisons place the new value under the old when two columns won't fit.

### Editing

- **Ctrl+S** saves text you are still typing in an open field, in the web app and in VS Code's **Open With…** tab. DeepSeek Harness writes an open field when its tab closes, and Orca writes one before it saves.
- In the web app, leaving a file with unsaved edits asks **Save**, **Don't save** or **Cancel**, including text still in an open field.
- With **Edit** on, a list of objects in JSON has **Add item** and **Delete item**, and new items stay visible even under a filter.
- Typed dates follow their column's day and month order, and typed numbers respect your language's grouping and units.
- Clicking a read-only value says why it can't be edited, and the pencil turns off when nothing can change.

### Exported and printed pages

- Exported pages include a plain HTML copy of your data. Viewers without scripts, such as the iPhone's **Files** app and Android's **HTML Viewer**, show that instead.
- Damaged exported pages and pages that fail to start show that plain copy under the error message.
- Exported pages also check embedded files against their own schemas, and the plain copy reports how many values break the schema.

### Charts over dates

- Column charts over dates leave empty space for missing days, weeks, months, quarters or years. When columns would get too narrow, they sit side by side with a note.
- Line charts over dates place points on the calendar with dots on both sides of gaps. Items without a date appear in a note under the chart instead of as the last point.

### Breaking: every aui file setting goes inside `"$"`

`files` and each entry's `match` are now read only inside `"$"`, in an aui file and in a folder's `aui.json`. Every other key names a field, whatever it is called or holds.

Before:

```json
{
	"files": [
		{
			"match": "statement-*.csv",
			"$": { "sort": [{ "by": "date" }] },
			"iban": { "mask": "ends" }
		}
	]
}
```

Now:

```json
{
	"$": {
		"files": [
			{
				"$": { "match": "statement-*.csv", "sort": [{ "by": "date" }] },
				"iban": { "mask": "ends" }
			}
		]
	}
}
```

### Fixed

- **Fixed:** a broken `aui.json` or compared file's aui file let command-line commands put out masked values; `export`, `report`, `select`, `search`, `add-fields` and `diff` now stop.
- **Fixed:** from 0.17.0 to 0.19.0, the web app did not check plain JSON files against their schema.
- **Fixed:** printed tables lost their column names and small charts after the first page in 0.19.0.
- **Fixed:** whole numbers of about 16 digits or more, such as IDs, were rounded when edited; they now keep every digit.
- **Fixed:** a value that broke two schema rules was counted twice across exports, the command line and **Structure**.
- **Fixed:** long decimals lost digits in comparisons, and tables reordered columns when cells in the first row were empty.
- **Fixed:** compared `aui.json` files were applied as options instead of shown as data, including in VS Code.
- **Fixed:** files named `#2024` and `2024`, or repeated names, could drop a side or swap headings in a comparison.
- **Fixed:** `.txt` files and lone aui files were skipped when picked, and one unreadable file stopped the rest from opening.
- **Fixed:** remembered files shown together were copied into web app storage; they now stay out and close when forgotten.
- **Fixed:** **Files** could open blank or under Home on a refresh, and a slow start replaced files you had just opened.
- **Fixed:** on phones, popups closed when the keyboard opened or the phone rotated, search scrolled off screen, and buttons spilled past edges.

## [0.19.0] - 2026-12-24

### Export in VS Code and DeepSeek Harness

**Export** on the toolbar saves what you see, including view changes and masks, and unsaved text in VS Code.

- **Interactive page**: one HTML file that opens offline and still sorts, filters and charts.
- **The data with the added columns**: a copy with computed, nested and converted columns written in as fields.
- **Data and settings, zipped**: the data, its settings and the files the document names.

### Formulas and units

`wait + pause` with 4000 ms and 2 s gives 6 s, where it gave 4,002.

- Time, bitrate and percentage columns convert by an exact factor, including written times and spans between dates. Units without one exact factor, such as kg and lb, fail and name both units.
- `*` and `/` never convert, so a formula that converts by hand gives what it gave.
- A formula column keeps its inputs' multiplier, unit, decimals and date format where the arithmetic preserves them. A manual conversion such as `wait / 1000` clears them.

### Warnings for damaged files

- Every command-line command that reads a data file prints the same warnings on stderr as the page shows, and `report` and `expr` list them in `warnings`.
- Exported pages show the same warnings for the document, its embeds and compared files, in the page's language.
- In a JSON-lines file, a record cut short is named by its line (**JSON, cut short:**) on the page, on the command line and in exported pages.

### Masking

The agent started severely overengineering on the masking feature, which has been simplified to what it originally meant to be. The "redact  the values everywhere" sounds reasonable but has infinite edge cases in practice.

- A mask belongs to a field or column and hides that field's values, nothing else. The same value written in another field, a heading, CSS or a file name stays as written.
- Queries see the mask, not the real value, and the search note now reads **Only the mask of a masked value is searched.** The command line's `set` is the exception: it edits your own file and finds by the real values.
- Most of the overengineering never made it to a released version, but the obscure 0.18.0 Parquet summary fix is taken back, so a masked Parquet column shows its lowest and highest values in the **Columns** summary again. To hide them, mask `min`, `max` and `values` by name, or an entry by its place such as `"$.columns[2]"`.

### Everywhere

- Nothing exports while the document or a file it needs can't be read.

### Fixed

- **Fixed:** `28,893` beside `188` in a Markdown table was read as text, so formulas failed on those cells.
- **Fixed:** a workbook named `.csv` was misread in `report`, `export` and comparisons.
- **Fixed:** a zip export saved text files in other encodings, such as `windows-1250`, as UTF-8.
- **Fixed:** text typed while a VS Code preview opened did not show until the next key.
- **Fixed:** **Make JSON Schema from the Data with Arbitrary UI** ignored unsaved edits.
- **Fixed:** `arbitrary-ui infer-schema` ignored the aui file, so options such as `header` did not apply.
- **Fixed:** money objects ignored their column's `multiplier`.

## [0.18.0] - 2026-12-23

### Todo lists in Markdown

You can keep a todo list right on the page, with the keys you know from other editors.

- **Tab** nests an item, **Alt+Up** and **Alt+Down** move it with everything under it, and **Enter** on an empty item leaves the list.
- **Ctrl+Shift+9** turns a line into a todo, then checks it. Typing `[] ` starts one too.
- Paste several lines, and each becomes an item.
- **Add item** stands under every list, and **Delete done items** clears what is finished.
- On a phone, checkboxes are easier to hit, and buttons nest and move items.

### Edit is one mode

**Edit values** is now called **Edit**. It says whether you are reading or editing, and stays as you left it from file to file.

- **A double-click no longer changes a value.** With **Edit** off, nothing on the page changes the file. Click the pencil or press **E** first.
- **Esc** in a Markdown field keeps what you typed. **Ctrl+Z** takes it back.

### Files beside a document reload

When another program saves the CSS, the aui file or the schema beside an open document, the page shows it within about a second. This is new in the web app and DeepSeek Harness.

### Everywhere

- **F2** changes the column heading you point at.

### DeepSeek Harness

- To get the plugin and its updates from **Discover**, add `https://ui.arbitrary.one/dsh/index.json` under **Custom plugin indexes**.

### Fixed

- **Fixed:** `6,420` was read as 6.42 in Markdown tables and in tab- or semicolon-separated files.
- **Fixed:** on a touch screen, tapping another paragraph or the pencil dropped what you had just typed.
- **Fixed:** with a broken aui file, an export held the values it was meant to mask. Nothing is exported now until the file is mended.
- **Fixed:** masked columns of a Parquet file showed their lowest and highest values in the **Columns** summary, on the page and in exports.
- **Fixed:** a page exported from a partly read file didn't say that rows were missing. You are warned first, and the page says so.
- **Fixed:** a Parquet file in a zip export was JSON under the Parquet name. The zip now holds your file, and every export that changes the format says so.
- **Fixed:** in VS Code, letters typed right after **Tab** were lost.
- **Fixed:** an extra `}` in a file's CSS restyled the app around the preview.
- **Fixed:** the plugin was missing from Orca's directory since 0.14.0, so people there got no updates.

## [0.17.1] - 2026-12-23

### Everywhere

- **Fixed:** while editing, going from one field to the next could close the new one with “The text changed under the open field, so it closed.” and drop what you typed. This happened in VS Code, and in the web app with Markdown files past 8 KB.
- **Fixed:** in Markdown files with Windows line endings, clicking the last item of a list no longer makes the list vanish from the page, and changing one item no longer rewrites the line endings of the whole list.

### DeepSeek Harness

- **Fixed:** typing “e” in a paragraph no longer turns **Edit values** off. Typing `?` no longer opens the list of keys, and Ctrl+Z in the search field no longer undoes a change to the file.

## [0.17.0] - 2026-12-23

### Fixed: work lost in the web app

- Options, CSS, and a schema you typed stay when you reload files in another encoding, go **Back** to compared files, or reload the page.
- Options typed just before opening another file or example are saved.
- Sorting, hidden columns, and other view changes stay when you reload the page with pasted text, and going **Back** to compared files keeps the encoding you picked.

### Concurrent edits

- **Save view** keeps changes another program wrote into the aui file or the folder's `aui.json` since you opened the data, instead of writing over them.
- Options, CSS, or a schema typed in a tab are not written over a file that changed on disk; you are asked which version to keep.
- Options, CSS, and a schema you typed stay when the data changes on disk, even before they are saved to a file.
- **Fixed:** when another program modifies the file while you are editing, your edit and Ctrl+Z stay on their original row (if that row itself changed, nothing is written and you can copy what you typed).

### Changing values

- More places are editable in place: object fields (including JSON, YAML, and TOML files), expanded table items, and card values can all be edited like table cells.
- Metadata lines written above a CSV table (such as key-value header lines) can be edited.
- Files with masked values can be edited, except the masked values themselves, which stay read-only and explain why.
- With **Edit values** on, clicking a read-only cell explains why it can't be edited.
- **Fixed:** a value that can't be edited because of its file format now says so, instead of saying it isn't stored on its own.
- **Fixed:** with **Edit values** on, clicking a computed column no longer opens an empty editable field (it explains why it can't be edited).
- **Fixed:** double-clicking a boolean in a table flips it once, rather than flipping it twice back to its original value.

### Keyboard navigation and selection

- With **Edit values** on, Tab stops at each editable value outside a table, and Enter opens it.
- With **Edit values** on, dragging over a cell selects its text rather than opening the edit field.
- In a multiline text edit field, **Alt+Enter** starts a new line and **Enter** saves the edit.
- **Fixed:** pressing Tab from a table cell no longer gets lost at a column shown on a line below the item.

### Tables: long text

- **Unified display of long text in cells:** whenever a cell truncates text, an arrow opens the full text in a row below (previously some texts unfolded inside narrow cells and made rows very tall).
- Read-only views (such as exported pages) and touch screens (which have no double-click) don't need to distinguish clicks for editing, so clicking or tapping anywhere on truncated text still expands it without needing the arrow.
- **Expand** in a column's menu opens every expandable text in the column, not just texts over 280 characters or four lines.
- **Fixed:** editing a table cell with line breaks no longer strips them.

### DeepSeek Harness plugin

- New host: **Arbitrary UI** opens data and audio files in DeepSeek Harness document tabs by default, and is offered in the viewer menu for Markdown, image, video, and PDF files.
- Reads aui files (including the folder's `aui.json`), CSS, JSON Schema, and song lyrics beside the data, as well as embeds and images in Markdown and links to other workspace files.
- **Edit values**, **Save view**, **Read all**, and the toolbar's saved display settings work as in the other hosts.
- Mistakes in an aui file are reported above the data, and **Save view changes automatically** in display settings turns **Always save** back off.

### Fixed: wrong figures

- The median of dates written as digits (such as `20231231` and `20240102`) is computed as a date (`Jan 1, 2024`), not by averaging the raw digits as plain numbers (`20,235,666`). Column summaries count digit dates as dates too.
- A CSV file without a header keeps its first row as data when its numbers use digit grouping:

  ```csv
  Prague;1 004,40;x
  Brno;2 100,00;y
  Ostrava;3 050,10;z
  ```

- Sizes, units, and percentages written as text (such as `"sizeBytes": "1048576"`) format the same way as numbers (`1 MB`).
- The text editor's tooltip checks the whole column before guessing a value's type: `0.8` in a `probability` column that also contains `3.5` shows as `0.8`, rather than being read on its own as a 0–1 fraction (`80%`).

### Fixed: comparisons

- **Matching list items by key**
  - Lists inside compared files match by key like top-level lists: adding a line at the top of an order shows one difference rather than shifting every line below it.
  - Reordered keyed lists compare as equal; lists of plain values (such as tags) still compare in order.
  - Automatically chosen keys must actually match across both files, so changed prices or addresses read as edits instead of remove-and-add pairs, and freshly generated IDs no longer hide other changes.
  - A positional field such as `lineNumber` yields to a SKU or other identifier; a unique text field whose name isn't recognized as an ID (such as `EAN`) is still used when its values match across both lists.
  - Lists with nothing in common (such as translated strings) compare by position.
  - Items in lists without a key are no longer treated as removed and added when only their internal field order changed.
- **Rules and expected changes**
  - `[1]` and `["1"]` inside a single cell always differ, even when a compare rule applies.
  - `arbitrary-ui diff` accepts expected changes saved in the app on items inside nested lists, and an expected change on one item of a plain list (such as tags) shows as expected.
  - An expected change saved for item 1 no longer hides the same change on the second item, and a rule targeting a position (such as `$.*.lines[0]`) no longer hides an item inserted there by the second file.
  - A `compare` rule on `"$"` (the whole document) in a compared file's own aui file now applies.
  - **Only here** on a field of a list item sets the rule for that field on every item, rather than targeting one item and warning that it matched nothing.
  - Options set on a field by name and by path both apply in a comparison (as when opening the file alone), instead of dropping the first one.
- **Same results in the page and `arbitrary-ui diff`**
  - Both report the same differences: the page no longer misses a changed `"a.b"` when `a` also holds `b`, flags objects whose keys are reordered, or flags every item in an unordered list after one item is added.
  - Nested lists pick the same key field in both places.
  - **Copy differences…** and `arbitrary-ui diff` list expected changes that didn't happen, matching the page.
  - `arbitrary-ui diff --format patch` properly removes a field named `constructor` (previously it wrote a patch entry without a value).
- **Reporting and masks**
  - Comparisons report what they leave out: non-text entries in Android string resource XML files (such as `<color>`, `<dimen>`, `<integer>`, and `<bool>` in `strings.xml`), duplicate keys, values equal only as text (`1` and `"1"`), and files whose parsed data matches despite different text. `arbitrary-ui diff` also reports how many differences rules skipped.
  - A mask on a field name with surrounding whitespace hides the field in a comparison alongside a `compare` rule, rather than exposing the other file's value in full.

### Fixed: app link

- The VS Code preview and Orca plugin no longer show the **Arbitrary UI** app link under the document; they are official builds of Arbitrary UI, not embeds.

### Fixed: masks

- Exported pages mask every included file, including embedded and compared files (previously masked values could be read in the page source).
- In a comparison, a mask in one file covers that field in every file, and the stricter mask wins across all aui files so a weaker folder or comparison mask cannot partially expose a redacted value; differing masked values still show as changed.
- A mask on `"$"` hides the whole document, and masks on computed columns and data blocks in Markdown work too.
- A folder's mask on a specific item (`$.items[0].email`) or on a string entry in Android string resource XML files (such as `strings.xml`) hides it in every compared file.
- Unused masks (such as a misspelled field name) are reported above the document and during each export, including masks in an embedded file's own aui file; unused masks in a folder's `aui.json` are also reported during export.
- A schema inferred from the data lists only the type of a masked field, not its values.
- No search matches masked values, and every search notes that masked values are skipped (the web app previously listed them in plain text).
- With **Show only this** or `arbitrary-ui select`, two differing masked values still show as changed.

### Everywhere

- Clicking the document's heading edits it, and **Document heading…** beside **Save view** adds one.
- **Tiles**, beside **Table** and **Cards** above a list with images, displays each item as its thumbnail and name.
- **Show below the row, closed** in a column's menu keeps the line under each row collapsed until clicked.
- **Page controls** can be turned off in display settings to render tables as one long scroll (printed output stops at 1,000 rows and says so).
- The prompt to load images from the web matches the styling of other notices and stacks its buttons below the text in narrow panes.
- Tooltips that merely repeat visible text now appear only when the text is truncated.
- **Fixed:** choosing **Show them** for images from the web applies only to the current document, not the next one.
- **Fixed:** column totals account for the column's `multiplier` option.
- **Fixed:** in a Markdown table, each cell opens its own link (cells with the same label, such as "Open", previously all went to the last row's link).
- **Fixed:** **Show only this** works on keys such as `dist-tags`, `$ref`, and `@type`, and copied paths quote them so `arbitrary-ui select` and `set` accept them.
- **Fixed:** in the **Structure** pane's **Objects** view, **Find** reaches matches past the 24th item of a list, as does **Overview** for fields.
- **Fixed:** filtering from a cell's menu returns to the first page.
- **Fixed:** clicking a boolean in a JSON or YAML table explains why it couldn't be changed.
- **Fixed:** scrolling a table with page controls turned off (`pager: "none"`) and rows of uneven height no longer freezes the page or replaces the table with raw text.

### Exported pages

- Formulas that read `today()` or `now()` pin to the export date and time, with a note at the bottom of the page, so values like ages don't drift even though the exported data cannot change.
- **Fixed:** SVG images in Markdown and data now display, including in VS Code.

### Web app: folders

- New file, new folder, renaming a folder, replacing a schema, and **Start over** now use the app's own dialog rather than browser popups; invalid or taken names show an error inline and keep the dialog open.

### Fixed: web app

- Opening a view exits **Fill the window** when that pane would hide it (clicking a file while **Files** fills the window, Alt+click into text, Alt+1–4 to toggle panels, or going **Back**).
- Going **Back** after an Alt+click restores the previous panes, scroll position, and selection, not just the URL.
- On a phone, tapping an active panel icon returns to the document, and **Files** stays visible after rotating upright with **Files** open beside a document.
- Unreadable files opened from Home are named there with the error, instead of failing silently.
- Metadata removed from a file (such as camera, date, or artist) is also cleared from the **Files** columns.
- Paths in a folder's `aui.json` now apply to files compared from that folder.
- Two folders dropped together in Firefox or Safari keep their names, keeping identically named files separate.
- Returning to the window or canceling a dialog no longer causes an open folder to flicker, briefly drop its **Changed** and **Size** columns, or flash a file-listing message.

### Comparisons

- Translation files compare in Ruby on Rails (`en.yml` with texts under `en`), i18next (`en/common.json` beside `cs/common.json`), and Android string resource XML (`values/strings.xml` beside `values-cs/strings.xml`) layouts, showing missing texts and mismatched placeholders like `en.json` and `cs.json`.
- Compared files that share a filename are distinguished by their folder paths.
- `arbitrary-ui report` accepts multiple files and reports on their comparison (such as all languages of a project).
- **Match items by**, in a field's **Compare** section, picks how items of a nested list are matched (by field, all values, or position), and **Save view** keeps the choice.
- **Fixed:** a language is no longer flagged as missing plural forms it doesn't have (such as Czech's `few` in English).

### VS Code

- **Fixed:** in a file with mixed line endings, edits apply to the cell you changed rather than the one beside it.
- **Fixed:** files are detected by content rather than filename extension (for example, a workbook saved as `export.csv` opens as sheets); this also applies in DeepSeek Harness.

### Browser extension

- CSV and TSV responses are listed alongside JSON, TOML, and XML in the side panel and DevTools.
- **Fixed:** response bodies are read only while the panel is open, instead of reading the first responses on an allowed site before checking.
- **Fixed:** non-UTF-8 responses decode using the charset declared in their content type.

### Orca

- **Fixed:** pages no longer offer to load images from the web, which Orca blocks.
- **Fixed:** changing a setting in one tab is no longer lost when another setting is changed in a second tab.

### Command line

- **Fixed:** `export` and `report` warn about invalid formulas, and `export` warns about missing fields.
- **Fixed:** `set` suggests valid path syntax, and `report` lists the columns of a one-row CSV.
- **Fixed:** aui files, CSS, and schemas with a UTF-8 byte order mark (such as files saved by Windows PowerShell) are read instead of stopping commands.
- **Fixed:** `search` and `select` print paths that `select` and `set` accept for keys such as `dist-tags`.

### `<arbitrary-ui>` tag

- Unused masks in `options` are logged to the console.
- **Fixed:** `localFile` never requests files outside the document's folder.

## [0.16.0] - 2026-12-22

### Fixed: files changed

- Saving a file that isn't UTF-8 no longer turns it into UTF-8 when you type a character its encoding lacks. JSON, YAML, TOML and XML take their own escape (`\u0159` for `ř`); for a CSV or Markdown file, the app asks before it saves as UTF-8.
- In VS Code, **Edit values** no longer writes `?` for such a character.

### Fixed: comparisons

- The table of a comparison sorts again by a click on a heading. Its cards, grouping and column order work too.
- Two lists compare by their key even when some items lack it, such as the rows for extra images in a shop's product export.
- Lists without any key are matched by what their items hold, not by place.
- A `compare` rule whose `by` can't be used now says why, in the app and on the command line. It was ignored in silence.
- **Items matched by** offers **all their values**.
- **Copy differences** and `arbitrary-ui diff` write numbers with the decimals of the file: `16.90`, not `16.9`.

### Exported pages

- **Exported pages use the fonts of whoever opens them.** To carry Inter and JetBrains Mono as before, turn off **Export with system fonts** in Settings, or use `--fonts app` on the command line.
- The page of a small table goes from 2.2 to 1.4 MB, or to 1.6 MB with the app's fonts. It leaves out code that only the apps use, such as the Markdown editing field, and packs its styles.
- **Large exported pages take far less room.** The page of 100,000 orders goes from 5.8 to 2.6 MB, and free text shrinks by about a quarter. About 200,000 short rows now fit in a GitHub pull request artifact, up from 48,000. Exporting a million rows takes about 4 seconds longer.
- A page that is damaged, or was cut off in a mail, says so. It used to stay blank.
- A dark page no longer shows light while it opens.
- Columns and diagrams get their width from the font they show in. They used to come out a few pixels off.

### Fixed: exported pages

- Saving an open exported page from the browser no longer stores the document again. The table showed three times in the copy, and a 2 MB page grew to 6 MB.

### Fixed: wrong figures

- Formulas such as `weekday()`, `month()` and `date()` take the day as written for a time with no time zone (`2024-01-02T23:30:00`). Late or early times used to count on the day after or before, depending on your time zone.
- Groups, date filters, charts and medians count such a time on the day its cell shows, in the app and on the command line. `2026-01-31T23:30:00` could land in February, so a monthly sum was wrong. In time zones behind UTC, dates without a time counted a day early.
- A date .NET never set (`0001-01-01T00:00:00`) no longer stops every formula that reads its day.

### Everywhere

- **A scatter plot takes a date across**, on an axis of time. One with no dot to draw says why, on the command line too, and a printed one is no longer cut off.
- A double-click on a table's cell changes it, without turning on **Edit values** first. In the web app and VS Code.
- A number typed over a table no longer opens column menus and moves a column. 1 to 9 still open a column's menu; an arrow key then goes into it.
- New example: **A Shopify product export**, with a price to change by a double-click and the next export compared with it. It takes the place of **Price list changes**.
- Dates with AM or PM in a CSV file (`9/12/2022 10:52:43 AM`) read as dates, so they sort, filter and chart. Where no cell shows whether the day or the month comes first, the month does.

### Markdown

- **Find** searches the files a page embeds, not only their captions, and names the file each match is in. `arbitrary-ui search` does too.
- Placeholders and prices such as `{$name}`, `"$a"` or `US$5` stay text. Two in a line used to turn what stood between them into a formula and drop the dollar signs.

## [0.15.0] - 2026-12-22

### Fixed: files changed and wrong figures

- **Save view** no longer drops some settings from the aui file after you change the view and change it back.
- Editing a file with Windows line ends keeps them. Saving used to rewrite every line of the file.
- Totals, the smallest and the largest value keep the decimals of their column. They were rounded to the first number's: `1` and `2.375` totaled "3", with "2" as the largest.
- The smallest and the largest value count numbers written as text (`"19.99"`).
- A copy with added columns (**The data with the added columns** under Export, and `add-fields`) - fixed `1.50` turning to `1.5`, `1E5` to `100000`, and `1e400` to text.
- `-o` on the command line refuses to write over the data file it reads. Only `add-fields` did, and not when the name was typed in another letter case.

### Everywhere

- **Show only this**, in the menu of a nested object or list, shows that part alone. The path above it (`$ › data › search › nodes`) leads back out, and Save view keeps it.
- **Find** also matches what the page shows, not just the original data: "Paid" for a relabelled status `P`, "Aug 15" for a date, "€1,234.50" for an amount.
- **Find** lists matching field names however many values match. Past 1,000 values it listed none.
- **Find** now marks matches in a document that `select` narrows to one part.
- The table search looks inside nested objects and lists for their values, not their JSON: `id` no longer finds every item with a nested ID.
- A total says when it leaves cells out: "2 of 3 counted" for `10.50`, `12.25` and `about 20`. So do group totals and a column's charts.
- Translations side by side mark the ones with wrong placeholders, such as `{cout}` for `{count}`, and **Wrong placeholders** shows these alone. **Source language** in a column's menu picks the language they are compared with.
- Placeholders in translations are colored, so the words to translate stand out. `"language": "icu"` in the aui file does it for any field.
- Languages named with a made-up region, such as `en_EN`, show side by side as translations.
- **Hide** in a field's menu hides a field of an object, and the same menu brings it back. A field's settings have **Dates** and **Show label**, as a column's do.
- **Save view** keeps a graph opened from a column's menu, and drop-downs above the graph pick its columns.
- **Use the first line as names** and **The first line is data** set by a click whether a CSV file has a header.
- **Split into a list by ;** in a column's menu reads cells such as `gift;priority` as lists.
- **Charts under headings** in a table's `…` menu turns the small charts on or off.
- A Mermaid XY chart keeps the y range its author stated. Where a value goes past it, the axis gets longer and a note says so.
- New `fill(template, row)` formula fills a text's `{holes}` with the item's fields.

### Web app

- A new visit opens the file you had open when you left. Where the browser asks first, Home offers **Reopen**.
- **Alt+click** on a value and the path in the header find the right place in a file with Windows line ends.
- A text above 150 MB opens read-only in the code editor, where typing used to freeze the page.

### Command line

- `add-fields` can leave columns out: `--drop 'price,qty'`, `--pick 'id,total'`, or `--drop-hidden` for every field the options hide. A misspelled name stops it.
- `add-fields` stops at a formula with a mistake, and says for how many items a formula failed. Both used to pass without a word.
- `add-fields` and `expr` work on a list with one item. `--compute` on a file with one order put its column on the order's lines, or found no table.
- `expr --values` prints a formula's value for every item (`[30, null, 20]`), and `expr --root` one answer for the whole file. `--lines` prints one a line.
- `--table '$.orders[].lines'` picks the table `add-fields` and `expr` work on.
- `-` reads the data from a pipe: `curl -s … | arbitrary-ui report -`. Name YAML or Markdown with `--stdin-name orders.yaml`.
- `-o -` prints to stdout in every command.
- `completion <shell>` prints a completion script for bash, zsh, fish or PowerShell.
- `search` finds what the page shows of a value too, marked `"shown": true`, and takes `--locale` and `--tz`.
- `report` counts the cells a figure leaves out (`leftOut`).
- `report` and `diff` list translations with wrong placeholders.

## [0.14.1] - 2026-12-21

### Everywhere

- Markdown with long block quotes or nested lists reads fast again (0.14.0 took up to a few seconds on such a file, and could show it as plain text).

### Web app

- Forgetting a file now leaves none of its text in the browser: a file you opened from disk is read from it each time, never kept as a copy that a later visit shows. Text you typed or pasted is still kept, with its name, so a markdown file comes back as markdown.
- Forgetting one of several files compared closes the comparison.

## [0.14.0] - 2026-12-21

### Everywhere

- TOML files open in every host, as tables and sections like other data, and compare and search the same way. TOML pasted or captured without a file name is recognized when it has a `[table]`.
- **Each word anywhere** in Find now finds the items holding every word, each in any of their values, nested lists included (a file with no list at its top counts as one). "Vienna shipped" finds the orders to Vienna that shipped (used to need both words in one value, so it found nothing).
- Date column summaries pick days, hours, minutes or seconds to fit the span, so a morning of requests gets a bar per hour, and a bar's label ends on its last moment instead of the next midnight.
- Embedded files take the schema and CSS beside them, as when opened on their own.
- A table cell holding an object flags the required fields it leaves out.
- Order, invoice and other record numbers show as written (`40213`, not `40,213`).
- Files compared together put the older one first (before, old, original ahead of after, new, latest), instead of by name.
- A file's CSS stays inside its own preview instead of restyling the app's panes.
- JSON Lines files open without the value-per-line banner.
- A markdown data block shown as code keeps its text as written, and the code view takes the keyboard focus so the arrow keys scroll it.
- PDF files open in the browser's own viewer, with **Open in a new tab**, version and size. Where a page can't frame PDFs (such as GitHub pull request artifacts), it shows a link with the name and size instead.
- Test results (JUnit XML, Jest and Vitest JSON, CTRF and TRX) open as a test report with run counts and a table of every test, failures first, with failure messages under the row and stack traces closed below them.
- New `"detail": "closed"` option in the aui file puts a detail column's line under each row closed under its heading; Find opens it when a match is inside.
- Empty lists and objects no longer show a line of their own in a detail column.
- Messages containing `key: value` inside braces (such as `AssertionError: expected { total: 121 } to deeply equal { total: 120 }`) no longer get mistaken for CSS.
- **Chart** has its own button in the table toolbar instead of sitting inside the `…` menu.
- Parquet files and Excel workbooks can be embedded in markdown (`[Trips](trips.parquet "embed")`, `![[trips.parquet]]`). Workbooks over 3 MB stay a link.
- Exported pages leave out embeds too large to show instead of bundling their bytes.
- Parquet decimals keep every digit instead of rounding (in cells, totals, comparisons, exports and column summaries), and VARIANT columns written by DuckDB 2.0 are decoded.
- Numbers keep their written digits in comparisons, search and JSONPath filters: long decimals differing past the 17th digit are no longer reported as equal, search finds `1.50`, `1e3` and `0x1F` as typed, and JSONPath filters compare and order integers past 2⁵³ exactly.
- Microsecond timestamps in Chrome/Perfetto traces and V8 `.cpuprofile` files read as microseconds instead of dates in 2078. `sourceUnit` now accepts `us`.
- Markup without an XML declaration or extension (such as `Directory.Packages.props`) opens as XML instead of a log.
- Markdown ` ```diff ` and ` ```patch ` blocks strip shared leading indentation after `+`, `-` and space markers.
- New `has(row, 'field')` formula tells a `null` field apart from a missing one.
- Long URLs in link columns use the room the table leaves instead of cutting at a fixed width.
- Keyed table keys containing dots (such as `2.1`) fill their added columns, a `sort` option applies even when its column is hidden or left out of `columns`, and `unnest` parent labels use a stated `title` or a name/path field at any length.
- Heading names spell `GitHub` and `VS Code` as written (`githubUrl` reads "GitHub URL").
- Fixed workbooks failing when a cell style omits `numFmtId`, or losing custom number formats numbered 100–163.
- Missing-file links no longer offer to create empty binary files (only text files), and folder listings without binary files no longer warn about a missing `binary` field.
- Failed markdown embeds show their error instead of staying stuck loading, and music waveforms no longer overwrite a newer file read with an older one.

### Web app

- **Export → Data and settings, zipped** now includes embedded and referenced files (each with its aui file), matching **Export → A page**.
- Links in examples to files shipped beside them open those files with their aui file.
- New **Where it runs** example category with a page per host, plus a **Parquet's awkward types** example page.
- Examples reworked: **Welcome** explains the screen first, and several examples became one page each (**What a JSON Schema adds**, **A schema written from the data**, **Labels in your language**, **Totals across currencies**, **Request timings**, **Options and CSS**). Badges say what each page shows; **Payments by method** and **MongoDB export** are gone.

### VS Code

- Added **Browse the Arbitrary UI Examples** command.

### Browser extension

- TOML responses and pages are captured by their content type, and a block picked on a data file's page (such as GitHub's view of `clippy.toml`) reads as that file. **Open in app** keeps the file's name.

### Command line

- `search --words` matches items holding every word, as Find does, and lists the values that hold them (`parts`).
- `infer-schema`'s comments state a count once instead of repeating it in every note.

- `export` warns when a page exceeds 3.9 MB (past GitHub's pull request artifact limit).
- `export`, `report` and `expr` read embedded Parquet files and workbooks, and print embed warnings in the file's order.
- `export` enforces the license key for `--brand`, `--brand-link` and `--no-brand`, reading `ARBITRARY_UI_LICENSE_KEY` or `license-key` in the config folder.

### `<arbitrary-ui>` tag

- `mountViewer` enforces the license key for `brand` options too.

### Site

- The home page lists PDF under **Works with**, links each host card to its example page, and makes the hero frame dots clickable buttons with keyboard navigation.

## [0.13.0] - 2026-12-20

### Everywhere

- CSV files of several tables (broker statements, Fitbit, Google Analytics exports) show each table under its own tab, with its totals row in the footer instead of counted as an item.
- More real-world CSV exports read as tables instead of text: title lines above a header, statements keyed by section (Interactive Brokers), `[Name]` sections (Illumina sample sheets), bank exports with details above the transactions (mBank, ING), lab instrument exports (QuantStudio, BioTek Gen5) and Amazon settlement reports.
- Legends, footnotes and disclaimers after a CSV table read as notes, not as rows.
- A CSV file that isn't one table shows as its grid of cells instead of plain text, so it still sorts and selects.
- A CSV without a header (top-million site lists, iris) keeps its first row. The aui file's `header` option settles it either way.
- Fixed several CSV readings: an inch mark not doubled at a value's end merging two fields, ZIP codes quoted as text read as numbers, a trailing comma turning empty cells into text, and a stray `\r` at the end of lines from Python on Windows.
- Images, sounds and CSS images from the web load per site: the question offers "Always from this site" or a whole domain, and the settings list the sites you allowed. The page's offer covers images in table cells and CSS too, not only in markdown.
- Find marks matches that a table's filter or search hides, and a button clears that filter or search and goes to the match. Find also opens grouped and split tables to the match.
- Cells holding a list or a record show a chevron, so they read as something that opens.
- Scatter plots of amounts in several currencies draw one plot per currency.
- A `compare` rule in an aui file that matches nothing shows a note, with the path it probably meant.
- YAML merge keys (`<<: *base`) are applied.
- Fixed a filter on a grouped table's column applying twice, once to the items and again to the groups' sums.
- Fixed decimals with more digits than a double holds losing them in `select`, in "Copy with added fields" and through YAML merge keys.
- Fixed the number range filter reading `1,5` as 15 when the number format uses a decimal comma.
- Fixed Parquet's shredded VARIANT decimals and binary values reading as null or garbage.
- Exported pages open in GitHub pull request artifacts.
- A table's "…" menu offers **Group by** and **Chart**, so you no longer have to find them in a column's menu. Chart lists every chart the table can draw, scatter plots included.
- A date column with times of day can show a **weekday × hour heatmap** of when its items happen, with working hours outlined. Clicking a cell filters the table to it. The aui file's option is `weekHours`.
- A scatter plot can change the column across, not only the one up.
- A scatter plot of more than 3,000 points says it shows a sample, and the sample keeps the extremes and outliers.
- Markdown full of block quotes or nested lists opens many times faster.
- Fixed the arrow of an open group in a menu pointing left.

### Web app

- Edit values warns at once when the browser won't let you save the file (hidden folders in your home folder, such as `.claude`), and a refused save says why.
- A data file opened together with its aui file keeps its name, so the aui file's options apply to it.
- **What's new** opens by itself after an update with new features. **What's new** on the Settings page picks after which updates it opens: a major version, new features (the default), every update, or never.

### VS Code

- The web media setting is read only from user settings, so a workspace's `.vscode/settings.json` can no longer turn on loading from the web.
- **What's new** shows in the preview after an update, with the versions since the one it last showed. `arbitraryUi.whatsNew` picks after which updates: major, minor (the default), patch or never.

### Browser extension

- A captured CSV response's `header=present` or `header=absent` content type settles whether its first line is a header.
- **What's new** shows in the side panel after an update, with a setting under **Updates** in the display settings.
- The display settings are always at the top of the side panel, even when nothing is captured.

### Orca

- **What's new** shows over the file after an update, with a setting under **Updates** in the display settings.

### Command line

- `export` warns when a `scatter` or `weekHours` option sits on something that isn't a table.

### Site

- The home page shows the product at work in its first screen, and **Works with** lists every format the app reads.

## [0.12.0] - 2026-12-18

### Everywhere

- Exported pages now carry all files the document embeds or names: embedded files, images, songs with lyrics, custom shaders.
- Seven more Mermaid kinds are drawn: class and entity relationship diagrams, Gantt charts, timelines, user journeys, git graphs and mind maps.
- A diagram too wide for the page gets a pane you can drag and zoom, with a small map.
- Improved performance of big Mermaid diagrams.
- Editing a diagram's code keeps the drawing under it, redrawn as you type.
- Mermaid code blocks now have syntax highlighting.
- Clicking a chart's bar, slice, cell or period filters the table to those rows.
- The `linkTemplate` option is now `link`, which takes a formula: `'https://store.steampowered.com/app/' + appId`. Unlike the old option, a link can combine several fields and start at the opened folder's root, and a mistake in it is reported instead of quietly giving no links.
- Sparklines show only where you ask for them: `view: "sparkline"`, or **Show as sparkline** in the column menu. A list of numbers no longer randomly shows as a sparkline.

- Formula brackets go through a table keyed by id, so `sum(checks[].score)` totals it.
- The theme picker shows what each theme meets (AA contrast, safe for color-blind readers). Slate, Paper, Raw and Terminal now meet AA contrast, in selected and hovered rows and on treemap labels too.

- Fixed TypeScript errors sometimes identified as CSS.
- Fixed a CSV cell opening with a quote that never closes, which could take the rows after it into one cell without a warning. The row now shows as written, and the warning names it.

### Web app

- A file you double-click to open with the installed app opens again (it used to open nothing once the app had remembered it).
- A single file in no data format the app reads, such as an SVG, a text file or a LICENSE, opens instead of being skipped with a JSON error.

### VS Code

- Links with a line, as GitHub writes them (`#L12`, `#L12-L20`), open the file at those lines.

### Orca

- Opens Parquet files, Excel workbooks and sound files (registers as default editor - Orca has nothing better built in), and GIFs as an optional editor. No longer offered for `.geojson` and `.ipynb` files.

### Command line

- The npm package's license field points at its LICENSE.md, so dependency scanners no longer block the free command line as non-commercial.

### Site

- The landing page presents the Orca plugin beside the other parts.

## [0.11.0] - 2026-12-15

### VS Code

- Needs VS Code 1.107 or later, or an editor built on it (Cursor, Antigravity, Kiro and the other VS Code-based editors all are).

### Orca

- The plugin is about a third smaller to download (6.0 MB to 4.3 MB): it leaves out the readers for files Orca can't open in it yet, and its listing images are smaller.

### Command line

- Needs Node 24 or later.

## [0.10.1] - 2026-12-15

### Everywhere

- 0.10.0 was never published, so this release is the first to bring its changes: markdown editing, the outline rail, and the rest listed under [0.10.0](https://github.com/FreHu/arbitrary-ui/blob/main/CHANGELOG.md#0100---2026-12-15).

## [0.10.0] - 2026-12-15

### Everywhere

- Markdown files are now editable (trigger with `E` or the pencil icon in the header): click a paragraph, heading, list or the front matter and type, and it reads as the page shows it while you type (bold, links, ticking task boxes, code, callouts). `Ctrl+B`, `Ctrl+I` for bold/italic, and `Ctrl+K` for a link, and Enter continues a list or a quote.
- New text goes between any two parts of a markdown file, or into an empty one.
- Type `/` for a table (you can use shorthand `/table id,name`, `/table 3x2`), a callout, a code block, a task list or a file shown in place, picked from the files beside it.
- A markdown file's outline changed to a slim rail of dashes beside the text, one where each section sits: point at it to list every heading, click it to go there. Jumps smooth scroll.
- New setting for centered or wide markdown layout.
- More improvements to come for markdown editing soon.

### Web app

- An empty markdown file opens in its preview, ready to write in.

### VS Code

- Open With offers an editor for files over 50 MB, which writes each change into the file in place. This is less efficient and has no undo, but vscode will normally not allow a custom editor for a file over 50MB at all.
- The preview loads less code up front: what only editing needs loads when you start.

### Orca

- Values and markdown change in place with Edit on, as in VS Code.
- Fixed problems with the plugin listing, hopefully it actually gets listed this time.

### Command line

- `set` writes only what changed into a UTF-8 file, rather than rewriting a large file whole.
- `report` lists each table's columns and the values beside the tables, such as a currency line above a bank export's table.
- `export` takes the files a markdown file embeds into the page (used to show "Missing file").
- `--compute` adds its column to the data's table wherever it sits (used to work only on a table at the top).
- An option that matches nothing warns, with the name meant: a key naming no field, table options on a path that isn't a table, a compare rule on a path that matches nothing.

## [0.9.0] - 2026-12-13

### Licensing

- The source is public on GitHub, under the same license. Issues are welcome, pull requests are not taken: CONTRIBUTING.md says what helps.
- Stores and plugin directories may copy and distribute the official builds unmodified, to list and install them.
- Write to [hello@arbitrary.one](mailto:hello@arbitrary.one), and report a vulnerability to [security@arbitrary.one](mailto:security@arbitrary.one).

### Everywhere

- Stepping through search matches in a comparison (translations, a config per environment) opens the group that holds the match and shows it (used to stay hidden in a closed group).
- A long markdown file no longer says "the text is empty" for a split second while it opens.

### Web app

- The Arbitrary UI translations example shows every message, the players', formulas' and diagrams' included, and the VS Code extension's own.

### Orca

- The plugin can be installed from Orca's plugin directory, with a page of its own.
- Web and mail links in the page open in your browser, after Orca asks (used to do nothing).

### Site

- Links to the source on GitHub, in the header and the footer.

## [0.8.0] - 2026-12-12

### Licensing

- Simplified licensing rules - I decided there will be no paid license for company use, at any size. The official builds are free to use (web, vscode, browser extension, CLI or any other integration I happen to publish, unless stated otherwise).
- A paid license requirement remains for companies who want to self-host, build on top of the product, or embed it in their own tools.
- Various banners telling you that you're using the free version are gone.
- No features are gated behind a paid version, only rights.

### Everywhere

- Tables can be edited in place in CSV, JSON and markdown files: turn on Edit values (the pencil, or E) and click a cell. Dates and numbers are typed your way and written back in the file's own spelling, true or false flips on a click, and Ctrl+Z works.
- While editing, Enter writes a value and moves down, Tab moves to the next cell, Esc cancels, and the arrows go on from the cell you changed. Columns stay put while a cell is open.
- Items and columns of a CSV or markdown table can be added, deleted and renamed in the file. A renamed column is renamed in the aui file, so its settings are kept.
- New `check` option: a formula per column for what it should hold. Cells that differ are flagged.
- A CSV or markdown column reads as lists only where the new `separator` option says what separates the items. This isn't about a csv's own separator, but about the heuristic which splits a column into chips.
- Two codes the `values` option gives the same text now include their original value "Paid · P" and "Paid · PD", so their groups and filter choices can be told apart.
- `sort` in the aui file is now a list, so a sort by several columns is saved too: `[{ "by": "city" }, { "by": "amount", "dir": "desc" }]`.
- Stacked bar charts draw negative amounts below the zero line instead of leaving them out, and the total beside a bar is what it nets to.
- A changed list cell in a comparison shows its old items struck through (used to say "1 item").
- The column menu is a ⋮ in the heading's corner, shown on hover, replacing the funnel icon which could have a different position in each column.
- Search opens as a compact bar over the buttons it opened from, stepping through the matches as a find does elsewhere, and no longer covers the table. The list of every match is a button away.
- Copy → Items as… copies the whole table as CSV, TSV, Markdown, JSON or HTML, and Copy as offers Markdown as written.
- Money from a formula is rounded to its currency's digits (used to show CZK 305.056666666667).
- CSV files that mix line endings read every row, and a stray quote inside a field shows as written and is flagged.
- Markdown images with `srcset` now show from the file's folder.
- Tab or a click now goes from a new computed column's name to its formula (only Enter did before).
- New logo.

### Web app

- Values changed in a table leave the file unsaved, as does typing. Save in the header (while the editor is closed) or Ctrl+S writes it, and closing the tab with unsaved changes asks first.
- The editor keeps your cursor and scroll when the file changes in the table or on disk.
- Save view is now a button in the header instead of a banner message.

### VS Code

- Open With → Arbitrary UI opens CSV and TSV files as a custom editor
- A diff of two CSV files can open as one comparison, its sides named Last commit, Staged or Working tree. The old side reads its options from disk.
- The preview follows what you type in the editor, saved or not.
- CSV columns get rainbow highlighting in VS Code's text editor.
- Save view is a button on the preview's top line, and on a markdown file the strips above the page show again.
- A file that is one table fills the preview edge to edge.
- The extension writes a log to Output → Arbitrary UI.

## [0.7.0] - 2026-12-09

### Everywhere

- To reduce confusion about where things are defined, a folder's `aui.json` now applies to its own folder only, not to subfolders in any depth.
- An aui file can hold a `files` list. Each entry sets options for the data files its `match` names (`orders-*.csv`), so an export that arrives under a new name every month keeps its view.
- When options come from more than one aui file, a note above the data names each file. Clicking a name opens that file, and Save view writes an option back to the file it came from.
- Comparisons now apply the compare rules in each compared file's own aui file, as long as the files agree. The note above the comparison names every aui file the rules come from.
- Improved numeric column comparisons - one "tbd" among the amounts no longer marks every CSV row as changed.
- Find now matches the text as typed, like Ctrl+F does in other apps. A new switch in the search bar finds every word anywhere instead, which is how Find worked before.
- New keyboard keys: ? lists every key, the ones for where you are first. Shift+F10 opens a cell's menu. Alt+Enter jumps from a value to its text. Each chart's figures can be focused with arrow keys.
- Tables take arrow keys and Shift+arrows for cells without turning on selection mode, and Tab passes a table or a grid of tiles in one step.
- Cards fit as many side by side as the width allows (used to be one per line).
- Max page size consolidated to a max of 100 (500 was possible to set in settings, pager had 100). For one long scroll, use `"pager": "none"`.
- Money written as `{ amount, currency }` shows as money, totals, charts and groups like any amount, with one figure per currency when they mix.
- A grouped table's footer totals now come from the items: two currencies are no longer added into one sum, and a median is no longer a median of the group medians.
- Damaged files (a workbook, video, song or Parquet file) open and say why, instead of disappearing. Old `.xls`, `.ods` and `.xlsb` files say they can't be read and suggest saving as XLSX or CSV.
- Non-standard workbooks now show as a grid, trying anything else is just not reliable in general. A simple sheet (essentially the equivalent of a csv) still opens as a table with its header and rows, like the csv would.
- CSV: Excel's `sep=;` first line sets the delimiter, `#` comment lines before the header are skipped, `1, "x,y"` keeps its quoted comma, and a stray quote that swallows rows is now flagged.
- An amount like `1643.90` beside `1643.9` stays money (it used to be read as a version). The Version format still turns a column into versions, which compare and sort differently (1.10 as a version is not the same as 1.1).
- Parquet: images and sounds stored as bytes show as images and sounds, label numbers show as their class names, and byte columns show as hex throughout.
- A ratio shows as written: a compression ratio of 0.8 no longer shows as "80%".
- Columns named 2025, 2026 keep their place in the header instead of jumping to the front.
- JMeter `.jtl` files open as CSV or XML, and its `timeStamp` reads as a date.
- Key headings: `opus 5.5` no longer shows as "Opus 5 5", and `rows.0.1` doesn't turn into a decimal.
- A chart's "Other" slice and the "Other" in a column's value strip say which values they hold.
- A footer total's tooltip names the values it leaves out ("n/a" and "TBD").
- Formula errors say what was needed, what was found and where: "startsWith needs text, but “notice” is a list".
- Grouping, opening a column's menu and opening the Formulas row are several times faster on big tables.
- A file that is just one table fills the page edge to edge, without a frame around it.
- Copying a chart as an image offers a PNG download where the clipboard refuses it.
- A link that fails to open says why.
- Only English is downloaded up front; other languages load when you pick them, so the first load is smaller.
- Fixes: `->` in data no longer shows as an arrow ligature, cut text no longer breaks an emoji, tooltips wrap long values, shortened paths keep the file name, chart row names no longer run into their bars, and placeholder text is easier to read.
- The column menu's Column settings… is now a Settings button in its Column row.

### Web app

- New layout: one page (preview or structure) with a rail of icons beside it. The rail opens Files, the editor, the outline or the preview as a panel, docked beside the page or below it. Alt+1–4 open and close them.
- Settings moved to the bottom of the rail, and the settings page is more compact.
- F6 steps between the page, the panel and the status bar search, and Tab follows the order the panes show in.
- Files: opening a folder from the keyboard keeps focus in the list, the toolbar fits one line, and the list fills the panel.
- Example library reorganized.
- An `aui.json` picked along with data files now applies to them.
- The installed app is offered for Parquet, Excel and `.lrc` files in your system's Open with.
- Links in the Files listing open their file, and a link to an example shows its folder in Files.

### VS Code

- Ctrl+K A (Cmd+K A) opens the preview from the editor.
- The preview keeps your place when you come back to it from another editor or the Command Palette.
- The warning about a broken aui or schema file has an Open button that lands on the error.

### Browser extension

- A captured response that doesn't parse shows as its text, and JSON cut off partway shows as data, marked as cut off.

### Command line

- New `arbitrary-ui options` lists each option that applies and the aui file it comes from.
- Every command takes `--help`.
- `report` and `expr` on a markdown file cover each table, data block and embedded file.
- `diff` treats the first file as the old one, as its help says.
- `--root` is gone: a folder's `aui.json` applies to its own folder only.
- `search` matches the text as typed; `--words` finds every word anywhere, as it did before.

## [0.6.0] - 2026-12-07

### Everywhere

- Formulas: create derived columns like `price * qty`, `sum(lineItems[].total)` or `since(createdAt)`. Add one from the table's menu or a column's right-click menu (New column). New example: Formulas, under Getting started.
- A plural acronym in a key reads as one word: `SKUs` used to show as "SK Us".
- Table columns and column settings now live in one side panel: show, hide, pin and reorder columns (drag, or Alt+Up/Down), with the settings of the picked column below. It docks beside the document, or below it when there isn't room.
- Table search refined and optimized - finds a number only whole ("4" no longer finds 14, 2024 and every date), finds values as they're shown (a status "S" relabelled to "Settled" is found as Settled), and builds several times faster on big tables.
- A table keeps every choice made in it (sort, filters, hidden columns, grouping, date formats…) when it's closed and opened again in the aui file.
- Field labels can be hidden in cards and details with the new `labelHidden` option, or Show label in the column settings.
- A number whose unit was inferred by a name heuristic (`distance_km`) says so in its format: "Number in kilometers, from its name".
- A list of one item with `columns` or `cards` set shows as a table, like its siblings.
- Alt+click in files compared opens the file the value came from, and Back returns to the comparison. The key two tables are matched by is saved with the view.
- Files opened together show the same options and problems in every host.
- Log lines with Windows paths (`msg="C:\data\x.csv"`) open correctly, and one bad escape in an aui key no longer breaks every option.
- Esc closes the search from its list of matches, and the list of matches takes up less space.
- A long filter wraps inside the table.
- Page buttons now sit below the table by default (used to be above and below). Settings › Page controls brings the top ones back.
- Formulas: an empty result shows as missing, a computed duration stays a duration in the next formula, the sum of an empty money list keeps its currency, and a computed column's heading shows its name as you wrote it.
- Sorting, cards and hidden columns chosen in a table opened from a group's items now take effect.
- Chart axis labels no longer get cut off at the left edge.
- A playlist skips a song that can't be played instead of stopping.

### Web app

- An example that can't be loaded says why, instead of blaming the connection.

### Command line

- `--compute name=formula` adds a computed column on every command that reads a file, and `arbitrary-ui expr <file> <formula>` tries a formula out: what it gives, where it fails and why.
- `arbitrary-ui report` totals and filters each table as the app does, and lists formula problems. It warns when `groupBy` names a column the table doesn't have. `diff` masks markdown and text files too.

### Site

- Open your worst file on the home page opens it straight in the app, and so does a file dropped anywhere on the page.
- The home page lists the browser extension and the embeddable tag, says up front what the product does, and the light theme is plain white.

## [0.5.0] - 2026-12-04

### Everywhere

- Added support for parquet files. There are still improvements to be made in terms of performance but a million rows should open comfortably.
- Somehow I had fancy comparison UIs but no text diff, so now I also have that (mostly a concern of the web app, vscode has its own diffs anyway)
- Things that had several names now have one, in the app and the docs (images, boolean, link, box plot, theme).

### Web app

- Improvements to new user flow - the initial panels make more sense, there are a few basic tips (the app didn't really explain you can drag&drop files to it or just paste text), example library opens expanded with the first one in preview.
- Ctrl+S on pasted data saves it as a new file.

## [0.4.0] - 2026-12-01

### Everywhere

- There is a column settings panel in the right click menu, with a preview of the value. More will follow, the plan is for everything settable in the aui file to also be possible from the UI. It has:
  - name and description
  - format
  - decimals
  - currency
  - text style
  - masking (a card number as `•••• 4242`)
  - colors and date formats
  - units
  - time zone
- Properties in card view now also have a right click menu like they would in a table column
- F2 on a column heading renames the column in place.
- A column filter can set labels for its enum values (`P` as "Paid") and colors for its chips.
- A field with `"format": "email"` whose value isn't an address is no longer a mail link to nowhere.
- A markdown link titled `embed`, (`[Timings](timings.csv "embed")`) embeds the file contents in place, works for data or another markdown document. Headings in an embedded markdown file are shifted to make sense in the main one (nothing changes in the embedded file)
- A click in a table after dragging across its cells no longer keeps one row selected.
- TOML files (`Cargo.toml`, `pyproject.toml`, Hugo's settings) are now supported, and Hugo's `+++` front matter reads in markdown; new example: Python project.
- Obsidian's links between notes work in markdown: `[[Note]]`, `[[Note#Heading|text]]`, `![[picture.png|300]]`, and `![[Note]]` or `![[data.csv]]` on its own line shows that file in place; block ids (`^id`) no longer show.

### Web app

- Export shows the view as you left it, including changes not yet saved to the aui file

### VS Code

- Heading underlines and a table borders show in every theme (used to be near invisible in most).
- A markdown file's preview keeps settings, search and the outline button sticky. Fixed the dark bar above the folded Contents.

## [0.3.0] - 2026-11-30

### Everywhere

- An Apollo cache's `__ref` links open what they point to.
- A UTF-16 file opens as its text again (was mistaken for a sound when the music plugin took its first bytes for an MP3's).
- Two images opened together show as a diff - there are multiple diff modes, the default is a draggable handle that shows part of each image. The file properties like dimensions or file size also get a diff.
- New examples: a screenshot, two screenshots compared, and an animated GIF with its frames.
- An image shows when its file last changed (used to show metadata about when it was taken, which a screenshot just doesn't have)
- An animated GIF, PNG or WebP has a preview that shows its individual frames in addition to the playing gif, with data like starting time and duration in a table. You can step through the frames like an image gallery.
- Improved performance of the gallery view.
- A table column that no item fills starts hidden, for example a gallery of screenshots no longer shows empty Taken, Camera and Location columns

### Web app

- Examples that compare several files say "diff" as their type (used to be blank).

### VS Code

- Compare Selected on two images, and a changed image in Source Control, open that comparison instead of two previews side by side.
- Compare Folder on a folder of images shows their thumbnails (used to show each as missing).

### Browser extension

- Lists a Nuxt page's state with each of its `useAsyncData` results, and an Apollo cache in Next.js or Nuxt state as its own entry.
- A Page entry shows basic things from the page markup - title and description with their length, canonical, robots, hreflang, Open Graph, Twitter cards and the other meta tags. It marks a missing title or two of them, a canonical link to another page, and hreflang links missing the page itself or an x-default.
- A JSON-LD block that isn't valid JSON is listed with why, instead of left out.

### Command line

- `arbitrary-ui diff` compares two images, or two sounds: what the app shows of each, such as size, colors and tags.
- `arbitrary-ui page` reads a saved web page as the browser extension's side panel reads a live one: its metadata, JSON-LD, and Next.js, Nuxt, Apollo and SvelteKit data.

### `<arbitrary-ui>` tag

- Much leaner: it loads what a document needs only when it needs it, fonts included.
- Takes a schema, several files to compare and more of the app's display settings.

### Site

- Improved landing page, which now really runs on the `<arbitrary-ui>` tag.

## [0.2.1] - 2026-11-29

### Everywhere

- In the Color-blind safe theme, function names and true or false in highlighted code meet AA contrast on a code block too.
- Tables in selection mode now have things properly aligned with each other instead of everything being slightly off (checkbox, header). Borders of selected cells are also less intrusive.
- Scrollbars now show thin and faint, instead of an empty strip until the pointer is over it.
- On a narrow page, a markdown file's Contents is now sticky.
- A column's menu opened from its filter's More no longer offers Filter again.
- A column's Sort fits on one line: Asc, Desc and an icon that clears it.
- A comparison's column no longer offers a graph, histogram or scatter of the values compared.
- Simplified column configuration in the aui file - one `columns` option orders, picks and works out a table's columns: `"..."` in it stands for the rest, so `["id", "..."]` puts id first.
- The aui file schema was reworded from incomprehensibly dense claudish to something more readable
- A min or max total is gone as an option on text columns (used to show alphabetically first/last value which is mostly useless).
- A duplicate object key in the source file is marked beside it, saying how many times, instead of in a strip above the document.
- Opening a file that doesn't read correctly clears the view of the file that was open before.

### Web app

- Opening one example after another no longer flashes an error for a split second.
- A file too complex to read (eg yaml bomb) shows as its text, saying so, as in VS Code, instead of an error.
- Make from the data in the Schema tab shows a bar only for values the schema leaves out as likely mistakes.
- The editor's hover text wraps instead of running across the page.
- An empty aui file or CSS tab says what it is for and offers first options that name the file's own fields, instead of a fixed placeholder text.
- A markdown file's outline toggle no longer sticks out of the preview and makes it scroll sideways.

### VS Code

- Fixed broken images in marketplace page

### Browser extension

- The extension has its own icon in the toolbar and on the extensions page.

## [0.2.0] - 2026-11-28

### Everywhere

- License keys: the line under exported pages, the web app's status bar and VS Code's while a preview is open say Free, or the company a key names. A key goes into the web app's settings or VS Code's `arbitraryUi.licenseKey`, or beside a self-hosted copy for everyone; in the `<arbitrary-ui>` tag it lets the brand attributes change the line, on the sites the key names. A line in the web app says once who the free license covers. The free version does not take away any features.
- One aui file beside the data holds its options and labels: `orders.aui.json`. "Save to hints" is now "Save view".
- A folder's `aui.json` applies to every data file below it. "Data and settings, zipped" keeps each in its folder.
- Save view writes a chart measure of one currency as its column and currency.
- Amounts in several currencies get a total and a chart per currency, in groups too.
- A CSV row's fields past the header show in extra columns.
- A CSV with rows shorter than its header, or with no rows, opens as a table.
- A $ref to another file in the opened folder opens what it points to, and the Diagram tells broken references from other files.
- Long lists of numbers and tuples show the rest on a click.
- A music block plays songs from web links once you agree.
- A sound that doesn't play says why, in its caption's and the status bar's tooltip.
- A video that doesn't play says why: not there, unreadable, no decoder or damaged.
- A gallery picture that doesn't show says why, and HEIC or TIFF shows its preview.
- Creating a linked file that fails says why, and one made meanwhile just opens.
- Enter in the document's find reaches every match, past the first 1,000.
- A date filter reads a day as its chips write it, "3 Mar 2026".
- A link to a repeated Markdown heading, such as #install-1, lands on it.
- Split charts net out negative amounts instead of dropping them.
- A Mermaid pie with many slices is drawn, its smallest folded into "Other".
- A network chart counts its links the same way, whether or not they carry a weight.
- A select query that goes deeper than it can search says so instead of calling itself invalid.
- A note on an item or a value, written from its menu, is kept in the aui file and shows on hover.
- Text without a file name shows as text instead of a YAML error. YAML is read by a `.yaml` name or a `%YAML` line.
- Text with braces and colons, such as a translation’s plural message, no longer shows as CSS.
- A pattern of file names, such as `*.mp3` in an extension's manifest, reads as text, not as a sound or picture to open.
- The Colour-blind safe theme is now Color-blind safe: in options and the tag, `color-blind-safe`.
- In a comparison, a field's menu offers the rules that would let its differences pass, with how many, and Don't compare. Its tolerance can be typed.
- A comparison's Ignore… lists the rules on its fields, each with a way to take it away.
- A comparison offers to leave out fields that differ wherever they are compared, such as a request's id or time.
- In a comparison, a difference a rule lets pass shows faintly, and a note counts them.
- A comparison's rule for a field whose name is at several places goes only where it was set, unless you choose every place.
- A comparison's tolerance can be a share of the larger number, `"1%"`, typed into Ignore… too; `relative` is gone.
- In files opened together, a change can be marked as expected too, kept by its place.
- In a diff, a change marked as expected, with its reason, isn't counted; any other change to that value is.
- Copy differences and `arbitrary-ui diff` list expected changes apart, with their reasons; notes show in a diff, and `report` lists them.
- Save view works in a comparison: it asks which aui file keeps the rules, and remembers it for those files. A note says how many rules that file brings.
- In a comparison, a `compare` rule in one compared file's own aui file is an error that says where it belongs.

### Web app

- What's new is a tile on the home page, marked while it holds changes you haven't seen.
- Ctrl- and Cmd-click on a file in Files open it.
- Files picked together are compared with their own aui files, and an aui file picked with them keeps their rules.
- The aui file's tab is named after it, `orders.aui.json`, and labels are written there; the Labels tab is gone.
- A folder dropped in Firefox, Safari or on Android says when only part of it opened.
- New comparison examples: Payroll runs, API responses without rules, Pipeline config reordered.
- The Math example shows chemical formulas and the physics package's shorthand.

### VS Code

- Save view on a new, unsaved file saves the file first.
- An unsaved new file reads as its language mode says.
- The preview follows its file when it's renamed.
- Making a schema says when the data can't be read or the schema can't be written.
- Workbooks (.xlsx) compare as they do in the web app.

### Browser extension

- A response from the extension opens in the web app even when another extension posts to it first.

### Command line

- `arbitrary-ui --version` prints the version.
- The command answers to `aui` too, short for `arbitrary-ui`.
- `--hints` is now `--options`, and `diff` reads the aui files beside the data.

### Site

- The site and the web app moved to ui.arbitrary.one; exported pages link there.
- The site has a privacy policy, linked from its footer.

## [0.1.0] - 2026-11-26

- The first version: open a data file and read it as a page, in the web app, in VS Code, in Chrome, from the command line, or in your own page with the `<arbitrary-ui>` tag.
- Reads JSON, JSONC, YAML, XML, CSV and TSV, Excel workbooks, logs and markdown, including files other tools break on.
- Values read as what they are: money, dates, sizes, durations, statuses, links and encoded data.
- Lists show as tables you can sort by several columns, filter, search, group, total, summarize and chart; drag across cells to pick them and copy them into a spreadsheet or a document.
- Search marks every occurrence of the words where they show and steps through them one at a time; in markdown, it goes to the words, not the whole block of text.
- Configs and translations compare side by side, two exports row by row.
- Hints, CSS, labels in other languages and a JSON Schema kept beside the data decide how it shows, and travel with it.
- Sound files, pictures and video open as players, formulas and diagrams in markdown are drawn.
- Nothing you open is uploaded; images and sounds on the web load only when you agree.
- The web app opens files and folders, works offline, and exports what you see as one page, a PDF, or the data with its settings.
- In VS Code, Open Preview to the Side shows a preview that follows the active file; Alt+click in it selects the value in the editor, and Compare in Preview combines several files or a folder.
- In Chrome, the side panel and a DevTools tab show the data a website loads, from the sites you allow.
- The `arbitrary-ui` command exports a data file as one page, infers a schema, and selects, searches and compares data, for scripts and agents.
- In English, Czech, Slovak and Ukrainian.
