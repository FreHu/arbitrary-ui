# The aui file

The aui file holds a data file's options, such as how each field shows, its label, sort and charts.

- **Beside the data**: for `orders.json` it is `orders.aui.json`, so it travels with the data.
- **In the web app** it has its own tab beside the Data tab, named after the file.
- **A folder's `aui.json`** sets options for every data file in that folder ([Options for a whole folder](#options-for-a-whole-folder)).

The aui file is a JSON object. Each key says which field it applies to. Each value holds that field's options, which say how it shows.

The editor checks and completes the options as you type.

- **Suggestions**: in the web app it offers the data's field names and paths where a key goes, and a field's values under `values`, `tones` or `icons`.
- **Reference** beside it opens the options reference: what the option under the cursor does, and what each of its values does.
- **The Aui file schema example** lists every option the same way.

This table lists every option: the keys it applies to, what it takes, its limits and what it does. The sections below explain them with examples.

[Every option](aui-options.csv 'embed')

Most of what a table's menus set can also go into the aui file:

- sort, filters and totals
- grouping and its chart
- a scatter plot
- the page size
- hidden, pinned and below-the-row columns, and their widths
- fields added as columns from nested objects
- color scales and their range, date styles and conversions
- how a column's values read: format, the code's language, decimals, what the numbers are written in, currency, text style and where long text is cut, mask
- what an unclear value means: its unit, its clock, or the time zone its times were written in, offered where the column's heading marks it unclear
- the column that names the items (`title`)

The side panel holds the table's columns and column settings.

- **To open it**, use the columns button in the table toolbar, or **Settings** in the Column row of a column's menu to open it on that column.
- **It sits beside the table** where the pane has room for both, else below it, as on a phone.
- **The column list** shows or hides each column, or shows it on a line below each row. Drag a column's grip to move it, or press Alt+↑ and Alt+↓.
- **Click a column** to open its settings under it, and click again to close them. They set how its values read and its name. Each choice shows the value you right-clicked as it would read.
- **Options only the aui file keeps** show where the view can be saved.
- **An order you dragged** is saved as the `columns` option: the columns in your order, then `"..."`. When the list the file has carries no `"..."`, yours has none either, so the columns it leaves out stay out.

An object's field takes its own right-click, in a card, a detail row or an object view.

- **Field settings…** opens the same settings in the side panel, with **Dates** for a date and **Show label** for a field on one line.
- **Hide** hides the field, in every item of the list it is in. The right-click menu of a field beside it, or of the object, lists the hidden ones to show again. So does a line under the object's fields ("3 hidden fields"), except in the items of a list.
- **They apply to the field in every item of its list** (`"$.orders[].customer.name"`), never to one item alone.
- **Right-click the field's name** for the field itself, or inside its value for the deepest field there.

A column hidden or shown is written only where it differs from the default, which hides the columns that few items fill.

## Saving what you set in a table

Until what you set is in the aui file, the save icon turns amber and filled: in the web app's header, and on the preview's top line in VS Code. A click on it saves. The arrow beside it opens the choices, with the aui files the options come from:

- **Save view** writes it into the aui file, on the table's own path (`"$.orders"`, `"$.orders[].status"`). It leaves the rest of the file as it was.
- **Always save** does the same, and from then on saves every file's view changes at once. The settings turn this off again: **Save view changes at once** in the web app, `arbitraryUi.saveViewAutomatically` in VS Code.

A table opened inside a list's item is written for every item (`"$.orders[].lineItems"`), because the items share one layout. A pivot's or a grouped table's settings aren't written.

- **An option a `files` entry set goes back into that entry**, in the folder's `aui.json`, so the next file it matches reads it too ([Options for some files only](#options-for-some-files-only)).
- **Every other option goes into the data file's own aui file**, one the folder file's top level sets included: writing that into the folder file would change every other file there.

```json
{
	"$": {
		"columns": ["orderNumber", "customer", "amount"],
		"pageSize": 15
	},
	"amount": {
		"format": "money",
		"currency": "EUR",
		"decimals": 0
	},
	"$.orders[].internalId": {
		"hidden": true
	},
	"status": {
		"tones": {
			"on hold": "warn"
		}
	}
}
```

## Keys

| Key                                      | Matches                                                  |
| ---------------------------------------- | -------------------------------------------------------- |
| `amount`                                 | Any field named `amount`, at any depth                   |
| `$.orders[].amount` or `orders.*.amount` | `amount` in every item of the root `orders` array        |
| `orders[2].amount`                       | Only the third item                                      |
| `$.labels["app.kubernetes.io/name"]`     | A key with dots or brackets in it, quoted as in JSONPath |
| `$`                                      | The document root                                        |

- When several keys match, they're merged: name keys first, then paths, the most specific path last.
- Table column options go on the field name or on a `[]`/`*` path (`"orders[].amount"`).
- Inside a table, keys with a specific index (`orders[2].amount`) are ignored. They apply only where items show as a list or as objects.

## Keys in a markdown file

A markdown file's tables, code blocks of data and embedded files are reached by name. That way, editing the text around them doesn't move their options off them. There are four ways to name a block:

