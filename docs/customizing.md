# Customizing

This doc says how to change what the preview shows and how it looks. Everything here lives in files beside the data, so it travels with the data. For `orders.json`, these are:

- `orders.aui.json`, the aui file: its options, such as how each field shows, its label, sort and charts
- `orders.css`: its styles
- `orders.schema.json`: its JSON Schema

A folder's `aui.json` sets options for every data file in that folder and below it ([Options for a whole folder](#options-for-a-whole-folder)).

In the web app, each file has its own tab beside the Data tab, named after the file.

- [The aui file](#the-aui-file)
- [Currency conversion](#currency-conversion)
- [Comparison rules](#comparison-rules)
- [JSON Schema](#json-schema)
- [Comments in YAML](#comments-in-yaml)
- [Number formats in a workbook](#number-formats-in-a-workbook)
- [XML](#xml)
- [Labels in other languages](#labels-in-other-languages)
- [Options for a whole folder](#options-for-a-whole-folder)
- [The UI's language](#the-uis-language)
- [Custom CSS](#custom-css)
- [Color scales](#color-scales)
- [Themes](#themes)

## The aui file

The aui file is a JSON object. Each key says which field it applies to. Each value holds that field's options, which say how it shows.

The editor checks and completes the options as you type. In the web app it also offers the data's own field names and paths where a key goes, and a field's values under its `values`, `tones` or `icons`. **Reference** beside it opens the options reference: what the option under the cursor does, with each of its values and what that value does. The **Aui file schema** example lists every option the same way.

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

The side panel holds a table's columns and a column's settings. The columns button in the table's toolbar opens it, and **Column settings…** in a column's menu opens it on that column. It sits beside the table where the window, or the pane the preview is in, has room for both, and below the table where it hasn't, as on a phone; either way the table doesn't move. Below, it would cover a table near the bottom of the window, so opening it scrolls that table up into sight first. Its list shows or hides each column, shows one on a line below each row, and moves a column by dragging its grip, or with Alt+↑ and Alt+↓. Clicking a column there opens its settings under it, and clicking it again closes them: how its values read and its name, each choice showing the value you right-clicked as it would read. Options only the aui file keeps show where the view can be saved; an order you dragged is saved as the `columns` option, the columns in your order and then `"..."`.

An object's field, in a card, a detail row or an object view, takes its own right-click: **Field settings…** opens the same settings in the side panel. What it sets applies to that field in every item of its list (`"$.orders[].customer.name"`), never to one item alone. Right-click the field's name for the field itself, or inside its value for the deepest field there.

A column hidden or shown is written only where it differs from the default, which hides the columns that few items fill.

### Saving what you set in a table

Until what you set is in the aui file, a strip above the preview says "Your changes to the view aren't saved in the aui file yet." and offers three choices:

- **Save view** writes it into the aui file, on the table's own path (`"$.orders"`, `"$.orders[].status"`). It leaves the rest of the file as it was.
- **Always save** does the same, and from then on saves every file's view changes at once. The settings turn this off again: **Save view changes at once** in the web app, `arbitraryUi.saveViewAutomatically` in VS Code.
- **Discard** throws the changes away.

A table opened inside a list's item is written for every item (`"$.orders[].lineItems"`), because the items share one layout. A pivot's or a grouped table's settings aren't written.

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

### Keys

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

### Keys in a markdown file

A markdown file's tables, code blocks of data and embedded files are reached by name. That way, editing the text around them doesn't move their options off them. There are four ways to name a block:

- **The name on the fence**, after the language. ` ```csv #sales ` (or Pandoc's `{#sales}`) is `"$.blocks.sales"`, and its column is `"$.blocks.sales[].city"`. GitHub and other renderers show the language alone and ignore the name.
- **The embedded file's name**, without its extension. `[Timings](data/timings.csv "embed")` is `"$.blocks.timings"`, and its column is `"$.blocks.timings[].ms"`. When two blocks have the same name, the first one takes it. The embedded file's own aui file applies too, and the document's options win over it.
- **The heading above it.** The first table or code block under `## Over time` is `"$.blocks[\"#over-time\"]"`. That is the heading's anchor, as GitHub links to it. A heading written twice is numbered from its second, `#over-time-1`, as on GitHub. A renamed heading loses its options.
- **Its place**, counting the text between blocks as blocks too. `"$.blocks[3].value"` is a code block, and `"$.blocks[5].rows"` a table. Adding a paragraph above it moves it.

**Save view** names a block by its fence name or its embedded file's name, else by its heading. It uses the block's place only when it has neither.

### Options

#### What a field is called and whether it shows

- **`heading`**, on `$` only: the document's title, in big letters above everything. It is also an exported page's title and file name. It doesn't touch a `title` field in the data, or the `title` option below.
- **`select`**, on `$` only: a JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)). Only what it finds shows, for example `"$.data.products"` or `"$..orders[?@.total > 100]"`.
  - **One match** shows as that value, still at its place in the document. So the other options name it by its paths in the document (`$.data.products[].price`), and Alt+click still finds it in the editor.
  - **Several matches** show as a list of them, under a caption that counts them. The list is a document of its own, which other options name from `$` (`$[*].price`). Alt+click still finds a value in the editor. Schema flags don't show, because the schema describes the file, not the list.
  - Field names apply either way, and so do masks.
  - The query reads the values as written, before the masks. So a filter on a masked field (`$.users[?@.email == 'ann@example.com']`) still finds the item, which shows masked.
  - Search covers what shows: a match outside what the query finds isn't listed.
  - When nothing is found, or the query isn't JSONPath, a message says so where the document would be.
  - The query runs in the background, so a slow one never freezes the page. An example is a filter's `match()` or `search()` with a pattern like `(a+)+$`. Change the option and it stops. The Chromium extension's pages can't start a background worker, so there it runs on the page.
  - An export carries only what the query finds, masked, and doesn't run the query again when it opens. It leaves the schema out, which describes the whole file. When nothing is found, it carries none of the document and says so.
- **`label`**: the name shown instead of the key. The column's settings panel, or F2 on its heading, sets it; an empty name gives the key's back.
  - Without it, a key reads as words: `orderTotal` → "Order Total", `priceCZK` → "Price CZK".
  - A heading a person wrote shows as written. That covers every heading of a markdown table, and a CSV header with a space or a sign in it (`Value (CZK)`, `Unit price`).
  - A CSV header shaped like a key (`unit_price`) reads as a key does.
- **`labelHidden`**: `true` hides the name where it sits beside its value: in cards, in a row's detail and among an object's fields. The value then takes the name's room. Screen readers still hear the name, in the reader's language when `label` gives one. A table column keeps its header, which holds sorting and the column menu. **Show label** in the column's settings, among cards or details, turns it off and on.
- **`description`**: what the field means, shown on hover over its name. The column's settings panel sets it.
- **`hidden`**: don't show the field. A table column starts hidden but stays in the column list, so you can show it. `false` shows a column that would otherwise start hidden. These start hidden on their own:
  - in a table of 50 items or more, a column that fewer than 1 in 20 items fill, except in a log
  - in a table of 2 items or more, a column that no item fills, except in a log
  - OData's own fields, in any table: `__metadata`, a column of `__deferred` links, and `@odata.*` and `odata.*` annotations. `__metadata` and `@odata.type` stay when the items' types differ.
- **`mask`**: hide the value. Copies, charts, exported pages and the command line only ever get the mask, so the value never leaves your machine through them. Search in the app still finds the value as written: the file you opened still holds it, and the mask only keeps it off the screen. An exported page doesn't hold it, so its search can't find it. In a markdown file it reaches the data in its code blocks, its tables and its front matter (`"$.blocks[3].value[].email"`, or a field name), also when two markdown files are compared as text. By contrast, `hidden` only stops showing a field, and an exported page still carries it. The masks are:
  - `"redact"`: a fixed-length `••••••••`, however long the value was.
  - `"ends"`: the last letters and digits, a quarter of them and at most 4, with separators kept: `•••• •••• •••• 4242`, `+••• ••• ••• 456`. You can recognize it by its end, but it shows the value's length and layout.
  - `"prefix"`: a secret's kind and its first few characters, then `…`: `sk_live_51Hx…`, `ghp_16C7…`. It shows which key it is, but not its length.
  - `"email"`: the first letter and the domain, `z•••@example.com`. A value that isn't an email is redacted.

  A list or object is redacted whole, whatever the mask, and so is a part `select` picks from inside it. An empty value stays empty.

  The column's settings panel sets it too, under **Mask**. Picking one masks the whole document at once.

- **`collapsed`**: start a section closed (`false` to start it open). Unset, the document's top two levels start open, and so does a section that is all its parent holds.
- **`title`**: the field that names these objects in summaries, such as `"method"` for payments. Without it, the first of these wins:
  1. a name-like field (`name`, `displayName`…)
  2. a handle (`username`, `email`, `slug`)
  3. a code (`orderNumber`, `sku`)
  4. an id
  5. a category

  Text longer than 40 characters is passed over.

#### How a value shows

- **`format`**: how to show the value. It is ignored when the value can't be shown that way. The formats are:
  - `text`, `plain`, `number`, `money`, `percent`, `bytes`, `duration`, `date`
  - `chip`, `boolean`, `link`, `image`, `email`, `color`, `json`, `markdown`
  - `code`: as written, in the code font, such as a shell command or an expression. CSS, HTML, XML and SQL show as a block, laid out.
  - `audio`: a sound the value links to or carries, with a player

  How a number reads under some formats:
  - `percent`: 15 reads as 15%. A number of 1 or less shows as written, unless `sourceUnit` gives its scale.
  - `duration`: in the unit `sourceUnit` names. Otherwise it shows as written, and its column heading is marked.
  - `date`: as Unix seconds or milliseconds from 1973 to 2096, or in the unit that `sourceUnit` or a key ending in `micros` or `nanos` names. Another number shows as written.

  Under `date`, a string must be ISO 8601, or `/Date(ms)/` as old ASP.NET and OData v2 write it. `05/03/2024` is March 5 or May 3, depending on the country.

  Under `email`, only an address shows as a mail link; anything else shows as detected.

  The column's settings panel sets it too, under **Format**. The formats that can show the value you right-clicked come first.

- **`linkTemplate`**: make every value the key matches a link, for example `"https://store.steampowered.com/app/{value}"`.
  - `{value}` is the value as written, not as shown: `1234`, not `1,234`. A number counts by its value, so `1.50` goes in as `1.5`. The app URL-encodes it, so a space becomes `%20` and a slash stays inside one path segment. The value itself still reads as it did.
  - A template without a scheme is a path to a file beside the data (`"{value}"`, `"docs/{value}.md"`). It opens the way a markdown link to that file does. There, a slash in the value stays a folder. A path that climbs out with `..` or starts at `/` gets no link.
  - Only `http` and `https` templates and paths count. A template without `{value}` is ignored.
  - `null`, an empty string, a structure, a chip or an image gets no link.
  - The option belongs to whoever wrote it: nothing is fetched until you click the link.
  - A link that needs two fields, such as a coordinate, can't be expressed.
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
  - JSON and YAML numbers don't set it. Once read, they are values, and most writers drop a trailing zero anyway.
- **`multiplier`**: multiply a number before showing it, by any number but 0, for a column written in thousands or 万元. With `10000`, `1,234` reads as `12,340,000`. Totals scale with it. The hover shows the value as written, as `1234 × 10000`.
- **`dateFormat`**: `auto`, `date`, `datetime`, `time`, `month` ("Jan 2026"), `iso`, or `relative` ("3 days ago", with the exact date on hover). You can also set it per column in its settings panel.
- **`sourceClock`**: what a two-part clock under a duration counts.
  - `h:mm`, such as a flight's `2:15` or a timesheet's `7:30`.
  - `m:ss`, such as a track's `3:45`.

  Without it, such a clock shows as written, and its column heading is marked. One exception: when one clock in the column has hours (`45:00` beside `1:00:00`, as players write lengths), the column is read as `m:ss`. A song's length beside its sound is `m:ss`.

- **`sourceZone`**: the IANA time zone that a date-time without an offset was written in. Examples: `"UTC"` for Python's `utcnow().isoformat()`, or `"Europe/Prague"` for a MySQL `DATETIME` written there.
  - Without it, such a time (`2024-03-05T14:30:00`) shows as written, whatever your time zone, and never as "in 5 hours". Its column heading is marked.
  - With it, the time is a moment, like one with an offset.
- **`values`**: what a value reads as, such as `{ "P": "Paid" }`. The value as written shows on hover. `tones` and CSS keep using the value as written. A number counts by its value: `1.50` and `1.5` are the same value, and the key is written `"1.5"`. The same goes for `tones`, `icons`, `filter` and comparisons.
- **`tones`**: a chip's color per value: `good`, `bad`, `warn`, `neutral`. Only a value shown as a chip, or a yes/no mark, takes it. Give another value `"format": "chip"`. A column's filter sets both: each value in its list can be renamed, and on chips given a color.

##### Units (`sourceUnit`)

`sourceUnit` names the unit the data's number is in, not how it shows.

| The number is | `sourceUnit`            | Without it                                                                                 |
| ------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| A duration    | `ms`, `s`, `min` or `h` | Shows as written under some keys, its column heading marked (see below)                    |
| A percentage  | `fraction` or `percent` | A value of 1 or less shows as written, its column heading marked (see below)               |
| A bitrate     | `bps`, `kbps` or `Mbps` | A bare `bitrate` shows as written, its column heading marked                               |
| Basis points  | `bp`                    | `basisPoints` needs none. A bare `bp` (also base pairs) shows the unit without the percent |

- **Durations.** A number with a unit shows as a duration: `90` with `"s"` reads 1.5 min.
  - Without it, a number under a key that only says `duration`, `elapsed`, `latency`, `ttl`, `timeout`, `interval`, `uptime` or `delay` shows as written, and its column heading is marked. 180 is three minutes in one API and 0.18 s in another.
  - A key that says its unit (`durationMs`, `retentionInDays`, `elapsedMicros`) needs none, nor does an ISO 8601 duration (`PT3M`).
- **Percentages.** `fraction` means 0.15 is 15%. `percent` means 15 is 15%.
  - Without it, a percentage of 1 or less shows as written, and its column heading is marked, because 0.5 may be half or half a percent.
  - One value above 1 puts its whole column on 0–100.
  - A `range` of `[0, 1]` or `[0, 100]` also says the scale.
  - A ratio, probability or confidence is a fraction, and so is a rate the key qualifies (`conversionRate`, `errorRate`).
  - A bare rate, share or progress shows as written.
- **Bitrates.** A bare `bitrate` shows as written, and its column heading is marked. Subsonic's `bitRate` of 320 is kbps, while ffprobe's `bit_rate` is bits per second. A key that says its unit (`bitrateKbps`, `bitsPerSecond`) needs none.
- **Basis points.** With `bp`, 30 reads `30 bp`, with `0.30%` on hover.

#### Tables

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
- **`compute`**, on the table: columns worked out by a formula, named by the key: `{ "total": "price * qty" }`.
  - A formula names a field as it is, or in backticks when the name has spaces: `` `Unit price` * qty ``. It can read the columns computed before it.
  - `[ ]` marks a list: `sum(lines[].total)` adds up every line's total, `count(lines[refund])` counts the lines a condition keeps, `sum(lines[].(price * qty))` works a value out per line first.
  - Inside the brackets, names are the list item's fields, and `@` is the item itself: `count(tags[@ == 'gift'])` on a list of texts. `row` is the table's item. A field whose name starts with `@`, as JSON-LD's `@id`, is written as it is.
  - Dates subtract to a duration, which compares with one written as `3d`, `12h` or `30m`: `deliveredAt - placedAt > 3d`.
  - A function goes before its first value or after it: `round(price, 2)` is `price.round(2)`.
  - An empty cell gives an empty result, as in SQL. `firstOf(discount, 0)` takes 0 where the cell is empty.
  - A formula with a mistake adds no column, and an item it fails for gets an empty cell.
  - A computed column shows right after the first column its formula reads; `columns` places it like any other.
  - **New column** in a column's right-click menu writes the common ones for you: a list's total (`sum(lineItems[].total)`), its count (`count(lineItems[])`) and the span of its dates (`max(events[].at) - min(events[].at)`), the time from one date to another (`deliveredAt - placedAt`), and the time since the item before, in time order, such as the gaps in an event log (`since(time)`).
- A list of one item usually reads as a list of fields. With `columns`, `cards` or `compute` set on its place it is a table, so it has the same columns as its siblings with more items.
- **`unnest`**, on the table: lists of objects to split it along, named in turn. `["departments", "projects"]` on a table of companies gives one item per project of each department. Each item starts with what it sits under, a column per list: the company, then the department. **Split into rows** in a column's menu does the same, one list at a time, and a line above the table goes back a step.
- Columns added from nested fields, or converted, aren't in the file. `arbitrary-ui add-fields` writes a copy of the file where they are ([cli.md](cli.md#a-copy-with-the-added-columns)).
- **`width`**, on a column: its width in pixels, as dragging its edge sets it. A double-click on the edge still fits it to its content.
- **`pinned`**: keep a column at an edge while the table scrolls sideways. `"start"` pins it to the edge the table starts from, the left, and `"end"` to the other, for example a total or a status. Without the option a column scrolls with the rest. The one exception is a comparison's key column, which starts pinned at the start. You can also set it from the column's menu.
- **`detail`**: show a column in full on a line under each row, instead of as a column, for example a description or a message. Search, sort and filters still use it.
- **`cards`**, on the table: `true` shows every column below its row, so each item reads as a card of fields. An object, list or table shows under its label, indented. The toolbar's **Cards** does the same, and **Save view** writes it so. A column's own `"detail": false` keeps it a column.
- **`cardsPerRow`**, on the table, with cards: lays up to that many cards side by side, and fewer where the pane is too narrow for them. The number beside the toolbar's **Cards** sets it too, and **Save view** writes it. On a phone only one card fits, so the number isn't shown there.
- **`pageSize`**: items per page. Unset, the reader's **Items per page** in the display settings applies, else 25, or 100 in a table shown as a tree.
- **`pager`**: where the page buttons sit: `"top"`, `"bottom"` or `"both"`. With `"bottom"`, the item count shows even on one page. Unset, it follows the reader's display settings. Set, it wins over them for this table.
  - `"none"`: no pages. The table scrolls through every item, and only the items on screen are drawn, so even a table of many thousands opens at once. The web app's folder tables use it.
- **`valueDistribution`**: `false` leaves out the value distribution under each heading, how the column's values divide up. Unset, a table of 20 items or more shows it, up to the reader's **Items read to judge columns** in the display settings (5,000 unless changed): past that, counting every item slows opening. `true` shows it on a bigger table too.
- **`tree`**, on the table: the column of `/`-separated paths (`"docs/setup.md"`) to nest its items by. Each folder is a line that opens and closes, and each item is named by the last part of its path. A path ending in `/` (`"drafts/"`) is a folder of its own, shown even with nothing in it. A button switches between the tree and the flat table.
- **`sort`**, on the table (`$` for a root list, `orders` for a list inside): the column it opens sorted by. Give `"amount"`, or `{ "by": "amount", "dir": "desc" }`.
- **`filter`**, on a column: what it opens filtered to. You can change or clear it, and once cleared, it stays cleared. The filters are:
  - `["paid", "shipped"]`: these values. `null` keeps empty cells.
  - `{ "except": ["Vienna"] }`: every value but these. On a number or date column, give numbers or `yyyy-mm-dd` days.
  - `{ "min": 100, "max": 500 }`, or either alone. Add `except` for numbers inside the range to leave out.
  - `{ "from": "2026-03-01", "to": "2026-03-31" }`: days in the display time zone, or either alone. Add `except` for days to leave out.
  - `{ "contains": ["X-"] }` or `{ "equals": ["ORD-1", "ORD-2"] }`: text. `contains` ignores case and accents, so `"zofie"` keeps `Žofie`. `equals` ignores case only.
  - `"duplicates"`: items whose value appears more than once.
  - `"empty"`: empty cells, on any kind of column. Empty means no such field (shown as —), `null` or `""`.
  - `"notEmpty"`: every other cell. `0`, `false` and `[]` are values.
  - `{ "empty": ["null", "emptyString"] }`: only these kinds of empty: `"missing"` (no such field), `"null"`, `"emptyString"` (`""`), each once. This is for an API where they mean different things: never sent, cleared, typed blank.
- **`aggregate`**: a total in the footer row: `count`, `distinct`, `sum`, `avg`, `min`, `max` (numbers and dates; text has none), or how the values spread: `median`, `stdev` (sample standard deviation, as Excel's `STDEV.S`), `range`, `p90`, `p95`, `p99` (as Excel's `PERCENTILE.INC`). A percentile needs enough values to mean more than the extreme one: 10 for p90, 20 for p95, 100 for p99. Dates take `median` too. You can also set it from the column's menu. In a table shown as a tree:
  - Each group's line carries its own items' total under the column too.
  - Sorting by that column ranks each level's groups by their totals, beside its items. For example, a folder ranks by its size.
- **`scale`**: a color scale behind a number column: `shade`, `bar`, `diverge`. A column of lists of objects is scaled by how many each holds. See [Color scales](#color-scales).
- **`range`**: the values that color scale runs between, low to high, such as `[1, 5]` for a rating out of 5. Unset, it runs between the column's own lowest and highest.
- **`convert`**: convert money to one currency. See [Currency conversion](#currency-conversion).

#### Layout (`view`)

`view` forces how a structure is laid out:

- **`auto`, `table`, `list`, `object`, `chips`.**
- **`json`**: the structure written out as JSON, colored, with Copy, whatever the file's format. A YAML file's part reads as JSON.
- **`code`**: the structure as written, colored, with Copy.
  - Comments and spacing are kept. It shows without its key, in the file's language. A markdown table shows as its pipes.
  - A masked or selected document, or a host without the text, writes it out as JSON.
  - A table's **…** menu sets it (**Show as code**), and so does the right-click menu of a table too small for a toolbar. The **Table** and **Cards** buttons above the code take it off.
  - **Save view** writes either on the table's own path.
- **`pivot`**: turns `{ a: {…}, b: {…} }` into one item per key, with a column for each of `a` and `b`. It's automatic for:
  - translations keyed by language, with missing keys highlighted
  - configs keyed by environment, with differences highlighted
- **`diff`**: compares two lists of items, matched by a key column. On two texts (`{ "draft": "…", "final": "…" }`), it shows them side by side, line by line, colored as `language` names. Both comparisons of data, `pivot` and `diff`, follow the `compare` rules; two texts are compared as written. See [Comparison rules](#comparison-rules).
- **`graph`**: draws a table's items as links between two of its columns, named by `from` and `to` (such as `"origin"` and `"destination"`).
- **`tiles`**: a list shown as a file manager's icons. See [below](#tiles).
- **`gallery`**: thumbnails of items that each hold an image, with their details in a table under them. The image can be a path in the opened folder, or one in the data.
- **`playlist`** and the other views for sound, images and video: see [sound and music](../packages/music/README.md), [images](../packages/images/README.md) and [video](../packages/video/README.md).

##### Tiles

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

#### Charts

Chart options go on the table: on `$` when the data is the list itself, or on the list's path when it's inside (`"$.orders"` for `{ "orders": [...] }`).

- **`chart: "treemap"` with `tree`** (no `groupBy`): the tree as nested rectangles.
  - The rectangles are sized by a column the table sums (`aggregate: "sum"`). Where it sums several, `measure` picks one.
  - A click on a group opens it, and a path above goes back up.
  - The toolbar's Treemap button opens and closes it too.
- **`groupBy` with `chart`, `measure` and `split`**:
  - `chart` is `bar` (horizontal), `column` (vertical), `line`, `pie`, `treemap` or `boxPlot`.
  - `measure` is the number column whose sum per group the chart shows, with or without a total on it in the table. Unset, the chart counts items. For `boxPlot`, it is the column whose values it spreads. A column of amounts in several currencies gets a measure per currency. To pick one, write `"measure": { "column": "amount", "currency": "EUR" }`. Save view writes it that way. `"measure": "amount"` names the column, and its first currency stands for it.
  - `split` is the column to stack by, one with 2 to 12 values among its first 2,000 items.
  - Without `groupBy`, they do nothing.
  - A `line` over groups that aren't dates draws bars.

  ```json
  { "$.orders": { "groupBy": "city", "chart": "pie", "measure": "items" } }
  ```

  This charts items by city: each slice is the sum of `items` over that city's orders.

- **`period`**, when `groupBy` names a date column: what each group spans, in the time zone the dates are shown in.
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

- **`scatter`**: `"$": { "scatter": { "x": "area", "y": "price", "color": "city" } }`.
- **`scatter` with `quadrants`** makes a quadrant chart:
  - Each axis is on the scale its values are given on: 0–1, 1–5, 0–10, 0–100, or else their range.
  - Each axis is split at its middle, or at `split` (`{ "x": 3, "y": 3 }`).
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

Right-click a value and pick **This value…** or **This item…** on the **Note** line. A button is marked where a note is there to edit. Type it and press Enter. **Save view** writes it into the aui file.

A note says what a value or an item is about, where the data can't: "Test record, created for the refund flow", "Corrected by hand on 3 Nov". It shows as a small mark in the cell, and its text on hover.

Right-click a value and pick **Add a note on this value…** or **Add a note on this item…**. Type it and press Enter. **Save view** writes it into the aui file.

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

## Comparison rules

Calling the same API twice gives two responses that differ in their `requestId` and `timestamp` every time. Compared as they are, those two items hide the delivery date that really moved.

`compare` says which differences don't count. It works the same in every comparison:

- files opened together
- a `pivot` view
- a `diff` of two lists

```json
{
	"$": {
		"compare": {
			"tolerance": 0.01,
			"trim": true
		}
	},
	"requestId": {
		"compare": false
	},
	"timestamp": {
		"compare": false
	},
	"status": {
		"compare": {
			"ignoreCase": true
		}
	},
	"warehouses": {
		"compare": {
			"unordered": true
		}
	}
}
```

- **`false`**: not compared. The field still shows, marked **not compared**, and never counts as a difference. A diff's column says so in its heading.
- **`unordered`**: a list holds the same items in any order. Lists of objects are matched by their id field where they have one, as they already are side by side. Otherwise they are matched by their values.
- **`by`**: the field a list of objects is matched by, in any order (`"lines": { "compare": { "by": "sku" } }`). On a diff of two lists, it is the column the items are matched by. It applies to that list only.
- **`tolerance`**: numbers at most this far apart are the same: `0.01`. As a share of the larger, write it as text: `"1%"` lets 990 and 1000 pass.
- **`ignoreCase`**: `Shipped` and `SHIPPED` are the same.
- **`trim`**: text that differs only in spaces, tabs or line breaks at its ends is the same.

A value a rule lets pass doesn't count as a difference, but it doesn't disappear either. It shows faintly, and hovering it says what it differs from. A note above the comparison counts them: "The rules let 3 differences pass." In a diff of two lists, such an item counts as unchanged, so turn on **Show unchanged items** to see it.

Where the rules go:

- **On the comparison itself**, a rule applies to every value. That is `"$"` for files opened together, or the path of a `pivot` or `diff`.
- **On a field name, at any depth, or a path**, a rule applies to that field and to what it holds. Its options win over the comparison's. A path starts at the comparison, with `*` for the compared side and `[]` for every item: `"$.*.meta"` in files opened together, `"$.*[].price"` in a diff of two lists.
- **Files opened together** read their rules from the comparison's own aui file: an `.aui.json` opened with them that belongs to none of them by name. For example, `get-order.aui.json` beside `get-order.first-call.json` and `get-order.second-call.json`. When its `"$"` names no view, the view the files ask for is added to it.
  - A folder's `aui.json` above the files can hold rules too, on field names. It is never the comparison's own aui file, so Save view never writes `"$"` or paths into it. Opened or dropped with the files, it applies as the nearest folder's.
  - **Save view** in a comparison without such a file asks which aui file keeps its rules, and remembers it for those files. From then on it is read with them, so one file can keep the rules of many comparisons, such as `api-rules.aui.json` for every pair of API responses.
    - In VS Code, it offers the aui files in the files' folders that already hold rules, or a new one.
    - In the web app, for files picked or dropped together, the browser asks where to save it. A name without `.aui.json` gets it: `rules.json` becomes `rules.aui.json`. Outside a folder you opened, the browser asks again with that name. A compared file's own aui file is refused. An aui file picked with them is theirs from the start.
  - A note above the comparison says how many rules the file brings, such as "2 rules from api-rules.aui.json apply to these files". Rules hide differences, so you see that they apply even when you didn't set them here.
  - Only the `compare` options are written into it, so it serves any comparison. Its other options stay as they are, and a rule you take away is taken out of it.
  - A `compare` in one compared file's own aui file, such as `get-order.first-call.aui.json`, is reported as an error that says where it belongs. Two files could otherwise set different rules for one field.

The comparison has two buttons:

- **Ignore…** turns on rules for letter case, spaces at the ends of text, the order of lists and a tolerance for numbers. **Save view** writes them as the comparison's `compare`.
- **Copy differences…** copies what differs under the rules, as a Markdown list or a JSON Patch. `arbitrary-ui diff` writes the same ([cli.md](cli.md#the-differences-between-two-files)).

Fields that differ wherever they are compared are offered above the comparison, to leave out with one click: **Don't compare them**. That is one of these:

- a field holding a different date and time, or a different ID, in every item of three or more, such as a sync time or an etag
- a field that differs and whose name says it changes with every call, such as `requestId` or `timestamp`

A number, a date alone or a status that changed in every item is the change you came to see, so it is never offered. Nothing is left out until you click, and **Keep comparing** hides the offer.

A field's own rules are in its menu, under **Compare**. Right-click a line of files opened together, or a column's heading in a diff of two lists.

- The menu offers only the rules that would let that field's differences pass, such as letter case for `Shipped` and `SHIPPED`.
- **Unchanged within** offers two tolerances sized to the values: the smallest round step that covers them, as a difference and as a share. Its field takes any other, such as `0.5` or `1 %`.
- In a diff, each rule says how many of the changed items it lets pass ("38 of 40"). The tolerance is sized to the middle difference, so one outlier stays a change.
- **Don't compare** leaves the field out.
- A rule set there shows ticked, and clicking it again takes it away. **Save view** writes it on the field's name, so it applies wherever the field is.
- When the field's name is at several places, such as `order.id` and `customer.id`, an **Applies** line asks where. **Only here**, the default, writes the rule on the path (`$.*.order.id`). **Every “id”** writes it on the name.
- **Ignore…** lists every field's rules under **Rules on fields**, those not saved yet marked so. **×** takes a rule away.

### Expected changes

You compare this month's payroll with last month's, and a raise from 3,000 to 3,300 shows as a change. It's an expected one, so you mark it as expected and say why. Right-click the changed value in a diff of two lists, pick **This change is expected…**, type the reason, and press Enter. **Save view** writes it into the comparison's aui file:

```json
{
	"$": {
		"expected": {
			"E17": {
				"salary": { "from": 3000, "to": 3300, "note": "Raise, HR ticket 412." }
			}
		}
	}
}
```

- **Exactly that change** isn't counted as a change. The item shows as **expected**, the value with a green wash, the reason on hover. The counts above the diff include "1 expected".
- **Any other change to the value**, such as 3,000 → 3,600, counts as a change, as it would without the entry.
- **An expected change that didn't happen**, where the value is still 3,000 or became something else, is named in a note above the diff.
- **Next month** the value starts at 3,300, so the entry says nothing and clears nothing. It stays in the file until you take it away.
- Items are found by their key, the column the diff matches them by. `from` and `to` are values as written: text, a number, true, false or null. `3000` matches a CSV's "3000" too.
- **In files opened together**, such as two API responses, a value has no item key. It is kept by its place instead, the path of what holds it, then its field. Right-click the value's line to mark it:

  ```json
  {
  	"$": {
  		"expected": {
  			"$.order.shipping": {
  				"estimatedDelivery": {
  					"from": "2026-11-12",
  					"to": "2026-11-14",
  					"note": "Carrier delay."
  				}
  			}
  		}
  	}
  }
  ```

  A value at the top is under `"$"`.

- **Copy differences** and the command line's `diff` list an expected change apart, under **Expected changes**, with its reason. The JSON Patch leaves it out.

## JSON Schema

A JSON Schema for the data is read as options. The aui file's options win where both say something.

- `title` names a field or column. `description` explains it on hover.
- `format` (`date-time`, `date`, `duration`, `email`, `uri`) settles how values show.
- `contentMediaType` on a string does too: `image/…` shows its base64 as the image, and `text/markdown` renders it.
- `type: integer` shows no decimals. `multipleOf` shows as many as it has (`0.01` → two).
- `minimum` and `maximum` together, or their `exclusive` forms, set the `range` a color scale runs over. One alone sets nothing: `minimum: 0` says a value can't be negative, not where a scale ends.
- A short `enum` of words shows as chips.
- Named values show their names: `oneOf: [{ "const": "P", "title": "Paid" }]`, or `enum` with `x-enumNames`.
- A table's columns follow the order of its `properties`.
- `$ref`, `allOf` and nullable `anyOf` are followed, and so is each form a `oneOf` or `anyOf` allows.
  - A field one form describes takes its title and format wherever it appears.
  - A field several forms describe takes what they agree on. One form's "Amount" against another's "Refunded" gives neither.
- A `$ref` can point into another file, by its path from the schema's folder (`"defs/money.json#/$defs/amount"`). Generated and OpenAPI schemas split theirs this way. This works when the data is in an opened folder. A file outside that folder, or a URL, is left out.
  - The **Invoices with shared schema** and **Credit notes with shared schema** examples share one file of types.
  - **API response with components** points into an OpenAPI-style definitions file.

### Where the schema comes from

- `orders.schema.json` beside `orders.json`, opened or dropped with it
- the data's own `"$schema"`, when that's a path within an opened folder. A `$schema` URL isn't fetched.

A schema that isn't JSON is left out, and the note about it names the file it was read from, in every host and on the command line.

The **Orders with schema** example shows a terse export made readable this way. For data without a schema, **Make from the data** in the web app's **Schema** tab writes one ([schema-inference.md](schema-inference.md)).

### One of several forms (`oneOf`)

Where the schema says a value takes exactly one of several forms (`oneOf`), the forms show as tabs above the object's fields. The form the value takes is open.

- The other tabs can't be opened. They show what else the value could be. Hovering one gives its `description` and the fields it would have.
- A value that takes none of the forms, or fits several, has no tab open, and a line under the tabs says so.
- In a table, the cell names the form before its summary, and the tabs show when it opens.
- `anyOf`, where a value may fit several forms at once, shows no tabs.

A tab is named by the first of these that exists:

1. the form's `title`
2. the value that tells the form apart: `"type": { "const": "bank_transfer" }` → Bank Transfer, or the name the aui file gives that value
3. the definition it refers to (`#/$defs/BankTransfer`)
4. a field no other form has

The **Payments by method** and **Webhook deliveries** examples show both `oneOf` and `anyOf`.

### Checking the data

The data is checked against the schema too. A value that breaks it carries a red flag, and hovering it says what the schema expects there. Values that break it include:

- a wrong type
- a value the schema doesn't list
- a number past its `minimum` or `maximum`
- a required field left out

A required field that has nowhere to show is named where it would be:

- a column no item holds, on the table's header
- an object's missing fields, on its title, in red
- the document's own missing fields, above its fields

The check runs beside the page, so a large file shows first and its flags follow. Exported pages carry the schema and check it the same way.

### The schema over the structure

The Structure pane's **Schema** button lays the schema over the structure. It shows how well the data covers what the schema allows, which flags on single values can't:

- fields the schema names that no object has, as rows of their own
- fields the data has that the schema doesn't name
- how many of the values a field may hold the data uses ("3 of 5 allowed"), and the range a number may take
- a required field some objects lack
- how many of the forms a `oneOf` offers the data takes ("2 of 3 kinds"), and each form it doesn't take as a faded box of its fields
- how many values at each field break the schema

## Comments in YAML

A YAML file's comments explain its keys the way a schema's `description` does, on hover over the name.

- A comment above a key, or after its value on the same line, belongs to that key.
- A comment on a key inside list items explains that field in every item, so it shows on the table's column heading.
- A comment set apart by a blank line, such as a file's header, belongs to no key.
- In a comparison, comments that agree show once. Comments that differ each show, named by their file.
- The schema wins over a comment where both say something, and your aui file wins over both.

## Number formats in a workbook

An Excel workbook's number formats are read as options, so its columns show the way its author set them up. Each column takes the format most of its cells have:

- money in a currency, from the currency sign the format shows
- percentages
- a number's decimals
- dates with or without a time
- text kept as written, such as codes with leading zeros

The sheet's headings show as written, too. Your aui file wins over these, and so does the schema. They're never written into your aui file. Details: [spreadsheets](../packages/spreadsheets/README.md).

## XML

An XML file is read into the same kind of document as JSON, so options name its paths the same way. The mapping follows Goessner's convention ("Converting Between XML and JSON", XML.com, 2006), which most XML-to-JSON libraries use:

| XML                                    | Document                                           |
| -------------------------------------- | -------------------------------------------------- |
| `<rss>…</rss>`                         | `{ "rss": … }`: the root element is the key        |
| `<ttl>60</ttl>`                        | `"ttl": 60`                                        |
| `<skipped/>`                           | `"skipped": null`                                  |
| `<guid isPermaLink="false">a1</guid>`  | `"guid": { "@isPermaLink": false, "#text": "a1" }` |
| `<item>…</item><item>…</item>`         | `"item": [ … ]`                                    |
| `<atom:link href="…"/>`                | `"atom:link": { "@href": "…" }`                    |
| `<![CDATA[<b>bold</b>]]>`, `&lt;b&gt;` | text: `<b>bold</b>`                                |

- **Lists and objects are decided for the whole file.**
  - An element that repeats among its siblings anywhere is a list at every place with that path. So a test suite with one test case still has a list of them.
  - An element with attributes or child elements anywhere is an object everywhere. Its text then goes under `#text`, and an empty one is `{}`.
  - Items of a table come out with the same columns.
  - In common formats, the elements the format always holds as lists are lists even when the file has one: a feed's items, a sitemap's addresses, a test report's tests, a POM's dependencies, a translation file's strings. The formats are RSS, Atom, sitemaps, JUnit, TRX, NUnit 3, JMeter results, DMARC reports, Maven POMs, XLIFF, Android resources and .NET `.resx`, each known by its root element and namespace.
  - Elsewhere, an element that never repeats in the file reads as one object. Nothing in the file says it could be more.
- **Text becomes numbers and yes/no a path at a time**, the way a CSV column does. `time="0.4"` is a number when every test case's `time` is one. `0123`, numbers past 15 digits and anything named `version` stay text.
- **Namespace prefixes stay as written** (`atom:link`, `dc:creator`), and so do `xmlns` declarations, as attributes.
- **Headings read the names as words.** `@time` is headed "Time", `#text` "Text", `dc:creator` "Creator", and OData's `d:CustomerID` "Customer ID".
  - A namespace prefix is left out, unless a field beside it has the same name without one. RSS's `link` and `atom:link` read "Link" and "Atom Link".
  - **Headings: Property names** in the display settings shows them as written.
- **Mixed content** (`<p>Hello <b>you</b></p>`) keeps the text runs joined under `#text`, and the elements beside it. Their order between each other is lost.
- **The root element costs no level** of what starts open. A feed's items open with the page, as a JSON feed's would.
- **Comments** explain the element right below them, as YAML's explain a key. Inside list items, they explain that field in every item.
- **Entities** other than XML's own five, and other than character references, stay as written (`&nbsp;` from a DTD). No DTD is read, so nothing is expanded and no outside file is fetched.

Paths in an aui file, for a JUnit report and an RSS feed:

```json
{
	"$.testsuites.testsuite[].testcase": {
		"columns": ["@name", "@time", "failure"]
	},
	"$.testsuites.testsuite[].testcase[].@time": {
		"label": "Seconds"
	},
	"$.rss.channel.atom:link": {
		"hidden": true
	},
	"$.rss.channel.item[].guid[\"#text\"]": {
		"format": "link"
	}
}
```

`#text` is quoted in brackets, as JSONPath needs. `@name` and prefixed names (`atom:link`) go as they are.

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

- **Your language** is the one picked in the header, else the browser's.
- **The closest language wins**, from region to language to English: `cs-CZ`, then `cs`, then `en`. A text written for every language comes before English. So a field your language leaves out reads in English when the file has it. With none of those, the field has no label, and its key reads as a heading.
- **Labels and values merge language by language** across the files that apply. A nearer `{ "en": "Total" }` keeps a farther file's `cs`. A nearer text for every language replaces the farther one's whole.

## Options for a whole folder

A folder's `aui.json` applies to every data file in its folder and in the folders below it.

- It is keyed by field name only. A path, or `"$"`, in it is reported as an error.
- It may hold every option, not only labels.
- **The nearer file wins**, option by option. From farthest to nearest:
  1. a folder's `aui.json`
  2. a nearer folder's `aui.json`
  3. the data file's own `orders.aui.json`
- **The search stops** at the folder you opened and never reads above it.
  - In VS Code, that is the file's workspace folder.
  - On the command line, it is `--root`. Without `--root`, only the data's own folder is read, and for `diff` the folder that holds both files ([cli.md](cli.md)).
- **Files opened or dropped together** are compared as one document. Each file's own `.aui.json` applies to its part. The `aui.json` files of the folders above them apply too, up to the opened folder.

## The UI's language

- **The header's first picker** sets the UI's language.
- **The picker beside it** sets how numbers and dates are written, and the order text sorts in. It follows the language unless you pick one. Its list includes locales the UI has no words for, such as Chinese (Simplified and Traditional). So English words can sit over `1,234.5万`, `2024年3月5日` and pinyin-sorted names.
- **English, Czech, Slovak and Ukrainian** are built in.
- **Another language** comes from an `xx.ui.yaml` file (`de.ui.yaml`, `pt-BR.ui.yaml`). Put it directly in an opened folder, not in a folder inside it.
  - The file is a copy of [en.yaml](../packages/core/src/i18n/en.yaml), with the messages translated. Its comments say where each message appears.
  - `xx.ui.json` with flat keys works too.
- **A message the file leaves out** shows from the nearest language that has it: `de-AT`, then `de`, then English.
- [The translator's guide](../packages/core/src/i18n/README.md) covers plurals, quoting and wording.

## Custom CSS

The CSS tab applies to the preview only: every rule is nested under `.au-root`. Use `&` for the root itself. For example, `[data-color-scheme="dark"] & .au-th { … }` applies in dark mode.

```css
.au-th {
	text-transform: uppercase;
	font-size: 11px;
}
.au-td[data-key='amount'] {
	font-weight: 600;
}
.au-chip[data-value='cancelled'] {
	text-decoration: line-through;
}
```

| Hook                                                                                                                                                            | Element                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.au-doc-tools`                                                                                                                                                 | The document's buttons in its top corner, taking no line and staying there as it scrolls: filling the window, a markdown page's outline, the search                                                                                                                                                                                                                               |
| `.au-maximized`                                                                                                                                                 | What fills the window: the whole document, or a table, which lies over it                                                                                                                                                                                                                                                                                                         |
| `.au-heading`                                                                                                                                                   | The `heading` option's title, above everything                                                                                                                                                                                                                                                                                                                                    |
| `.au-select`, `.au-select-caption`, `.au-select-running`, `.au-select-none`, `.au-select-error`                                                                 | The `select` option's lines: the caption over what it found, while it runs, nothing found, a query that goes deeper into the document than a query can search                                                                                                                                                                                                                     |
| `.au-h1` … `.au-h6`, `.au-bold`, `.au-italic`, `.au-underline`                                                                                                  | A value set by the `text` option                                                                                                                                                                                                                                                                                                                                                  |
| `.au-beside`, `.au-aside`                                                                                                                                       | An object's fields with one set in a column beside them (a song's lyrics), and that column                                                                                                                                                                                                                                                                                        |
| `.au-object`, `.au-fields`                                                                                                                                      | An object and its grid of simple fields                                                                                                                                                                                                                                                                                                                                           |
| `.au-field`, `.au-field-block`                                                                                                                                  | A field, and one whose value takes the whole row (code, a page-wide sound)                                                                                                                                                                                                                                                                                                        |
| `.au-label`, `.au-value`                                                                                                                                        | A field's name and value (both carry `data-key`)                                                                                                                                                                                                                                                                                                                                  |
| `.au-section`, `.au-section-title`, `.au-section-body`                                                                                                          | A collapsible nested field (`data-key`), its title and content                                                                                                                                                                                                                                                                                                                    |
| `.au-invalid`                                                                                                                                                   | A value that breaks the data's JSON Schema: the flag before it is its `::before`, the reasons its tooltip                                                                                                                                                                                                                                                                         |
| `.au-repeated`                                                                                                                                                  | A key the file writes more than once in its object, on its name (a table: on its cell): the mark after it is its `::after`, how many times its tooltip                                                                                                                                                                                                                            |
| `.au-key-note`                                                                                                                                                  | A key a host notes something about (the browser extension's Page entry: two titles, a canonical link to another address), on its name: the warning mark after it is its `::after`, the note its tooltip. A note on the document itself (no title) is a line above its fields with this class                                                                                      |
| `.au-variants`, `.au-variant`, `.au-variant-open`, `.au-variant-none`                                                                                           | The tabs of the forms a schema's `oneOf` allows, a tab, the one the value takes, the line when it takes none                                                                                                                                                                                                                                                                      |
| `.au-variant-name`                                                                                                                                              | In a table cell, the name of the form its object takes                                                                                                                                                                                                                                                                                                                            |
| `.au-list`, `.au-item`, `.au-boxed`                                                                                                                             | A list, its items (`data-index`), an item drawn as a card                                                                                                                                                                                                                                                                                                                         |
| `.au-table-block`, `.au-table-toolbar`, `.au-table-box`, `.au-table`                                                                                            | A table with its toolbar, the toolbar (also above a table shown as code), its scrolling frame, the table itself                                                                                                                                                                                                                                                                   |
| `.au-th`, `.au-td`                                                                                                                                              | Header and body cells (`data-key` = column)                                                                                                                                                                                                                                                                                                                                       |
| `.au-th-num`, `.au-td-num`, `.au-td-line`, `.au-td-long`                                                                                                        | A number column's cells; short text on one line; long text                                                                                                                                                                                                                                                                                                                        |
| `.au-ellipsis`, `.au-ellipsis[data-overflowing]::after`                                                                                                         | A cell's value with an ellipsis when its column is too narrow (see `ellipsis`); its end after the "…"                                                                                                                                                                                                                                                                             |
| `.au-th-sort`, `.au-th-sort-icon`, `.au-th-filter`, `.au-th-filter-on`                                                                                          | A heading's sort button and arrows, its filter funnel                                                                                                                                                                                                                                                                                                                             |
| `.au-value-distribution`                                                                                                                                        | The value distribution under a heading: it shows how the column's values divide up                                                                                                                                                                                                                                                                                                |
| `.au-sorted-by-currency`                                                                                                                                        | The warning on a sorted money column whose rows mix currencies: they sort by currency, then by amount                                                                                                                                                                                                                                                                             |
| `.au-unclear-unit`                                                                                                                                              | The mark on a column whose numbers don't say their unit (a bare `duration`, a percent of 0.4, a date-time without a zone, a clock of `2:15`): shown as written until a `sourceUnit` option names it                                                                                                                                                                               |
| `.au-resize`, `.au-resizing`, `.au-sized`                                                                                                                       | A heading's resize grip, the one being dragged; the cells of a column dragged to a width                                                                                                                                                                                                                                                                                          |
| `.au-expand`, `.au-expand-chevron`, `.au-long`                                                                                                                  | A cell's `{ … }` / `[ … ]`, reference or long text that opens below it                                                                                                                                                                                                                                                                                                            |
| `.au-image-large`                                                                                                                                               | The image a document is about (an opened image file's), shown large: its button, around the `img`                                                                                                                                                                                                                                                                                 |
| `.au-image-object`                                                                                                                                              | A cell's object that wraps an image: the image and the button that opens the rest                                                                                                                                                                                                                                                                                                 |
| `.au-row`                                                                                                                                                       | A table row (`data-row` = index or key)                                                                                                                                                                                                                                                                                                                                           |
| `.au-open`                                                                                                                                                      | A row the host has open beside the table, such as the file open beside the web app's Files                                                                                                                                                                                                                                                                                        |
| `.au-kind`                                                                                                                                                      | The icon before a field's label in cards and object views, and before a section's title when the section is JSON written as text; `data-kind` names the kind (`text`, `markdown`, `number`, `money`, `date`, `duration`, `boolean`, `chip`, `email`, `link`, `id`, `code`, `color`, `image`, `object`, `list`, `json`, `cut`, `other`). `.au-kind { display: none }` removes them |
| `.au-cards`                                                                                                                                                     | A table showing cards: each card is its row's `.au-detail` line                                                                                                                                                                                                                                                                                                                   |
| `.au-cards-grid`                                                                                                                                                | A table showing cards side by side (`cardsPerRow` over 1); `--cards-per-row` holds the count, `--cards-gap` the space between them                                                                                                                                                                                                                                                |
| `.au-table-modes`                                                                                                                                               | The Rows and Cards buttons in a table's toolbar, and Code too when it shows as code                                                                                                                                                                                                                                                                                               |
| `.au-detail`, `.au-has-detail`                                                                                                                                  | The line under a row holding its detail columns, and a row that has one                                                                                                                                                                                                                                                                                                           |
| `.au-tfoot`, `.au-tf`                                                                                                                                           | Footer row and its cells (`data-key`, `data-aggregate`)                                                                                                                                                                                                                                                                                                                           |
| `.au-chip`, `.au-chip-good` / `-bad` / `-warn` / `-neutral` / `-hue`                                                                                            | Chips (`data-value` = text; `-hue` takes its color from `--h`)                                                                                                                                                                                                                                                                                                                    |
| `.au-money`, `.au-number`, `.au-date`, `.au-plain`, `.au-percent`, `.au-bytes`, `.au-duration`                                                                  | Formatted values                                                                                                                                                                                                                                                                                                                                                                  |
| `.au-aligned`                                                                                                                                                   | A value whose digits line up down its column                                                                                                                                                                                                                                                                                                                                      |
| `.au-boolean`, `.au-boolean-yes`                                                                                                                                | A true/false mark, and the true one                                                                                                                                                                                                                                                                                                                                               |
| `.au-link`, `.au-email`, `.au-image`, `.au-image-link`, `.au-color`, `.au-text`, `.au-null`                                                                     | Other values (`.au-image-link`: an image online, shown as its link)                                                                                                                                                                                                                                                                                                               |
| `.au-hidden-char`, `.au-odd-space`, `.au-lookalike`                                                                                                             | Marks on characters you can't see or tell apart, in values, keys, headings, markdown and code. `.au-hidden-char` is a badge for an invisible, direction-turning or control character, with its short name in `data-abbr`. `.au-odd-space` marks a space other than the ordinary one. `.au-lookalike` marks a letter from another script than the rest of its word.                |
| `.au-code-view`, `.au-json`, `.au-json-string`, `.au-empty`                                                                                                     | A structure shown as code (`view: "code"` or `"json"`), the JSON in it, a JSON-in-a-string value, an empty list/object                                                                                                                                                                                                                                                            |
| `.au-aria`, `.au-aria-tree`, `.au-aria-node`, `.au-aria-line`, `.au-aria-role`, `.au-aria-name`, `.au-aria-attr`, `.au-aria-text`                               | An accessibility tree in a string: the value, its outline, each node and its parts                                                                                                                                                                                                                                                                                                |
| `.au-syntax-keyword`, `-string`, `-number`, `-boolean`, `-comment`, `-function`, `-type`, `-variable`, `-operator`, `-heading`, `-escape`, `-added`, `-removed` | Colored code: a markdown code block, a query in a string (the colors are `--color-syntax-*`). A CSV shown as code: `-column0` to `-column4` for its columns in turn, `-delimiter` between them                                                                                                                                                                                    |
| `.au-code-diff-add`, `-diff-del`, `-highlight`, `-focus`, `-error`, `-warning`, `-info`                                                                         | Lines and words a markdown code block marks with Shiki's notation (`// [!code ++]`). The lines take the block's width; `.l` is each line, `.ln` its number in code shown as written                                                                                                                                                                                               |
| `.au-cut-value`, `.au-cut-mark`                                                                                                                                 | The mark (`⌇`, in the warning color) beside the value cut-short JSON stopped inside; `.au-cut-mark` is the mark itself, also on a "JSON, cut short" chip                                                                                                                                                                                                                          |
| `.au-damaged`                                                                                                                                                   | What could be read of a damaged value (base64 JSON cut short), after its warning mark                                                                                                                                                                                                                                                                                             |
| `.au-missing`                                                                                                                                                   | The icon in a compared cell one side lacks (a translation missing from one language); its cell is tinted                                                                                                                                                                                                                                                                          |
| `.au-decoded`, `.au-decoded-toggle`, `.au-decoded-text`, `.au-decoded-original`                                                                                 | A literal in code shown decoded: the whole of it, its badge (a button: as written and back), the decoded JSON, the literal as written (hidden until clicked)                                                                                                                                                                                                                      |
| `.au-markdown`                                                                                                                                                  | Markdown from the data, rendered (style its `h1`–`h6`, `p`, `ul`, `a`, `code`, `pre` inside)                                                                                                                                                                                                                                                                                      |
| `.au-callout`, `.au-callout-title`                                                                                                                              | A callout in markdown (`> [!WARNING]`, `::: warning`, `!!! warning`): `data-callout` is its kind (`note`, `tip`, `warning`, `caution`…), `--callout` its color, `--callout-icon` its icon's mask; a `<details>` when it folds                                                                                                                                                     |
| `.au-contents`                                                                                                                                                  | A markdown page's outline: `.wide` beside the text (its headings alone), `.narrow` above it (Contents)                                                                                                                                                                                                                                                                            |
| `.au-heading-list`, `.au-heading-entry`                                                                                                                         | The headings in an outline, one entry each; the section being read has `aria-current="location"`                                                                                                                                                                                                                                                                                  |
| `.au-markdown-outline`                                                                                                                                          | The Outline pane's list of a markdown file's headings                                                                                                                                                                                                                                                                                                                             |
| `.au-fence`, `.au-fence-caption`                                                                                                                                | A fenced block in markdown that other tools draw (`data-lang`: `mermaid`, `stl`…): its code under a caption saying what it is, or its drawing (`data-drawn`)                                                                                                                                                                                                                      |
| `.au-tooltip`                                                                                                                                                   | A tooltip, on hover, keyboard focus or a long press                                                                                                                                                                                                                                                                                                                               |

The music player's hooks are in [its README](../packages/music/README.md#css-hooks).

`.au-brand` is the line under the document that names what shows it. It sits outside `.au-root`, so the data's CSS doesn't reach it. The page hosting the viewer does reach it. Around the `<arbitrary-ui>` tag, that is `arbitrary-ui::part(brand)`. See [embedding.md](embedding.md#the-line-under-the-document).

## Color scales

A number column's settings panel has **Color**:

- **Shade**: light to dark, low to high.
- **Bar**: a bar behind each value, from zero.
- **± around 0**, when the column has values on both sides of zero: red below, blue above.

The `scale` option sets one up front: `"amount": { "scale": "shade" }`.

- It runs from the column's lowest value to its highest. So ratings that all came in high still span light to dark.
- `"range": [1, 5]` runs it over the whole scale instead. A JSON Schema's `minimum` and `maximum` do the same.

For anything else, number cells carry two CSS custom properties:

- `--value`: the number as written.
- `--t`: where it sits in its column, from `0` (the lowest) to `1` (the highest), over all items, not just the page shown. With a `range`, it is where the number sits in that range.

```css
/* stronger green for larger amounts */
.au-td[data-key='amount'] {
	background: color-mix(in oklab, #16a34a calc(var(--t) * 45%), transparent);
}
/* red → yellow → green */
.au-td[data-key='items'] {
	background: hsl(calc(var(--t) * 120) 70% 50% / 0.3);
}
```

`--t` compares the numbers as written, so a column mixing currencies is scaled as if they were one unit.

## Themes

A theme restyles the preview. Its colors carry to the page around it too, such as the web app's header and editor, or the browser extension panel's list and buttons. You pick it in the display settings.

- Its variables on `&` (and `:root[data-color-scheme='dark'] &`) apply to the whole page. Its other rules reach the preview only.
- It applies after **Slate**, the preview's own styles, and before a file's own CSS, so a file still has the last word.
- Each theme has a light and a dark version.

### Built-in themes and your own

- **Built-in themes** are the `*.theme.css` files in [packages/viewer/src/themes/](../packages/viewer/src/themes/).
- **Your own:** put a `name.theme.css` directly in a folder you opened, not in a folder inside it. The display settings list it under that folder's name. The page reads it again when you switch back to it.
- **The first comment** names the theme in the picker. What follows a colon is its tooltip.

### Color-blind safe

**Color-blind safe** is the theme to point to for accessibility.

- All text meets WCAG 2.2 AA contrast (4.5:1, 3:1 for large text).
- So do the marks that carry meaning: icons, an invalid value's flag, a differing item's mark, the focus ring and chart colors.
- Its hues are Okabe and Ito's color-blind-safe set. Good is blue, and bad is vermillion. So good and bad, added and removed, and a warning and a note stay apart for readers with protanopia, deuteranopia or tritanopia.

A spec (`themes/accessible.svelte.spec.ts`) holds it there:

- It renders the examples in light and dark, and measures every text against what is behind it.
- It checks each pair of roles.
- It simulates the three color-vision deficiencies (Machado et al., 2009). It keeps each pair of meanings at least 0.1 apart in OKLab, five times a just-noticeable difference.

`VITE_CONTRAST_ALL=1 npx vitest run --project browser packages/viewer/src/themes/accessible` runs the same over every built-in theme. It writes what fails in them to `.scratch/frederik/theme-contrast.txt`.

### Writing a theme

A theme is the same kind of CSS as the CSS tab. Most of it is a few colors on `&`. Every other color of the preview is mixed from them:

| Variable                                                      | Drives                                                                                                                                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`                                              | The page, behind everything                                                                                                                                                         |
| `--color-ink`                                                 | Text                                                                                                                                                                                |
| `--color-accent`                                              | Links, selection, active controls, filled buttons, focus                                                                                                                            |
| `--color-on-accent`                                           | Text on a filled accent button (white, or the page in dark mode, by default)                                                                                                        |
| `--color-good`, `--color-bad`, `--color-warn`, `--color-info` | What a value means: yes and a number that went up; errors, invalid values and a number that went down; warnings and where compared files differ; what the app worked out (optional) |
| `--cat-1` … `--cat-8`, `--cat-other`                          | Chart colors (`--cat-surface` is what they sit on; optional)                                                                                                                        |
| `--scale-pos`, `--scale-neg`                                  | Color scales: above and below zero (optional)                                                                                                                                       |
| `--cell-hover`                                                | The tint on the table cell under the pointer (optional)                                                                                                                             |

The meanings are named for what they mean, not their hue. So a theme for readers who can't tell red from green sets `--color-good` to a blue and leaves the rest.

Each color set in `&` serves dark mode too. Give it its dark value in `:root[data-color-scheme='dark'] & { … }`.

Every other color is a role mixed from these, so a theme gets them for free. Where a mix isn't what a theme wants, the theme sets the role itself:

| Role                                                                      | Mixed from                                                    | Drives                                              |
| ------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| `--color-surface`                                                         | the canvas, lifted toward white (dark: toward the ink)        | Tables, cards, menus                                |
| `--color-subtle`, `--color-tint`                                          | the surface with 3% and 6% of the ink                         | Table heads; hover, chips, code                     |
| `--color-line-faint`, `--color-line`, `--color-line-strong`               | the surface with 7%, 13% and 24% of the ink                   | Borders and rules                                   |
| `--color-ink-soft`, `--color-muted`, `--color-faint`                      | the ink at 82%, 64% and 42% over the surface                  | Softer text; secondary text; placeholders and icons |
| `--color-accent-solid`                                                    | the accent                                                    | Filled controls, focus                              |
| `--color-accent-soft`, `--color-accent-line`                              | the accent at 12% and 40% over the surface                    | Selected items, their border                        |
| `--color-code-background`, `--color-code`, `--color-key`                  | the tint; the ink; the accent deepened toward the ink         | Code inside a line of markdown text; keys           |
| `--color-good-tint`, `-bad-tint`, `-warn-tint`, `-info-tint`              | the meaning at 15% over the surface                           | Chips and badges                                    |
| `--color-good-ink`, `-bad-ink`, `-warn-ink`, `-info-ink`                  | the meaning at 65% with the ink                               | Text on a strip, a chip or a badge                  |
| `--color-bad-soft`, `--color-warn-soft`; `--color-bad-line`, `-warn-line` | the meaning at 7% and 40% over the surface                    | Error and warning strips; their border              |
| `--color-bad-solid`                                                       | bad                                                           | An invalid value's flag                             |
| `--color-changed`, and its `-soft`, `-tint`, `-ink`, `-line`              | warn, lighter; warn's                                         | An item that differs, the cells that do, the badges |
| `--color-added`, `--color-removed`                                        | good, bad                                                     | A number that went up or down; a value struck out   |
| `--color-syntax-string`, `-number`, `-boolean`                            | good, warn, info                                              | The outline's values by type, and colored code      |
| `--color-syntax-keyword`, `-function`, `-type`, `-variable`               | the accent, info, the accent and warn deepened toward the ink | Colored code                                        |

```css
/* Ocean: deep blues. */
& {
	--color-canvas: #f4f9ff;
	--color-ink: #0b1a2a;
	--color-accent: #0b5cad;
	background: var(--color-canvas);
}
:root[data-color-scheme='dark'] & {
	--color-canvas: #0b1a2a;
	--color-ink: #e6f0fa;
	--color-accent: #6fb0f0;
	--color-on-accent: #0b1a2a;
}
.au-th {
	letter-spacing: 0.04em;
}
```

[paper.theme.css](../packages/viewer/src/themes/paper.theme.css) is a complete example.