- **The name on the fence**, after the language. ` ```csv #sales ` (or Pandoc's `{#sales}`) is `"$.blocks.sales"`, and its column is `"$.blocks.sales[].city"`. GitHub and other renderers show the language alone and ignore the name. With **Edit values** on, the name is a field above the block: renaming it there renames the keys that name it here too.
- **The embedded file's name**, without its extension. `[Timings](data/timings.csv "embed")` is `"$.blocks.timings"`, and its column is `"$.blocks.timings[].ms"`. When two blocks have the same name, the first one takes it. The embedded file's own aui file applies too, over its JSON Schema, and the document's options win over both.
- **The heading above it.** The first table or code block under `## Over time` is `"$.blocks[\"#over-time\"]"`. That is the heading's anchor, as GitHub links to it. A heading written twice is numbered from its second, `#over-time-1`, as on GitHub. A renamed heading loses its options.
- **Its place**, counting the text between blocks as blocks too. `"$.blocks[3].value"` is a code block, and `"$.blocks[5].rows"` a table. Adding a paragraph above it moves it.

**Save view** names a block by its fence name or its embedded file's name, else by its heading. It uses the block's place only when it has neither.

## Options

### What a field is called and whether it shows

- **`heading`**, on `$` only: the document's title, in big letters above everything. It is also an exported page's title and file name. It doesn't touch a `title` field in the data, or the `title` option below.
- **`select`**, on `$` only: a JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)). Only what it finds shows, for example `"$.data.products"` or `"$..orders[?@.total > 100]"`.
  - **Show only this**, in the menu of a nested object or list, sets it to that value's path, and **Save view** writes it here. A query that names one place shows as a path above the document, each step widening it ([viewer.md](viewer.md#showing-one-part)).
  - **One match** shows as that value, still at its place in the document. So the other options name it by its paths in the document (`$.data.products[].price`), and Alt+click still finds it in the editor.
  - **Several matches** show as a list of them, under a caption that counts them. The list is a document of its own, which other options name from `$` (`$[*].price`). Alt+click still finds a value in the editor. Schema flags don't show, because the schema describes the file, not the list.
  - Field names apply either way, and so do masks.
  - The query reads the values as written, before the masks. So a filter on a masked field (`$.users[?@.email == 'ann@example.com']`) still finds the item, which shows masked.
  - Search covers what shows: a match outside what the query finds isn't listed.
  - When nothing is found, or the query isn't JSONPath, a message says so where the document would be.
  - A slow query never freezes the page, except in the Chromium extension.
  - An export carries only what the query finds, masked, and doesn't run the query again when it opens. It leaves the schema out, which describes the whole file. When nothing is found, it carries none of the document and says so.
- **`label`**: the name shown instead of the key. The column's settings panel, or F2 on its heading, sets it; an empty name gives the key's back.
  - Without it, a key reads as words: `orderTotal` → "Order Total", `priceCZK` → "Price CZK".
  - A heading a person wrote shows as written. That covers every heading of a markdown table, and a CSV header with a space or a sign in it (`Value (CZK)`, `Unit price`).
  - A CSV header shaped like a key (`unit_price`) reads as a key does.
- **`labelHidden`**: `true` hides the name beside its value, in cards, row details and object fields. The value takes the name's room.
  - **Screen readers** still hear the name, in your language when `label` gives one.
  - **A table column** keeps its header, which holds sorting and the column menu.
  - **Show label** in column settings, among cards or details, turns it off and on. So does **Show label** in a field's settings.
- **`description`**: what the field means, shown on hover over its name. The column's settings panel sets it.
- **`hidden`**: don't show the field. A table column starts hidden but stays in the column list, so you can show it. An object's hidden fields are listed in its fields' right-click menu, where the view can be saved. `false` shows a column that would otherwise start hidden. These start hidden on their own:
  - in a table of 50 items or more, a column that fewer than 1 in 20 items fill, except in a log
  - in a table of 2 items or more, a column that no item fills, except in a log
  - OData's own fields, in any table: `__metadata`, a column of `__deferred` links, and `@odata.*` and `odata.*` annotations. `__metadata` and `@odata.type` stay when the items' types differ.
- **`mask`**: hide the value. Copies, charts, exported pages and the command line only get the mask, so the value never leaves your machine through them.
  - `"redact"`: a fixed-length `••••••••`, however long the value was.
  - `"ends"`: the last letters and digits, a quarter of them and at most 4, with separators kept: `•••• •••• •••• 4242`. It shows the value's length and layout.
  - `"prefix"`: a secret's kind and its first few characters, then `…`: `sk_live_51Hx…`. It shows which key it is, but not its length.
  - `"email"`: the first letter and the domain, `z•••@example.com`. A value that isn't an email is redacted.
  - **A list or object** is redacted whole, whatever the mask, and so is a part `select` picks from inside it. An empty value stays empty.
  - **Search in the app** still finds the value as written, because the opened file holds it. An exported page doesn't hold it, so its search can't.
  - **In a markdown file** it reaches code blocks, tables and front matter (`"$.blocks[3].value[].email"`, or a field name), also when two markdown files are compared as text.
  - **Unlike `hidden`**, which only stops showing a field: an exported page still carries a hidden field.
  - **Column settings** set it too, under **Mask**. Picking one masks the whole document at once.

- **`collapsed`**: start a section closed (`false` to start it open). Unset, the document's top two levels start open, and so does a section that is all its parent holds.
- **`title`**: the field that names these objects in summaries, such as `"method"` for payments. Without it, the first of these wins:
  1. a name-like field (`name`, `displayName`…)
  2. a handle (`username`, `email`, `slug`)
  3. a code (`orderNumber`, `sku`)
  4. an id
  5. a category

  A guessed field whose text is longer than 40 characters is passed over. The field you name is taken at any length.

### How a value shows

- **`format`**: how to show the value. It is ignored when the value can't be shown that way. The formats are:
  - `text`, `plain`, `number`, `money`, `percent`, `bytes`, `duration`, `date`
  - `chip`, `boolean`, `link`, `image`, `email`, `color`, `json`, `markdown`
  - `code`: as written, in the code font, such as a shell command or an expression. CSS, HTML, XML and SQL show as a block, laid out.
  - `version`: as written, so a CSV's `1.10` stays `1.10` and compares that way ([reading-formats.md](reading-formats.md#csv))
  - `audio`: a sound the value links to or carries, with a player

  How a number reads under some formats:
  - `percent`: 15 reads as 15%. A number of 1 or less shows as written, unless `sourceUnit` gives its scale.
  - `duration`: in the unit `sourceUnit` names. Otherwise it shows as written, and its column heading is marked.
  - `date`: as Unix seconds or milliseconds from 1973 to 2096, or in the unit that `sourceUnit` or a key ending in `micros` or `nanos` names. Another number shows as written.

  Under `date`, a string must be ISO 8601, or `/Date(ms)/` as old ASP.NET and OData v2 write it. `05/03/2024` is March 5 or May 3, depending on the country.

  Under `email`, only an address shows as a mail link; anything else shows as detected.

  The column's settings panel sets it too, under **Format**. The formats that can show the value you right-clicked come first.

- **`link`**: make every value the key matches a link, to the address a formula gives, for example `"'https://store.steampowered.com/app/' + appId"`.
  - The formula is written as `compute`'s are, and reads the fields of the value's item as written: `1234`, not `1,234`. So `"'/src/' + file + '#L' + line"` links a file to its line, and a coordinate can link both its fields.
  - Text in quotes stays as written. A value from the data arrives in the link as written, whatever characters it holds: `Tom & Jerry` in a query stays one value, and a slash in a path stays a folder. A value that starts the link and is a whole address (`https://…`) is the link.
  - The value itself still reads as it did.
  - An address is an `http` or `https` URL, or a path to a file in the opened folder. A path is read from the data file's folder, or from the folder's root when it starts with `/`. It opens the way a markdown link to that file does, and can't leave the folder. `#L12` or `#L12-L20` opens a code file at those lines in VS Code.
  - A formula that gives nothing gets no link: an empty value it reads, or `null`, as in `"binary ? null : path"`. So does an image.
  - A formula with a mistake gives no link, and is listed with the aui file's other problems, saying what is wrong and where. In a table, a formula that reads a field no column has says so above the table, with the closest column's name.
  - The option belongs to whoever wrote it: nothing is fetched until you click the link.
- **`text`**: a simple value styled as markdown would style it: `h1`–`h6`, `bold`, `italic`, `underline`. Give one, or a list (`["h2", "bold"]`) of different styles with one heading level at most.
  - In an object, a heading takes the field's row, without its name.
  - In a table cell it only looks like a heading.
  - Chips keep their own size.
- **`ellipsis`**: where "…" shows when a table cell's value is too wide for its column.
  - `middle` keeps its end: `3f2a8c4e-…41ab07`, a path's file name, or a link's last segment (`…/Orders(10248)`).
  - `end` keeps its start.
  - `none` wraps the whole value.
  - Unset, paths, links and IDs get `middle`, and other text wraps.
- **`currency`**: an ISO 4217 code for money, such as `"EUR"`. A number with it shows as money.
  - It wins over the item's own currency field (`currency`, `currencyCode`…), so leave it out when items name theirs.
  - Without the option, an amount is money only when a field names its currency. That can be the item's `currency`, a field of its own, or the key's own suffix (`total_price_usd`). An example of a field of its own is `priceCurrency` beside `price`.
  - So a paginator's `total` of 194 shows as 194, not 194.00.
- **`sourceUnit`**: the unit the data's number is in. It names the data's unit, not how it shows. See [below](#units-sourceunit).
- **`decimals`**: fixed digits after the decimal point, 0 to 100, for numbers, money and percentages.
- **`sourceDecimals`**: the digits after the decimal point that the numbers are written with. `1004.40` has 2. The numbers keep them, and so do the column's totals and chart labels.
  - A CSV or markdown table column sets it on its own when all its numbers are written with the same digits after the point (`1004.40`, `148.00`).
  - A column whose numbers differ (`12.5` beside `3.25`) shows each as precise as it is.
  - Money and prices keep at least the digits they would anyway. A price `12.5` still reads 12.50, and an amount in dollars has at least cents.
  - These go by their own rules: percentages, bytes, durations, a key with its own scale (`cost_micros`), and a column under a `multiplier`.
  - `decimals` wins over it.
- **`separator`**: the text that separates the items of a list written into one cell. With `"separator": ";"`, the cell `gift;priority` reads as a list of two items.
  - It applies to the columns of a CSV file or a markdown table. Other formats write a list as a list.
  - Spaces around an item are dropped, and so is an empty item. The items stay text.
  - Nothing is split without it: a cell that holds a semicolon stays one text.
  - **Split into a list by ;** in the column's menu sets it, and clicking it again takes it off. The menu offers it where most cells hold a `;`, `,` or `|` between short items. A filter you set on the column goes, as its cells no longer hold what it named.
- **`header`**, on `"$"`: whether a CSV file's first line names its columns.
  - `false`: the first line is the first row, and the columns are numbered (Column 1, Column 2).
  - `true`: the first line is the header, whatever it looks like.
  - Without it, the first line is read as data when every column of numbers holds a number in it too ([reading-formats.md](reading-formats.md#csv)). A warning above the table says so, and its **Use the first line as names** sets `"header": true`.
  - **The first line is data**, in the table's **…** menu, sets `"header": false`, and clicking it again reads the line as names. A file of text alone needs it: nothing there tells names from data.
  - Reading the line the other way renames every column. A sort, filter or label you have set in the view and not saved goes with its column. Options the aui file sets under the old names stay in it and no longer apply.
  - JSON and YAML numbers don't set it. Once read, they are values, and most writers drop a trailing zero anyway.
- **`multiplier`**: multiply a number before showing it, by any number but 0, for a column written in thousands or 万元. With `10000`, `1,234` reads as `12,340,000`. Totals scale with it. The hover shows the value as written, as `1234 × 10000`.
- **`dateFormat`**: `auto`, `date`, `datetime`, `time`, `month` ("Jan 2026"), `iso`, or `relative` ("3 days ago", with the exact date on hover). A column's or a field's settings panel sets it too.
- **`sourceClock`**: what a two-part clock under a duration counts.
  - `h:mm`, such as a flight's `2:15` or a timesheet's `7:30`.
  - `m:ss`, such as a track's `3:45`.

  Without it, such a clock shows as written, and its column heading is marked. One exception: when one clock in the column has hours (`45:00` beside `1:00:00`, as players write lengths), the column is read as `m:ss`. A song's length beside its sound is `m:ss`.

- **`sourceZone`**: the IANA time zone that a date-time without an offset was written in. Examples: `"UTC"` for Python's `utcnow().isoformat()`, or `"Europe/Prague"` for a MySQL `DATETIME` written there.
  - Without it, such a time (`2024-03-05T14:30:00`) shows as written, whatever your time zone, and never as "in 5 hours". Its column heading is marked.
  - With it, the time is a moment, like one with an offset.
- **`values`**: what a value reads as, such as `{ "P": "Paid" }`.
  - **The value as written** shows on hover. `tones` and CSS keep matching it.
  - **A chip reads good, bad or warn by its name** where the value as written says none of them: a `50` named `error` reads bad. Its other colors come from the value as written, so they don't change with the language. `tones` wins over both.
  - **Two values given the same text** each show the value after it, such as `Paid · P` and `Paid · PD`. They stay two values: they group, filter and compare apart.
  - **A number counts by its value**: `1.50` and `1.5` are the same, and the key is written `"1.5"`. The same goes for `tones`, `icons`, `filter` and comparisons.
- **`tones`**: a chip's color per value: `good`, `bad`, `warn`, `neutral`. Only a value shown as a chip, or a yes/no mark, takes it. Give another value `"format": "chip"`. A column's filter sets both: each value in its list can be renamed, and on chips given a color.

#### Units (`sourceUnit`)

`sourceUnit` names the unit the data's number is in, not how it shows.

| The number is | `sourceUnit`                  | Without it                                                                                 |
| ------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| A duration    | `us`, `ms`, `s`, `min` or `h` | Shows as written under some keys, its column heading marked (see below)                    |
| A percentage  | `fraction` or `percent`       | A value of 1 or less shows as written, its column heading marked (see below)               |
| A bitrate     | `bps`, `kbps` or `Mbps`       | A bare `bitrate` shows as written, its column heading marked                               |
| Basis points  | `bp`                          | `basisPoints` needs none. A bare `bp` (also base pairs) shows the unit without the percent |

- **Durations.** A number with a unit shows as a duration: `90` with `"s"` reads 1.5 min.
  - Without it, a number under a key that only says `duration`, `elapsed`, `latency`, `ttl`, `timeout`, `interval`, `uptime` or `delay` shows as written, and its column heading is marked. 180 is three minutes in one API and 0.18 s in another.
  - A key that says its unit (`durationMs`, `retentionInDays`, `elapsedMicros`) needs none, nor does an ISO 8601 duration (`PT3M`).
  - Under a key that names a moment (`ts`, `createdAt`), a number in the unit given shows as a date when it falls from 1973 to 2096, else as a duration: a trace's `ts` counts microseconds from its start.
- **Percentages.** `fraction` means 0.15 is 15%. `percent` means 15 is 15%.
  - Without it, a percentage of 1 or less shows as written, and its column heading is marked, because 0.5 may be half or half a percent.
  - One value above 1 puts its whole column on 0–100.
  - A `range` of `[0, 1]` or `[0, 100]` also says the scale.
  - A probability or confidence is a fraction, and so is a rate the key qualifies (`conversionRate`, `errorRate`). One value above 1 shows its whole column as written.
  - A ratio, a bare rate, share or progress shows as written: most ratios aren't shares (a Sharpe ratio, P/E, an aspect ratio).
- **Bitrates.** A bare `bitrate` shows as written, and its column heading is marked. Subsonic's `bitRate` of 320 is kbps, while ffprobe's `bit_rate` is bits per second. A key that says its unit (`bitrateKbps`, `bitsPerSecond`) needs none.
- **Basis points.** With `bp`, 30 reads `30 bp`, with `0.30%` on hover.

### Tables

- **`columns`**, on the table: its columns, in the order they show.
  - `"..."` stands for the columns you don't name, in their own order. `["id", "..."]` puts `id` first and keeps the rest; `["...", "notes"]` moves `notes` to the end.
  - Without `"..."`, the list is the only columns the table has. The others aren't in its column list either.
  - Only the first `"..."` counts, and a column you name twice shows once, where you first named it. `"…"` counts as `"..."` too, as some editors turn three dots into it. A field the data itself names `...` or `…` can't be listed: it shows among the rest.
  - A nested field can be a column of its own. One you list after `"..."` shows beside the column it comes from:
    - `"customer.name"`: a nested field, as **New column** in the right-click menu adds it.
    - `"lineItems[].sku"`: every item's field, joined in one cell.
  - What is worked out from other columns, such as a list's total or the time between two dates, is a formula: see `compute` below.
  - A currency conversion (`convert`) adds its own column, such as `amount_EUR`, which you can list too.
  - To start a column hidden but keep it in the column list, set `hidden` on it instead.
- **`check`**, on the table: a formula per column the table already has, saying what the column should hold: `{ "total": "price * qty" }`.
  - A cell that holds something else is flagged, and says what the formula gives.
  - An empty cell shows what the formula gives, marked as worked out.
  - Numbers are compared by their value. A formula that rounds differently than the data flags every item.
  - **A formula that gives true or false is a condition** the item must meet: `{ "end": "end >= start" }` flags `end` where it comes before `start`. Put it on the column the flag should show on. An empty cell is flagged too when the condition is false, so `{ "paidAt": "status == 'paid' ? paidAt != null : true" }` asks for a date on every paid item. Nothing is filled.
  - **On a column of true and false**, the formula says what the cell should hold, as on any other.
  - The formulas are written as `compute`'s are, and can read its columns.
- **`compute`**, on the table: columns worked out by a formula, named by the key: `{ "total": "price * qty" }`. The heading shows the name as you wrote it, unless a `label` says otherwise.
  - A formula names a field as it is, or in backticks when the name has spaces: `` `Unit price` * qty ``. It can read the columns computed before it.
  - `[ ]` marks a list: `sum(lines[].total)` adds up every line's total, `count(lines[refund])` counts the lines a condition keeps, `sum(lines[].(price * qty))` works a value out per line first.
  - On a record, `[ ]` goes through its values in the order written. A table keyed by id, such as `{ "2.1": { "score": 1 }, "2.2": { "score": 0 } }`, totals with `sum(checks[].score)`.
  - Inside the brackets, names are the list item's fields, and `@` is the item itself: `count(tags[@ == 'gift'])` on a list of texts. `row` is the table's item. A field whose name starts with `@`, as JSON-LD's `@id`, is written as it is.
  - Dates subtract to a duration, which compares with one written as `3d`, `12h` or `30m`: `deliveredAt - placedAt > 3d`.
  - Money keeps its currency. `amount / items` is worked out to the currency's smallest unit, such as cents, or to more digits where an amount it comes from has more.
  - A function goes before its first value or after it: `round(price, 2)` is `price.round(2)`.
  - An empty cell gives an empty result, as in SQL. `firstOf(discount, 0)` takes 0 where the cell is empty.
  - A field that holds different kinds on different items, such as text on some and a list on others, is branched on with `kindOf`. It gives `text`, `number`, `boolean`, `day`, `moment`, `duration`, `money`, `list`, `record` or `empty`: `kindOf(content) == 'list' ? join(content[].text) : content`.
  - `kindOf` calls a field written as `null` and one the item lacks both `empty`. `has(row, 'skipped')` tells them apart: an XML element with nothing in it, such as JUnit's `<skipped/>`, reads as `null`.
  - `fill(template, row)` fills a text's `{holes}` from the item's fields: `fill('{name}, {city}', row)`. A hole that names no field stays.
  - A formula that reads a field no column has still runs. Its name is marked, naming the field and the closest column.
  - A formula with a mistake gets no values: the table shows its column empty, marked on its name, to fix it in place. An item a formula fails for, or gives nothing for, has no value there: it shows as a field the item lacks, not as `null`.
  - A computed column shows right after the first column its formula reads; `columns` places it like any other.
  - **New column** in a column's right-click menu writes the common formulas for you:
    - a list's total (`sum(lineItems[].total)`) and count (`count(lineItems[])`)
    - the span of a list's dates (`max(events[].at) - min(events[].at)`)
    - the time from one date to another (`deliveredAt - placedAt`)
    - the time since the item before, in time order, such as the gaps in an event log (`since(time)`)
- A list of one item usually reads as a list of fields. With `columns`, `cards` or `compute` set on its place it is a table, so it has the same columns as its siblings with more items.
- **`unnest`**, on the table: lists of objects to split it along, named in turn.
  - `["departments", "projects"]` on a table of companies gives one item per project of each department.
  - Each item starts with a column per list it sits under: the company, then the department.
  - Each such column names its parent by the `title` set on that list's items. Else by a name or a path at any length (`name`, `title`, `filePath`), so a test report's files show by their paths. Else by a guessed title as above, else by its first short text. A category comes last.
- Columns added from nested fields, or converted, aren't in the file. `arbitrary-ui add-fields` writes a copy of the file where they are ([cli.md](cli.md#a-copy-with-columns-added-or-left-out)).
- **`width`**, on a column: its width in pixels, as dragging its edge sets it. A double-click on the edge still fits it to its content.
- **`pinned`**: keep a column at an edge while the table scrolls sideways. The column menu sets it too.
  - `"start"` pins it to the edge the table starts from, the left.
  - `"end"` pins it to the other edge, for example a total or a status.
  - **Unset**, a column scrolls with the rest. A comparison's key column is the exception: it starts pinned at the start.
- **`detail`**: show a column in full on a line under each row, instead of as a column, for example a description or a message. A row whose value is empty, or an empty list or object, gets no line. Search, sort and filters still use it. `"closed"` shows the line closed under the column's heading, a click away, for text you read only now and then, such as a stack trace. A search that finds a match in a closed line opens it.
- **`cards`**, on the table: `true` shows every column below its row, so each item reads as a card of fields. An object, list or table shows under its label, indented. The toolbar's **Cards** does the same, and **Save view** writes it so. A column's own `"detail": false` keeps it a column.
- **`cardsPerRow`**, on the table, with cards: lays up to that many cards side by side, and fewer where the pane is too narrow for them. Unset, as many fit side by side as the width allows. The number beside the toolbar's **Cards** sets it too, and **Save view** writes it. While it is unset, the box shows the count that fits, greyed; emptying the box unsets it. On a phone only one card fits, so the number isn't shown there.
- **`pageSize`**: items per page. Unset, the reader's **Items per page** in the display settings applies, else 25, or 100 in a table shown as a tree.
- **`pager`**: where the page buttons sit: `"top"`, `"bottom"` or `"both"`. With `"bottom"`, the item count shows even on one page. Unset, it follows the reader's display settings, which put them below. Set, it wins over them for this table.
  - `"none"`: no pages. The table scrolls through every item, even many thousands.
- **`valueDistribution`**: the small chart under each column heading. It shows the shares of the column's most common values, or how its numbers or dates spread.
  - Unset, tables of 20 to 5,000 items show it. Past 5,000, counting every item would slow opening.
  - The 5,000 is the display setting **Items read to judge columns**.
  - `true` shows it on bigger tables too. `false` hides it.
  - **Charts under headings** in the table's **…** menu sets it, and clicking it again takes it off.
- **`tree`**, on the table: the column of `/`-separated paths (`"docs/setup.md"`) to nest its items by.
  - **Each folder** is a line that opens and closes. Each item is named by the last part of its path.
  - **A path ending in `/`** (`"drafts/"`) is a folder of its own, shown even when empty.
  - **A button** switches between the tree and the flat table.
- **`sort`**, on the table (`$` for a root list, `orders` for a list inside): the columns it opens sorted by, as a list: `[{ "by": "amount", "dir": "desc" }]`. The first column sorts first. Each next one orders the items the ones before leave tied. Without `dir`, a column sorts ascending. A column that `columns` leaves out or `hidden` hides still sorts, so a computed rank can order the items unseen.
- **`filter`**, on a column: what it opens filtered to. You can change or clear it, and once cleared, it stays cleared. The filters are:
  - `["paid", "shipped"]`: these values. `null` keeps empty cells.
  - `{ "except": ["Vienna"] }`: every value but these. On a number or date column, give numbers or `yyyy-mm-dd` days.
  - `{ "min": 100, "max": 500 }`, or either alone. Add `except` for numbers inside the range to leave out.
  - `{ "from": "2026-03-01", "to": "2026-03-31" }`: days as the cells show them, or either alone. A bound may carry a time, to the minute or second: `"2026-03-01T08:00"` to `"2026-03-01T08:59"` keeps that hour. Add `except` for days to leave out.
  - `{ "weekday": 1, "hour": 3 }`: moments on a weekday (1 is Monday, 7 Sunday) in an hour (0 to 23), or either alone, with days or without. A time written with an offset counts on its own clock, as in [`weekHours`](#charts). Clicking a cell of that heatmap sets this filter.
  - `{ "contains": ["X-"] }` or `{ "equals": ["ORD-1", "ORD-2"] }`: text. `contains` ignores case and accents, so `"zofie"` keeps `Žofie`. `equals` ignores case only.
  - `"duplicates"`: items whose value appears more than once.
  - `"empty"`: empty cells, on any kind of column. Empty means no such field (shown as —), `null` or `""`.
  - `"notEmpty"`: every other cell. `0`, `false` and `[]` are values.
  - `{ "empty": ["null", "emptyString"] }`: only these kinds of empty: `"missing"` (no such field), `"null"`, `"emptyString"` (`""`), each once. This is for an API where they mean different things: never sent, cleared, typed blank.
- **`aggregate`**: a total in the footer row. The column menu sets it too.
  - **Totals**: `count`, `distinct`, `sum`, `avg`, `min`, `max`. `min` and `max` take numbers and dates; text has none.
  - **Spread**: `median`, `stdev` (sample standard deviation, as Excel's `STDEV.S`), `range`, `p90`, `p95`, `p99` (as Excel's `PERCENTILE.INC`). Dates take `median` too.
  - **A percentile needs enough values** to mean more than the extreme one: 10 for p90, 20 for p95, 100 for p99.
  - **In a table shown as a tree**, each group's line carries its own items' total. Sorting by the column ranks each level's groups by their totals, so a folder ranks by its size.
- **`scale`**: a color scale behind a number column: `shade`, `bar`, `diverge`. A column of lists of objects is scaled by how many each holds. See [Color scales](css.md#color-scales).
- **`range`**: the values that color scale runs between, low to high, such as `[1, 5]` for a rating out of 5. Unset, it runs between the column's own lowest and highest.
- **`convert`**: convert money to one currency. See [Currency conversion](#currency-conversion).

### Layout (`view`)

`view` forces how a structure is laid out:

- **`auto`, `table`, `list`, `object`, `chips`.**
- **`sparkline`**: draws a list of 5 to 1,000 finite numbers as an inline sparkline with its last value beside it.
- **`json`**: the structure written out as JSON, colored, with Copy, whatever the file's format. A YAML file's part reads as JSON.
- **`code`**: the structure as written, colored, with Copy.
  - Comments and spacing are kept. It shows without its key, in the file's language. A markdown table shows as its pipes.
  - A masked or selected document, or a host without the text, writes it out as JSON.
  - A table's **…** menu sets it (**Show as code**), and so does the right-click menu of a table too small for a toolbar. The **Table** and **Cards** buttons above the code take it off.
  - **Save view** writes either on the table's own path.
- **`pivot`**: turns `{ a: {…}, b: {…} }` into one item per key, with a column for each of `a` and `b`. It's automatic for:
  - translations keyed by language, with missing keys highlighted
  - configs keyed by environment, with differences highlighted
- **`sourceLanguage`**: on translations compared, the language the others' placeholders are held to, such as `"en"`. Set it on the object that holds the languages, or on `$` for files opened together. Without it, it's English where English is nearly complete, else the language with the fewest missing texts.
- **`diff`**: compares two lists of items, matched by a key column. On two texts (`{ "draft": "…", "final": "…" }`), it shows them side by side, line by line, colored as `language` names. Both comparisons of data, `pivot` and `diff`, follow the `compare` rules; two texts are compared as written. See [Comparison rules](comparison-rules.md).
- **`graph`**: draws a table's items as links between two of its columns, named by `from` and `to` (such as `"origin"` and `"destination"`). **Graph** in a column's menu and the drop-downs in the graph's heading set all three, and **Save view** writes them.
- **`tiles`**: a list shown as a file manager's icons. See [below](#tiles).
- **`gallery`**: thumbnails of items that each hold an image, with their details in a table under them. The image can be a path in the opened folder, or one in the data.
- **`playlist`** and the other views for sound, images and video: see [sound and music](../packages/music/README.md), [images](../packages/images/README.md) and [video](../packages/video/README.md).

#### Tiles

- Each item is a tile, named by its `title` field (`"title": "path"`).
- A tile shows an image it holds, or the icon a column's `icons` option gives its value: `"type": { "icons": { "folder": "folder", "json": "file-json" } }`.
- The icons are `folder`, `file`, `file-text`, `file-json`, `file-code`, `table`, `image`, `music`, `video`, `archive`, `book-open`, `file-plus`, `folder-plus`, `settings`, `sparkles`, `alert` and `lock`.
- `tileSize` is `small`, `medium` (unset) or `large`.
- Tiles show a page at a time, as a table does, by the same `pageSize` and `pager` options. Unset, the reader's **Items per page** applies, else 100. Tiles page even under `"pager": "none"`.
- `badge` names a field whose value marks its tile, where an item has one. The mark is a small icon in the corner (that field's `icons` option), with a name on hover (its `values` option):

  ```json
  {
  	"$": { "view": "tiles", "badge": "state" },
  	"state": {
  		"hidden": true,
  		"icons": { "gone": "alert" },
  		"values": { "gone": "Not there" }
  	}
  }
  ```

### Charts

Chart options go on the table: on `$` when the data is the list itself, or on the list's path when it's inside (`"$.orders"` for `{ "orders": [...] }`).

- **`chart: "treemap"` with `tree`** (no `groupBy`): the tree as nested rectangles.
  - The rectangles are sized by a column the table sums (`aggregate: "sum"`). Where it sums several, `measure` picks one.
  - The toolbar's Treemap button opens and closes it too.
- **`groupBy` with `chart`, `measure` and `split`**:
  - `chart` is `bar` (horizontal), `column` (vertical), `line`, `pie`, `treemap` or `boxPlot`.
  - `measure` is the number column whose sum per group the chart shows. Unset, the chart counts items. For `boxPlot`, it is the column whose values it spreads.
    - **Amounts in several currencies** get a measure per currency. `"measure": { "column": "amount", "currency": "EUR" }` picks one, and Save view writes it that way.
    - `"measure": "amount"` names the column, and its first currency stands for it.
  - `split` is the column to stack by, one with 2 to 12 values among its first 2,000 items.
  - Without `groupBy`, they do nothing.
  - A `line` over groups that aren't dates draws bars.

  ```json
  { "$.orders": { "groupBy": "city", "chart": "pie", "measure": "items" } }
  ```

  This charts items by city: each slice is the sum of `items` over that city's orders.

- **`period`**, when `groupBy` names a date column: what each group spans. Each date counts in the period its cell shows: a time written without a time zone as written, any other in the time zone the dates are shown in.
  - `day`, `week` (ISO weeks, from Monday), `month`, `quarter` or `year`.
  - `exact` makes each distinct value its own group.
  - Unset, it is the period that gives a handful to a few dozen groups over the dates' span.
  - Picking one in the table's **Group dates by**, then **Save view**, writes it.

  ```json
  {
  	"$": {
  		"groupBy": "date",
  		"period": "quarter",
  		"chart": "column",
  		"measure": "units"
  	}
  }
  ```

- **`weekHours`**: a date column's moments as a heatmap of the week, a row per weekday from Monday and a column per hour: `"$": { "weekHours": "time" }`.
  - **Each moment counts on its own clock.** A time written with an offset (`2026-03-02T03:10:00+01:00`) counts at the hour written, wherever you read it. So does a time written without one. A moment written as a number (epoch seconds or milliseconds) counts in the time zone dates are shown in.
  - **The working week is outlined**: Monday to Friday, 9:00 to 17:00, the same for every reader.
  - Items whose date has no time of day aren't counted; a note under the heatmap says how many.
  - Clicking a cell filters the table to its items, and clicking it again clears that.
  - The column menu's **Weekday × hour** opens and closes it, on a date column with times of day, and so does its line in the table's **Chart** picker.
- **`scatter`**: `"$": { "scatter": { "x": "area", "y": "price", "color": "city" } }`.
  - `x` takes a column of numbers or dates, `y` one of numbers. Dates are drawn on an axis of time.
  - Where no item makes a dot, the chart says why, and so does the command line.
- **`scatter` with `quadrants`** makes a quadrant chart:
  - Each axis is on the scale its values are given on: 0–1, 1–5, 0–10, 0–100, or else their range.
  - Each axis is split at its middle, or at `split` (`{ "x": 3, "y": 3 }`). Dates across are always split in the middle of their span.
  - Each dot is named by the table's `title` field.
  - The quarters are named by four names (top right, top left, bottom left, bottom right), or not at all (`true`).

  ```json
  {
  	"$": {
  		"title": "feature",
  		"scatter": {
  			"x": "useful",
  			"y": "cool",
  			"quadrants": ["Build now", "Toys", "Drop", "Chores"]
  		}
  	}
  }
  ```

### Notes on items and values

A note says what a value or an item is about, where the data can't: "Test record, created for the refund flow", "Corrected by hand on 3 Nov". It shows as a small mark in the cell, and its text on hover.

Right-click a value and pick **This value…** or **This item…** on the **Note** line. A button is marked where a note is there to edit. Type it and press Enter. **Save view** writes it into the aui file.

Notes go on the list, kept by each item's key:

```json
{
	"$.employees": {
		"notes": {
			"E09": "Left on 31 October.",
			"E17": { "salary": "Corrected by hand on 3 Nov." }
		}
	}
}
```

- **The key** is the field whose values are all different, an ID before a name. A note stays on its item when lines are added, removed or reordered.
- **A table without such a field** takes no notes, and its menu says so.
- An item's note shows on its key's cell, a value's note on that value.
- **In a diff of two lists**, notes go on the comparison (`"$"`), kept by the column the items are matched by, and into the comparison's rules file.
- **An exported page** shows the notes as the app does. `arbitrary-ui report` lists each table's notes, so an agent reads why a value is as it is.

## Currency conversion

A money column whose items use different currencies can't be summed as it is. `convert` adds a converted column next to it, such as **Amount (EUR)** (key `amount_EUR`), and leaves the original untouched.

```json
{
	"amount": {
		"convert": {
			"to": "EUR",
			"rate": "exchangeRate"
		}
	},
	"price": {
		"convert": {
			"to": "EUR",
			"rate": "czkPerEur",
			"divide": true
		}
	},
	"total": {
		"convert": {
			"to": "EUR",
			"rates": {
				"CZK": 0.04,
				"USD": 0.92
			}
		}
	}
}
```

- **`rate`**: a field on each item. The amount is multiplied by it, or divided with `divide: true`, for "units per target" rates. The data can't tell the two apart, so the option has to say.
- **`rates`**: a fixed table keyed by the item's `currency` field. 1 unit of the key is that many units of `to`.
- It needs `rate` or `rates`. A key it doesn't know, or a value of the wrong type, drops the whole `convert`, and the aui file's errors say so.
- Items already in `to` need no rate.
- Items that can't be converted are left out of totals, rather than added in the wrong unit.
- The converted column is an ordinary column: you can total, sort, group, chart and export it. An `aggregate` on the source moves to it, because a total of mixed currencies means nothing.
- When items have a field named like `exchangeRate` or `fxRate`, the column's menu offers the same conversion without an option.

## Options for a whole folder

A folder's `aui.json` applies to every data file in its folder. Subfolders don't get it: each folder has its own.

- It takes the same keys and options as a data file's own aui file, `"$"` and paths included.
- **The data file's own `orders.aui.json` wins** over the folder's, option by option.
- **When options come from more than one aui file**, a note above the document names each, with how many of its options apply. Click a name to open the file, at its entry when one entry set them all. `arbitrary-ui options` lists which file each option comes from ([cli.md](cli.md#where-each-option-comes-from)).
- **Files opened or dropped together** are compared as one document. Each file's own `.aui.json` applies to its part. The `aui.json` of each file's folder applies to the whole comparison. When the files come from two folders whose `aui.json` set one option differently, neither applies, and the page says so.

### Options for some files only

A `files` list gives options to the data files its entries name. Each entry takes the same keys as the aui file, and `match` names the files. This keeps one view for an export that arrives under a new name every month:

```json
{
	"amount": { "format": "money", "currency": "EUR" },
	"files": [
		{
			"match": "statement-*.csv",
			"$": { "sort": [{ "by": "date", "dir": "desc" }], "chart": "bar" },
			"category": { "label": "Category" }
		}
	]
}
```

- **`match`** is a file name or a list of them. `*` stands for any run of characters and `?` for one. Letter case doesn't count. A name has no folder in it: an entry names files in its own aui file's folder.
- **An entry's options lay over the rest of the file** for the files it matches. When several entries match, the later ones win.
- **A `files` key holding an object** is a field named `files`, like any other key.
- A data file's own aui file may hold entries too, though they can only match that file.

## Labels in other languages

Labels are written in the aui file, with the other options. A field's `label`, and what each of its values reads as under `values`, holds either one text for every language or an object of texts keyed by language. `pt-BR` and other regional tags work too:

```json
{
	"amount": { "currency": "EUR", "label": { "en": "Amount", "cs": "Částka" } },
	"status": {
		"format": "chip",
		"label": { "en": "Status", "cs": "Stav" },
		"values": { "paid": { "en": "Paid", "cs": "zaplaceno" } }
	},
	"orderNumber": { "label": "Order no." }
}
```

A folder of many small files in many languages needs only one file with its labels: the folder's `aui.json` ([Options for a whole folder](#options-for-a-whole-folder)).

### Which wording shows

- **Your language** is the one picked in the settings, else the browser's. In VS Code it's VS Code's display language.
- **The closest language wins**, from region to language to English: `cs-CZ`, then `cs`, then `en`.
  - A text written for every language comes before English.
  - A field your language leaves out reads in English when the file has it.
  - With none of those, the field has no label, and its key reads as a heading.
- **Labels and values merge language by language** across the files that apply. A nearer `{ "en": "Total" }` keeps a farther file's `cs`. A nearer text for every language replaces the farther one's whole.
