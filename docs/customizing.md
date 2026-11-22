# Customizing

How to change what the preview shows and how it looks. Everything here lives in files beside the data (`orders.json` → `orders.hints.json`, `orders.css`, `orders.cs.labels.json`, `orders.schema.json`), so it travels with the data. In the web app, each has its own tab beside the Data tab.

- [Hints](#hints)
- [Currency conversion](#currency-conversion)
- [JSON Schema](#json-schema)
- [Comments in YAML](#comments-in-yaml)
- [XML](#xml)
- [Labels in other languages](#labels-in-other-languages)
- [The UI's language](#the-uis-language)
- [Custom CSS](#custom-css)
- [Colour scales](#colour-scales)
- [Themes](#themes)

## Hints

The Hints tab takes a JSON object. Each key says which field it applies to; each value says how to render it. The editor checks and completes it as you type, and **Reference** beside it shows what the option under the cursor does, its values listed with what each does (in the web app; the Hints schema example lists every option the same way).

Most of what a table's menus set can also go into the hints: sort, filters, totals, grouping and its chart, a scatter plot, the page size, hidden, pinned and below-the-row columns, their widths, fields pulled up from nested objects, colour scales, date styles and conversions. A column hidden or shown is written only where it differs from hiding the columns few rows fill. Until they're in the hints, a strip above the preview offers **Save to hints**, which writes them on the table's own path (`"$.orders"`, `"$.orders[].status"`), leaving the rest of the file as it was, **Always save**, which does the same and from then on saves every file's table changes at once, and **Discard**. The settings turn always saving off again (**Save table changes to hints** in the web app, `arbitraryUi.saveViewAutomatically` in VS Code). A table opened inside a list's row is written for every row's (`"$.orders[].lineItems"`), as they share one layout; a pivot's or a grouped table's isn't written.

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

A markdown file's tables and code blocks of data are reached by name, so editing the text around them doesn't move the hints off them:

- **The name on the fence**, after the language: ` ```csv #sales ` (or Pandoc's `{#sales}`) is `"$.blocks.sales"`, its column `"$.blocks.sales[].city"`. GitHub and other renderers show the language alone and ignore the name.
- **The heading above it**: the first table or code block under `## Over time` is `"$.blocks[\"#over-time\"]"`, the heading's anchor as GitHub links to it. A renamed heading loses its hints.
- **Its place**, counting the text between blocks as blocks too: `"$.blocks[3].value"` for a code block, `"$.blocks[5].rows"` for a table. Adding a paragraph above it moves it.

**Save to hints** writes a block by its fence name, else by its heading, and by its place only when it has neither.

### Options

What a field is called and whether it shows:

- `heading`, on `$` only: the document's title, in big letters above everything, and an exported page's title and file name. It doesn't touch a `title` field in the data, or the `title` option below.
- `select`, on `$` only: a JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)), and only what it finds shows: `"$.data.products"`, `"$..orders[?@.total > 100]"`. One match shows as that value, still at its place in the document, so the other hints name it by its paths in the document (`$.data.products[].price`) and Alt+click still finds it in the editor. Several show as a list of them under a caption that counts them: a document of its own, which other hints name from `$` (`$[*].price`), with no Alt+click and no schema flags, as the list has no place in the file. Field names apply either way, and so do masks. Nothing found, or a query that isn't JSONPath, says so where the document would be. The query runs in the background, so a slow one (a filter's `match()` or `search()` with a pattern like `(a+)+$`) never freezes the page: change the hint and it stops (in the Chromium extension, whose pages can't start a background worker, it runs on the page). An export carries the whole document and selects again when it opens; the command line's `--select`, or this hint read there, carries only what it finds.
- `label`: the name shown instead of the key. Without it, a key reads as words (`orderTotal` → "Order Total", `priceCZK` → "Price CZK"), and a heading a person wrote shows as written: every heading of a markdown table, and a CSV header with a space or a sign in it (`Value (CZK)`, `Unit price`); a CSV header shaped like a key (`unit_price`) reads as a key does.
- `description`: what the field means, on hover over its name.
- `hidden`: don't show the field. A table column starts hidden but stays in the column list, so a reader can show it. In a table of 50 rows or more, a column that fewer than 1 in 20 rows fill starts hidden on its own, except in a log, and so do OData's own fields in any table (`__metadata`, a column of `__deferred` links, `@odata.*` and `odata.*` annotations; `__metadata` and `@odata.type` stay when the rows' types differ); `false` shows it.
- `mask`: hide the value itself. Masked in the data, not just on screen: search, copies, charts and exported pages only ever get the mask. In a markdown file it reaches the data in its code blocks, its tables and its front matter (`"$.blocks[3].value[].email"`, or a field name). `hidden` only stops showing a field; an exported page still carries it.
  - `"redact"`: a fixed-length `••••••••`, however long the value was.
  - `"ends"`: the last letters and digits, a quarter of them and at most 4, separators kept: `•••• •••• •••• 4242`, `+••• ••• ••• 456`. Recognisable by its end, but it shows the value's length and layout.
  - `"prefix"`: a secret's kind and its first few characters, then `…`: `sk_live_51Hx…`, `ghp_16C7…`. Which key it is shows, its length doesn't.
  - `"email"`: the first letter and the domain, `z•••@example.com`; a value that isn't an email is redacted.

  A list or object is redacted whole, whatever the mask; an empty value stays empty.

- `collapsed`: start a section closed (`false` to start it open). Unset, the document's top two levels start open and deeper ones closed.
- `title`: the field that names these objects in summaries, e.g. `"method"` for payments. Without it, a name-like field wins (`name`, `displayName`…), then a code (`orderNumber`, `sku`), then an id, then a category.

How a value shows:

- `format`: one of `text`, `plain`, `number`, `money`, `percent`, `bytes`, `duration`, `date`, `chip`, `bool`, `url`, `image`, `email`, `color`, `json`, `markdown`, `code` (as written, in the code font: a shell command, an expression; CSS, HTML, XML and SQL as a block, laid out), or one a plugin adds (Music's `audio`; see each plugin's README). Ignored when the value can't be shown that way. A number under `percent` reads 15 as 15% and one of 1 or less as written unless `sourceUnit` gives its scale, under `duration` in the unit `sourceUnit` names and otherwise as written, its column heading marked, under `date` as Unix seconds or milliseconds from 1973 to 2096, or in the unit `sourceUnit` or a key ending in `micros` or `nanos` names; another number shows as written. Under `date` a string must be ISO 8601 or `/Date(ms)/` as old ASP.NET and OData v2 write it: `05/03/2024` is March 5 or May 3 depending on the country.
- `linkTemplate`: make every value the key matches a link, e.g. `"https://store.steampowered.com/app/{value}"`. `{value}` is the value as written, URL-encoded, so a slash in it stays inside one path segment; the value itself still reads as it did. A template without a scheme is a path to a file beside the data (`"{value}"`, `"docs/{value}.md"`), opened as a markdown link to it is; there a slash in the value stays a folder, and a path that climbs out with `..` or starts at `/` gets no link. Only `http` and `https` templates and paths count, one without `{value}` is ignored, and `null`, an empty string, a structure, a chip or an image gets no link. The hint belongs to whoever wrote it: nothing is fetched until the link is clicked. A link that needs two fields, like a coordinate, isn't expressible.
- `text`: a simple value as markdown would set it: `h1`–`h6`, `bold`, `italic`, `underline`, one or a list (`["h2", "bold"]`, one heading level at most). In an object, a heading takes the field's row without its name; in a table cell it only looks like one. Chips keep their own size.
- `ellipsis`: where a table cell's value too wide for its column shows "…": `middle` keeps its end (`3f2a8c4e-…41ab07`, a path's file name, a link's last segment: `…/Orders(10248)`), `end` keeps its start, `none` wraps the whole value. Unset, paths, links and IDs get `middle` and other text wraps.
- `currency`: an ISO 4217 code for money, e.g. `"EUR"`; a number with it shows as money. It wins over the row's own currency field (`currency`, `currencyCode`…), so leave it out when rows name theirs. Inferred, an amount is money only when a field names its currency: the row's `currency`, a field of its own (`priceCurrency` beside `price`, as schema.org writes an Offer; money-rails' `price_currency` beside `price_cents`), or the key's own suffix (`total_price_usd`). A paginator's `total` of 194 shows as 194, not 194.00.
- `sourceUnit`: what a duration's number counts: `ms`, `s`, `min` or `h`; a number with it shows as a duration (`90` with `"s"` reads 1.5 min). Without it, a number under a key that only says `duration`, `elapsed`, `latency`, `ttl`, `timeout`, `interval`, `uptime` or `delay` shows as written, its column heading marked: 180 is three minutes in one API and 0.18 s in another. A key that says its unit (`durationMs`, `retentionInDays`, `elapsedMicros`) or an ISO 8601 duration (`PT3M`) needs none. For a percentage, `fraction` (0.15 is 15%) or `percent` (15 is 15%). Without it, a percentage of 1 or less shows as written, its column heading marked, as 0.5 may be half or half a percent; one value above 1 puts its whole column on 0-100, and a `range` of `[0, 1]` or `[0, 100]` says the scale too. A ratio, probability or confidence, and a rate the key qualifies (`conversionRate`, `errorRate`), is a fraction; a bare rate, share or progress shows as written. For a bitrate, `bps`, `kbps` or `Mbps`: a bare `bitrate` shows as written, its column heading marked, as Subsonic's `bitRate` of 320 is kbps and ffprobe's `bit_rate` bits per second; a key that says its unit (`bitrateKbps`, `bitsPerSecond`) needs none. For basis points, `bp`: 30 reads `30 bp` with `0.30%` on hover; `basisPoints` needs none, while a bare `bp` (also base pairs) shows the unit without the percent. It names the data's unit, not how it shows.
- `decimals`: fixed digits after the decimal point, 0 to 100, for numbers, money and percentages.
- `sourceDecimals`: the digits after the decimal point the numbers are written with (`1004.40` has 2); they keep them, and so do the column's totals and chart labels. A CSV or markdown table column whose numbers are all written with the same digits after the point (`1004.40`, `148.00`) sets it on its own; one whose numbers differ (`12.5` beside `3.25`) shows each as precise as it is. Money and prices keep at least the digits they would anyway (a price `12.5` still reads 12.50, an amount in dollars at least cents); percentages, bytes, durations, a key with its own scale (`cost_micros`) and a column under a `multiplier` go by their own rules; `decimals` wins over it. JSON and YAML numbers don't set it: once read they are values, and most writers drop a trailing zero anyway.
- `multiplier`: multiply a number before showing it, for a column written in thousands or 万元: `10000` reads `1,234` as `12,340,000`. Totals scale with it; the hover keeps the value as the data has it, as `1234 × 10000`.
- `dateFormat`: `auto`, `date`, `datetime`, `time`, `iso`, or `relative` ("3 days ago", the exact date on hover). Also per column from its right-click menu.
- `sourceClock`: what a two-part clock under a duration counts: `h:mm` (a flight's `2:15`, a timesheet's `7:30`) or `m:ss` (a track's `3:45`). Without it such a clock shows as written, its column heading marked, unless one clock in its column has hours (`45:00` beside `1:00:00`, as players write lengths), which puts the column on `m:ss`. A song's length beside its sound is `m:ss` with the Music plugin.
- `sourceZone`: the IANA time zone a date-time without an offset was written in: `"UTC"` for Python's `utcnow().isoformat()`, `"Europe/Prague"` for a MySQL `DATETIME` written there. Without it, such a time (`2024-03-05T14:30:00`) shows as written, whatever the reader's time zone, never as "in 5 hours", its column heading marked; with it, it is a moment like one with an offset.
- `values`: what a value reads as, e.g. `{ "P": "Paid" }`. The value itself shows on hover; `tones` and CSS keep using it.
- `tones`: a chip's colour per value: `good`, `bad`, `warn`, `neutral`. Only a value shown as a chip (or a yes/no mark) takes it; give another `"format": "chip"`.

Tables:

- `columns`: the only columns the table has, in this order; the others aren't in its column list either, and `order` is ignored beside it. A dotted path (`"customer.name"`) pulls a nested field up as a column, as **Show as a column** in the right-click menu does.
- `add`, on the table: nested fields to pull up as columns (`["customer.name"]`), each beside the field it comes from; unlike `columns`, the others still show.
- Columns pulled up or converted aren't in the file; `arbitrary-ui add-fields` writes a copy of it where they are ([cli.md](cli.md#a-copy-with-the-added-columns)).
- `width`, on a column: its width in pixels, as dragging its edge sets it. A double-click on the edge still fits it to its content.
- `order`: the columns to lead with; the others follow instead of hiding.
- `pinned`: keep a column at an edge while the table scrolls sideways: `true` or `"left"` for the left, `"right"` for the right (a total, a status). Also from the column's menu.
- `detail`: show a column in full on a line under each row instead of as a column (a description, a message). Search, sort and filters still use it.
- `cards`, on the table: `true` shows every column below its row, so each row reads as a card of fields (an object, list or table under its label, indented), as the toolbar's **Cards** does, and Save to hints writes it so. A column's own `"detail": false` keeps it a column.
- `cardsPerRow`, on the table, with cards: lays up to that many side by side, fewer where the pane is too narrow for them. The number beside the toolbar's **Cards** sets it too, and Save to hints writes it.
- `pageSize`: items per page. Unset, the reader's **Items per page** in the display settings, else 25.
- `pager`: where the page buttons sit: `"top"`, `"bottom"` (the row count shown even on one page) or `"both"`. Unset, as the reader's display settings say; set, it wins over them for this table. Folder tables in the web app set `"bottom"`.
- `sort`, on the table (`$` for a root list, `orders` for a list inside): the column it opens sorted by, `"amount"`, or `{ "by": "amount", "dir": "desc" }`.
- `filter`, on a column: what it opens filtered to. The reader can change or clear it; cleared, it stays cleared.
  - `["paid", "shipped"]`: these values; `null` keeps empty cells.
  - `{ "except": ["Vienna"] }`: every value but these. On a number or date column, numbers or `yyyy-mm-dd` days.
  - `{ "min": 100, "max": 500 }`, either alone, with `except` for numbers inside the range to leave out.
  - `{ "from": "2026-03-01", "to": "2026-03-31" }`, days in the display time zone, either alone, with `except` for days.
  - `{ "contains": ["X-"] }` or `{ "equals": ["ORD-1", "ORD-2"] }`: text, ignoring case.
  - `"duplicates"`: rows whose value appears more than once.
  - `"empty"`: empty cells, on any kind of column: no such field (shown as —), `null` or `""`. `"notEmpty"`: every other cell; `0`, `false` and `[]` are values.
  - `{ "empty": ["null", "emptyString"] }`: only these kinds of empty: `"missing"` (no such field), `"null"`, `"emptyString"` (`""`). For an API where they mean different things: never sent, cleared, typed blank.
- `aggregate`: a total in the footer row: `count`, `distinct`, `sum`, `avg`, `min`, `max`. Also from the column's menu. In a table shown as a tree, each group's line carries its own rows' total under the column too, and sorting by that column ranks each level's groups by their totals beside its rows (a folder by its size).
- `scale`: a colour scale behind a number column: `shade`, `bar`, `diverge`. See [Colour scales](#colour-scales).
- `range`: the values that colour scale runs between, low to high: `[1, 5]` for a rating out of 5. Unset, the column's own lowest and highest.
- `convert`: convert money to one currency. See [Currency conversion](#currency-conversion).

Layout (`view`), which forces how a structure is laid out:

- `auto`, `table`, `list`, `object`, `chips`
- `json`: the structure written out as JSON, coloured, with Copy, whatever the file's format: a YAML file's part reads as JSON.
- `code`: the structure as the file writes it, comments and spacing kept, without its key and in the file's language (a markdown table as its pipes), coloured, with Copy. A masked or selected document, or a host without the text, writes it out as JSON. A table's toolbar sets it (**Code**), as its right-click menu does (**Show as code**), and the **Rows** and **Cards** buttons above the code take it off; **Save to hints** writes either on the table's own path.
- `pivot`: turns `{ a: {…}, b: {…} }` into one row per key with a column for each of `a`, `b`. It's automatic for translations keyed by language (missing keys highlighted) and configs keyed by environment (differences highlighted).
- `diff`: compares two lists of rows, matched by a key column. Both comparisons follow the `compare` rules: see [Comparison rules](#comparison-rules).
- `graph`: draws a table's rows as links between two of its columns, named by `from` and `to` (e.g. `"origin"`, `"destination"`).
- `tiles`: a list as a file manager's icons, each row a tile named by its `title` field (`"title": "path"`) and showing a picture it holds, or the icon a column's `icons` hint gives its value (`"type": { "icons": { "folder": "folder", "json": "file-json" } }`; icons: `folder`, `file`, `file-text`, `file-json`, `file-code`, `table`, `image`, `music`, `video`, `archive`, `book-open`, `file-plus`, `folder-plus`, `alert`, `lock`). `tileSize` is `small`, `medium` (unset) or `large`. Tiles show a page at a time, as a table does, by the same `pageSize` and `pager` hints; unset, the reader's **Items per page**, else 100. `badge` names a field whose value, where a row has one, marks its tile with a small icon in the corner (that field's `icons` hint) and a name on hover (its `values` hint): `{ "$": { "view": "tiles", "badge": "state" }, "state": { "hidden": true, "icons": { "gone": "alert" }, "values": { "gone": "Not there" } } }`.
- `gallery` (the Pictures plugin): thumbnails of rows that each hold a picture (a path in the opened folder, or one in the data), with their details in a table under them.
- one a plugin adds (Music's `playlist`; see each plugin's README).

Charts, on the table: `$` when the data is the list itself, the list's path when it's inside (`"$.orders"` for `{ "orders": [...] }`):

- `chart: "treemap"` with `tree` (no `groupBy`): the tree as nested rectangles sized by a column the table sums (`aggregate: "sum"`; `measure` picks one where it sums several), a click on a group opening it, a path above going back up. The toolbar's Treemap button opens and closes it too.
- `groupBy` with `chart` (`bars`, `line`, `pie`, `treemap`, `spread`), `measure` and `split` (the column to stack by, one with 2 to 12 values); without `groupBy` they do nothing, and a `line` over groups that aren't dates draws bars. `measure` is the number column whose sum per group the chart shows, with or without a total on it in the table; unset, the chart counts rows. For `spread`, the column whose values it spreads.

  ```json
  { "$.orders": { "groupBy": "city", "chart": "pie", "measure": "items" } }
  ```

  Items by city: each slice is the sum of `items` over that city's orders.

- `period`, when `groupBy` names a date column: what each group spans, `day`, `week` (ISO weeks, from Monday), `month`, `quarter` or `year`, in the time zone the dates are shown in; `exact` makes each distinct value its own group. Unset, the period that gives a handful to a few dozen groups over the dates' span. Picking one in the table's **Group dates by** and **Save to hints** writes it.

  ```json
  {
  	"$": {
  		"groupBy": "date",
  		"period": "quarter",
  		"chart": "bars",
  		"measure": "units"
  	}
  }
  ```

- `scatter`: `"$": { "scatter": { "x": "area", "y": "price", "color": "city" } }`. With `quadrants` it is a quadrant chart: each axis on the scale its values are given on (0–1, 1–5, 0–10, 0–100, else their range), split at its middle or at `split` (`{ "x": 3, "y": 3 }`), each dot named by the table's `title` field, the quarters named by four names, top right, top left, bottom left, bottom right, or not at all (`true`): `"$": { "title": "feature", "scatter": { "x": "useful", "y": "cool", "quadrants": ["Build now", "Toys", "Drop", "Chores"] } }`.

## Currency conversion

A money column whose rows use different currencies can't be summed as is. `convert` adds a converted column next to it, e.g. **Amount (EUR)** (key `amount_EUR`), and leaves the original untouched.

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

- `rate`: a field on each row. The amount is multiplied by it, or divided with `divide: true` (for "units per target" rates). The data can't tell the two apart, so the hint has to say.
- `rates`: a fixed table keyed by the row's `currency` field: 1 unit of the key is that many units of `to`.
- Rows already in `to` need no rate. Rows that can't be converted are left out of totals rather than added in the wrong unit.
- The converted column is an ordinary column: total, sort, group, chart and export it. An `aggregate` on the source moves to it, since a total of mixed currencies means nothing.
- When rows have a field named like `exchangeRate` or `fxRate`, the column's menu offers the same conversion without a hint.

## Comparison rules

Calling the same API twice gives two responses that differ in their `requestId` and `timestamp` every time. Compared as they are, those two rows hide the delivery date that really moved. `compare` says which differences don't count. It works the same in every comparison: files opened together, a `pivot` view, and a `diff` of two lists.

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

- `false`: not compared. The field still shows, marked **not compared** (a diff's column says so in its heading), and never counts as a difference.
- `unordered`: a list holds the same items in any order. Lists of objects are matched by their id field where they have one (they already are, side by side), else by their values.
- `by`: the field a list of objects is matched by, in any order (`"lines": { "compare": { "by": "sku" } }`). On a diff of two lists, the column its rows are matched by. It applies to that list only.
- `tolerance`: numbers at most this far apart are the same. `relative`: apart by at most this fraction of the larger (`0.01` is 1%). With both, passing either is enough.
- `ignoreCase`: `Shipped` and `SHIPPED` are the same. `trim`: text that differs only in spaces, tabs or line breaks at its ends is the same.

Where they go:

- On the comparison itself (`"$"` for files opened together, the path of a `pivot` or `diff`), a rule applies to every value.
- On a field name, at any depth, or a path, it applies to that field and to what it holds, its options over the comparison's. A path starts at the comparison, with `*` for the compared side and `[]` for every row: `"$.*.meta"` in files opened together, `"$.*[].price"` in a diff of two lists.
- Files opened together read their rules from a `.hints.json` opened with them, any name (`get-order.hints.json` beside `get-order.first-call.json` and `get-order.second-call.json`). It is the comparison's hints; the view the files ask for is added to it when its `"$"` names none.

The comparison's **Ignore…** button turns on letter case, spaces at the ends of text, the order of lists and a tolerance for numbers. **Save to hints** writes them as the comparison's `compare`. **Copy differences…** beside it copies what differs under the rules, as a Markdown list or a JSON Patch; `arbitrary-ui diff` writes the same ([cli.md](cli.md#the-differences-between-two-files)).

## JSON Schema

A JSON Schema for the data is read as hints, under the Hints tab's own (which win where both say something):

- `title` names a field or column; `description` explains it on hover.
- `format` (`date-time`, `date`, `duration`, `email`, `uri`) settles how values show; so does `contentMediaType` on a string: `image/…` shows its base64 as the image, `text/markdown` renders it.
- `type: integer` shows no decimals; `multipleOf` as many as it has (`0.01` → two).
- `minimum` and `maximum` together (or their `exclusive` forms) set the `range` a colour scale runs over. One alone sets nothing: `minimum: 0` says a value can't be negative, not where a scale ends.
- A short `enum` of words shows as chips. Named values show their names (`oneOf: [{ "const": "P", "title": "Paid" }]`, or `enum` with `x-enumNames`).
- A table's columns follow the order of its `properties`.
- `$ref`, `allOf`, and nullable `anyOf` are followed, and so is each form a `oneOf` or `anyOf` allows: a field one form describes takes its title and format wherever it appears, and a field several describe takes what they agree on (one form's "Amount" against another's "Refunded" gives neither). A `$ref` can point into another file by its path from the schema's folder (`"defs/money.json#/$defs/amount"`), as generated and OpenAPI schemas split theirs, when the data is in an opened folder; a file outside that folder, or a URL, is left out. The **Invoices with shared schema** and **Credit notes with shared schema** examples share one file of types; **API response with components** points into an OpenAPI-style definitions file.

The schema comes from `orders.schema.json` beside `orders.json`, opened or dropped with it, or from the data's own `"$schema"` when that's a path within an opened folder. A `$schema` URL isn't fetched. The **Orders with schema** example shows a terse export made readable this way. Data without one gets one from **Export → JSON Schema of this data** ([schema-inference.md](schema-inference.md)).

Where the schema says a value takes exactly one of several forms (`oneOf`), the forms show as tabs above the object's fields, the one it takes open. The others can't be opened: they show what else the value could be, and hovering one gives its `description` and the fields it would have. A tab is named by the form's `title`; else by the value that tells it apart (`"type": { "const": "bank_transfer" }` → Bank Transfer, or the name the hints give that value); else by the definition it refers to (`#/$defs/BankTransfer`); else by a field no other form has. A value that takes none of the forms, or fits several, has no tab open and a line under them says so. In a table, the cell names the form before its summary, and the tabs show when it opens. `anyOf`, where a value may fit several forms at once, shows no tabs. The **Payments by method** and **Webhook deliveries** examples show both.

The data is checked against the schema too: a value that breaks it (a wrong type, a value the schema doesn't list, a number past its `minimum` or `maximum`, a required field left out) carries a red flag, and hovering it says what the schema expects there. A required field that has nowhere to show is named where it would be: a column no row holds on the table's header, an object's missing fields on its title (in red), the document's own above its fields. The check runs beside the page, so a large file shows first and its flags follow. Exported pages carry the schema and check it the same way.

## Comments in YAML

A YAML file's comments explain its keys the way a schema's `description` does, on hover over the name.

- A comment above a key, or after its value on the same line, belongs to that key.
- A comment on a key inside list items explains that field in every item, so it shows on the table's column heading.
- A comment set apart by a blank line (a file's header) belongs to no key.
- In a comparison, comments that agree show once; ones that differ each show, named by their file.

## XML

An XML file is read into the same document JSON is, so hints name its paths the same way. The mapping follows Goessner's convention ("Converting Between XML and JSON", XML.com, 2006), the one most XML-to-JSON libraries use:

| XML                                    | Document                                           |
| -------------------------------------- | -------------------------------------------------- |
| `<rss>…</rss>`                         | `{ "rss": … }`: the root element is the key        |
| `<ttl>60</ttl>`                        | `"ttl": 60`                                        |
| `<skipped/>`                           | `"skipped": null`                                  |
| `<guid isPermaLink="false">a1</guid>`  | `"guid": { "@isPermaLink": false, "#text": "a1" }` |
| `<item>…</item><item>…</item>`         | `"item": [ … ]`                                    |
| `<atom:link href="…"/>`                | `"atom:link": { "@href": "…" }`                    |
| `<![CDATA[<b>bold</b>]]>`, `&lt;b&gt;` | text: `<b>bold</b>`                                |

- **Lists and objects are decided for the whole file.** An element that repeats among its siblings anywhere is a list at every place with that path, so a test suite with one test case still has a list of them. An element with attributes or child elements anywhere is an object everywhere: its text then goes under `#text`, and an empty one is `{}`. Rows of a table come out with the same columns. A file in which an element never repeats (a feed with one item) still reads it as one object: nothing in the file says it could be more.
- **Text becomes numbers and yes/no a path at a time**, the way a CSV column does: `time="0.4"` is a number when every test case's `time` is one. `0123`, numbers past 15 digits and anything named `version` stay text.
- **Namespace prefixes stay as written** (`atom:link`, `dc:creator`), and so do `xmlns` declarations, as attributes.
- **Headings read the names as words**: `@time` is headed "Time", `#text` "Text", `dc:creator` "Creator", OData's `d:CustomerID` "Customer ID": a namespace prefix is left out, unless a field beside it has the same name without one (RSS's `link` and `atom:link` read "Link" and "Atom Link"). **Headings: Property names** in the display settings shows them as written.
- **Mixed content** (`<p>Hello <b>you</b></p>`) keeps the text runs joined under `#text` and the elements beside it; their order between each other is lost.
- **The root element costs no level** of what starts open: a feed's items open with the page, as a JSON feed's would.
- **Comments** explain the element right below them, as YAML's explain a key. Inside list items they explain that field in every item.
- **Entities** other than XML's own five and character references (`&nbsp;` from a DTD) stay as written: no DTD is read, so nothing is expanded and no outside file is fetched.

Paths in hints, for a JUnit report and an RSS feed:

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
		"format": "url"
	}
}
```

`#text` is quoted in brackets, as JSONPath needs; `@name` and prefixed names (`atom:link`) go as they are.

## Labels in other languages

A labels file words the data in one language: `orders.cs.labels.json` beside `orders.json` (`pt-BR` and other regional tags work too). It's keyed like hints and holds a field's label, or its label and what its values read as:

```json
{
	"amount": "Částka",
	"status": {
		"label": "Stav",
		"values": { "paid": "zaplaceno", "cancelled": "zrušeno" }
	}
}
```

The same wording can come in every language at once, each entry holding its languages, in two kinds of file:

- **A data file's own**, `orders.labels.json` beside `orders.json`, keyed like hints (by field name or path).
- **A folder's**, `labels.json`, keyed by field name only. It words every data file in its folder and in the folders below it, so a folder of many small files in many languages needs one file. Where folders inside each other each have one, the nearest to the data file wins, field by field; the search stops at the opened folder (in VS Code, the file's workspace folder; on the command line, `--root`, see [cli.md](cli.md)) and never reads above it.

```json
{
	"orderNumber": { "en": "Order number", "cs": "Číslo objednávky" },
	"status": {
		"en": "Status",
		"cs": { "label": "Stav", "values": { "paid": "zaplaceno" } }
	}
}
```

Which wording shows:

- The labels apply over the hints in the reader's language: the language picked in the header, else the browser's. The closest language wins, from region to language to English (`cs-CZ`, then `cs`, then `en`), so a field the reader's language leaves out reads in English when a file has it.
- Within one language, the narrower file wins, field by field: a folder's `labels.json`, then a nearer folder's, then the data file's own `orders.labels.json`, then its file in that one language, `orders.cs.labels.json`.
- Hints stay the same for every language.
- Files opened or dropped together are compared as one document: a `labels.json` among them words them all, and each file's own labels word its part. A single file opened or dropped on its own has no folder, so no `labels.json`.
- The **Labels** tab edits the data file's own `orders.labels.json` when it has one; otherwise the file in the reader's language, and it starts one when there's none. A folder's `labels.json` is edited outside the app; what's wrong in it shows under the preview.
- A data file named like a language (`report.en.json`) reads `report.en.labels.json` as its own; for `report.json` beside it, that same file is its English one.

## The UI's language

- The header's first picker sets the UI's language. The one beside it sets how numbers and dates are written and the order text sorts in, following the language unless picked; its list includes locales the UI has no words for, such as Chinese (Simplified and Traditional), so English words can sit over `1,234.5万`, `2024年3月5日` and pinyin-sorted names.
- English, Czech, Slovak and Ukrainian are built in.
- Another language comes from an `xx.ui.yaml` file (`de.ui.yaml`, `pt-BR.ui.yaml`) directly in an opened folder, not in a folder inside it: a copy of [en.yaml](../packages/core/src/i18n/en.yaml), whose comments say where each message appears, with the messages translated. `xx.ui.json` with flat keys works too.
- A message the file leaves out shows from the nearest language that has it: `de-AT`, then `de`, then English.
- [The translator's guide](../packages/core/src/i18n/README.md) covers plurals, quoting and wording.

## Custom CSS

The CSS tab applies to the preview only: every rule is nested under `.au-root`. Use `&` for the root itself, e.g. `[data-theme="dark"] & .au-th { … }` for dark mode.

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

| Hook                                                                                                                                     | Element                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.au-doc-tools`                                                                                                                          | The document's buttons in its top corner, taking no line and staying there as it scrolls: filling the window, a markdown page's outline, the search                                                                                                                                                                                                                               |
| `.au-maximized`                                                                                                                          | What fills the window: the whole document, or a table, which lies over it                                                                                                                                                                                                                                                                                                         |
| `.au-heading`                                                                                                                            | The `heading` hint's title, above everything                                                                                                                                                                                                                                                                                                                                      |
| `.au-select`, `.au-select-caption`, `.au-select-running`, `.au-select-none`, `.au-select-error`                                          | The `select` hint's lines: the caption over what it found, while it runs, nothing found, a query that isn't JSONPath                                                                                                                                                                                                                                                              |
| `.au-h1` … `.au-h6`, `.au-bold`, `.au-italic`, `.au-underline`                                                                           | A value set by the `text` hint                                                                                                                                                                                                                                                                                                                                                    |
| `.au-beside`, `.au-aside`                                                                                                                | An object's fields with one set in a column beside them (a song's lyrics), and that column                                                                                                                                                                                                                                                                                        |
| `.au-object`, `.au-fields`                                                                                                               | An object and its grid of simple fields                                                                                                                                                                                                                                                                                                                                           |
| `.au-field`, `.au-field-block`                                                                                                           | A field, and one whose value takes the whole row (code, a page-wide sound)                                                                                                                                                                                                                                                                                                        |
| `.au-label`, `.au-value`                                                                                                                 | A field's name and value (both carry `data-key`)                                                                                                                                                                                                                                                                                                                                  |
| `.au-section`, `.au-section-title`, `.au-section-body`                                                                                   | A collapsible nested field (`data-key`), its title and content                                                                                                                                                                                                                                                                                                                    |
| `.au-invalid`                                                                                                                            | A value that breaks the data's JSON Schema: the flag before it is its `::before`, the reasons its tooltip                                                                                                                                                                                                                                                                         |
| `.au-variants`, `.au-variant`, `.au-variant-open`, `.au-variant-none`                                                                    | The tabs of the forms a schema's `oneOf` allows, a tab, the one the value takes, the line when it takes none                                                                                                                                                                                                                                                                      |
| `.au-variant-name`                                                                                                                       | In a table cell, the name of the form its object takes                                                                                                                                                                                                                                                                                                                            |
| `.au-list`, `.au-item`, `.au-boxed`                                                                                                      | A list, its items (`data-index`), an item drawn as a card                                                                                                                                                                                                                                                                                                                         |
| `.au-table-block`, `.au-table-toolbar`, `.au-table-box`, `.au-table`                                                                     | A table with its toolbar, the toolbar (also above a table shown as code), its scrolling frame, the table itself                                                                                                                                                                                                                                                                   |
| `.au-th`, `.au-td`                                                                                                                       | Header and body cells (`data-key` = column)                                                                                                                                                                                                                                                                                                                                       |
| `.au-th-num`, `.au-td-num`, `.au-td-line`, `.au-td-long`                                                                                 | A number column's cells; short text on one line; long text                                                                                                                                                                                                                                                                                                                        |
| `.au-ellipsis`, `.au-ellipsis[data-overflowing]::after`                                                                                  | A cell's value with an ellipsis when its column is too narrow (see `ellipsis`); its end after the "…"                                                                                                                                                                                                                                                                             |
| `.au-th-sort`, `.au-th-sort-icon`, `.au-th-filter`, `.au-th-filter-on`                                                                   | A heading's sort button and arrows, its filter funnel                                                                                                                                                                                                                                                                                                                             |
| `.au-sorted-by-currency`                                                                                                                 | The warning on a sorted money column whose rows mix currencies: they sort by currency, then by amount                                                                                                                                                                                                                                                                             |
| `.au-unclear-unit`                                                                                                                       | The mark on a column whose numbers don't say their unit (a bare `duration`, a percent of 0.4, a date-time without a zone, a clock of `2:15`): shown as written until a `sourceUnit` hint names it                                                                                                                                                                                 |
| `.au-resize`, `.au-resizing`, `.au-sized`                                                                                                | A heading's resize grip, the one being dragged; the cells of a column dragged to a width                                                                                                                                                                                                                                                                                          |
| `.au-expand`, `.au-expand-chevron`, `.au-long`                                                                                           | A cell's `{ … }` / `[ … ]`, reference or long text that opens below it                                                                                                                                                                                                                                                                                                            |
| `.au-image-large`                                                                                                                        | The picture a document is about (an opened picture file's), shown large: its button, around the `img`                                                                                                                                                                                                                                                                             |
| `.au-image-object`                                                                                                                       | A cell's object that wraps an image: the image and the button that opens the rest                                                                                                                                                                                                                                                                                                 |
| `.au-row`                                                                                                                                | A table row (`data-row` = index or key)                                                                                                                                                                                                                                                                                                                                           |
| `.au-kind`                                                                                                                               | The icon before a field's label in cards and object views, and before a section's title when the section is JSON written as text; `data-kind` names the kind (`text`, `markdown`, `number`, `money`, `date`, `duration`, `bool`, `chip`, `email`, `link`, `id`, `code`, `colour`, `picture`, `object`, `list`, `json`, `cut`, `other`). `.au-kind { display: none }` removes them |
| `.au-cards`                                                                                                                              | A table showing cards: each card is its row's `.au-detail` line                                                                                                                                                                                                                                                                                                                   |
| `.au-cards-grid`                                                                                                                         | A table showing cards side by side (`cardsPerRow` over 1); `--cards-per-row` holds the count, `--cards-gap` the space between them                                                                                                                                                                                                                                                |
| `.au-table-modes`                                                                                                                        | The Rows, Cards and Code buttons in a table's toolbar, also when it shows as code                                                                                                                                                                                                                                                                                                 |
| `.au-detail`, `.au-has-detail`                                                                                                           | The line under a row holding its detail columns, and a row that has one                                                                                                                                                                                                                                                                                                           |
| `.au-tfoot`, `.au-tf`                                                                                                                    | Footer row and its cells (`data-key`, `data-aggregate`)                                                                                                                                                                                                                                                                                                                           |
| `.au-chip`, `.au-chip-good` / `-bad` / `-warn` / `-neutral` / `-hue`                                                                     | Chips (`data-value` = text; `-hue` takes its colour from `--h`)                                                                                                                                                                                                                                                                                                                   |
| `.au-money`, `.au-number`, `.au-date`, `.au-plain`, `.au-percent`, `.au-bytes`, `.au-duration`                                           | Formatted values                                                                                                                                                                                                                                                                                                                                                                  |
| `.au-aligned`                                                                                                                            | A value whose digits line up down its column                                                                                                                                                                                                                                                                                                                                      |
| `.au-bool`, `.au-bool-yes`                                                                                                               | A true/false mark, and the true one                                                                                                                                                                                                                                                                                                                                               |
| `.au-url`, `.au-email`, `.au-image`, `.au-image-link`, `.au-color`, `.au-text`, `.au-null`                                               | Other values (`.au-image-link`: an image online, shown as its link)                                                                                                                                                                                                                                                                                                               |
| `.au-code-view`, `.au-json`, `.au-json-string`, `.au-empty`                                                                              | A structure shown as code (`view: "code"` or `"json"`), the JSON in it, a JSON-in-a-string value, an empty list/object                                                                                                                                                                                                                                                            |
| `.au-aria`, `.au-aria-tree`, `.au-aria-node`, `.au-aria-line`, `.au-aria-role`, `.au-aria-name`, `.au-aria-attr`, `.au-aria-text`        | An accessibility tree in a string: the value, its outline, each node and its parts                                                                                                                                                                                                                                                                                                |
| `.au-syntax-keyword`, `-string`, `-number`, `-boolean`, `-comment`, `-function`, `-type`, `-variable`, `-operator`, `-added`, `-removed` | Coloured code: a markdown code block, a query in a string (the colours are `--color-syntax-*`)                                                                                                                                                                                                                                                                                    |
| `.au-cut-value`, `.au-cut-mark`                                                                                                          | The mark (`⌇`, in the warning colour) beside the value cut-short JSON stopped inside; `.au-cut-mark` is the mark itself, also on a "JSON, cut short" chip                                                                                                                                                                                                                         |
| `.au-damaged`                                                                                                                            | What could be read of a damaged value (base64 JSON cut short), after its warning mark                                                                                                                                                                                                                                                                                             |
| `.au-missing`                                                                                                                            | The icon in a compared cell one side lacks (a translation missing from one language); its cell is tinted                                                                                                                                                                                                                                                                          |
| `.au-decoded`, `.au-decoded-toggle`, `.au-decoded-text`, `.au-decoded-original`                                                          | A literal in code shown decoded: the whole of it, its badge (a button: as written and back), the decoded JSON, the literal as written (hidden until clicked)                                                                                                                                                                                                                      |
| `.au-markdown`                                                                                                                           | Markdown from the data, rendered (style its `h1`–`h6`, `p`, `ul`, `a`, `code`, `pre` inside)                                                                                                                                                                                                                                                                                      |
| `.au-callout`, `.au-callout-title`                                                                                                       | A callout in markdown (`> [!WARNING]`, `::: warning`, `!!! warning`): `data-callout` is its kind (`note`, `tip`, `warning`, `caution`…), `--callout` its colour, `--callout-icon` its icon's mask; a `<details>` when it folds                                                                                                                                                    |
| `.au-contents`                                                                                                                           | A markdown page's outline: `.wide` beside the text (its headings alone), `.narrow` above it (Contents)                                                                                                                                                                                                                                                                            |
| `.au-heading-list`, `.au-heading-entry`                                                                                                  | The headings in an outline, one entry each; the section being read has `aria-current="location"`                                                                                                                                                                                                                                                                                  |
| `.au-markdown-outline`                                                                                                                   | The Outline pane's list of a markdown file's headings                                                                                                                                                                                                                                                                                                                             |
| `.au-fence`, `.au-fence-caption`                                                                                                         | A fenced block in markdown that other tools draw (`data-lang`: `mermaid`, `geojson`…): its code under a caption saying what it is, or a plugin's drawing of it (`data-drawn`)                                                                                                                                                                                                     |
| `.au-tooltip`                                                                                                                            | A tooltip, on hover, keyboard focus or a long press                                                                                                                                                                                                                                                                                                                               |

A plugin's own hooks are in its README: [Music](../packages/music/README.md#css-hooks).

`.au-brand`, the line under the document naming what shows it, sits outside `.au-root`: the data's CSS doesn't reach it, the page hosting the viewer does (around the `<arbitrary-ui>` tag, `arbitrary-ui::part(brand)`). See [embedding.md](embedding.md#the-line-under-the-document).

## Colour scales

A number column's right-click menu has **Colour**:

- **Shade**: light to dark, low to high.
- **Bar**: a bar behind each value, from zero.
- **± around 0**, when the column has values on both sides of zero: red below, blue above.

The `scale` hint sets one up front: `"amount": { "scale": "shade" }`. It runs from the column's lowest value to its highest, so ratings that all came in high still span light to dark; `"range": [1, 5]` runs it over the whole scale instead, as does a JSON Schema's `minimum` and `maximum`.

For anything else, number cells carry two CSS custom properties:

- `--value`: the raw number.
- `--t`: where it sits in its column, from `0` (the lowest) to `1` (the highest), over all rows, not just the page shown; with a `range`, where it sits in that range.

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

`--t` compares raw numbers, so a column mixing currencies is scaled as if they were one unit.

## Themes

A theme restyles the preview, and its colours carry to the page around it: the web app's header and editor, the browser extension panel's list and buttons. It is picked in the display settings. Its variables on `&` (and `:root[data-theme='dark'] &`) apply to the whole page; its other rules reach the preview only. It applies after the default look and before a file's own CSS, so a file still has the last word. Each theme has a light and a dark version.

- Built-in themes are the `*.theme.css` files in [packages/viewer/src/themes/](../packages/viewer/src/themes/).
- **Colour-blind safe** is the one to point to for accessibility: all text meets WCAG 2.2 AA contrast (4.5:1, 3:1 for large text), and so do the marks that carry meaning (icons, an invalid value's flag, a differing row's mark, the focus ring, chart colours). Its hues are Okabe and Ito's colour-blind-safe set: good is blue, bad vermillion, so good and bad, added and removed, a warning and a note stay apart for readers with protanopia, deuteranopia or tritanopia. A spec (`themes/accessible.svelte.spec.ts`) holds it there: it renders the examples in light and dark and measures every text against what is behind it, checks each pair of roles, and simulates the three colour-vision deficiencies (Machado et al., 2009) to keep each pair of meanings at least 0.1 apart in OKLab, five times a just-noticeable difference. `VITE_CONTRAST_ALL=1 npx vitest run --project browser packages/viewer/src/themes/accessible` runs the same over every built-in theme and writes what fails in them to `.scratch/frederik/theme-contrast.txt`.
- Your own: put a `name.theme.css` directly in a folder you opened (not in a folder inside it), and the display settings list it under that folder's name. The page reads it again when you switch back to it.
- The first comment names the theme in the picker; what follows a colon is its tooltip.

A theme is the same kind of CSS as the CSS tab. Most of it is a few colours on `&`; every other colour of the preview is mixed from them:

| Variable                                                      | Drives                                                                                                                                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`                                              | The page, behind everything                                                                                                                                                         |
| `--color-ink`                                                 | Text                                                                                                                                                                                |
| `--color-accent`                                              | Links, selection, active controls, filled buttons, focus                                                                                                                            |
| `--color-on-accent`                                           | Text on a filled accent button (white, or the page in dark mode, by default)                                                                                                        |
| `--color-good`, `--color-bad`, `--color-warn`, `--color-info` | What a value means: yes and a number that went up; errors, invalid values and a number that went down; warnings and where compared files differ; what the app worked out (optional) |
| `--cat-1` … `--cat-8`, `--cat-other`                          | Chart colours (`--cat-surface` is what they sit on; optional)                                                                                                                       |
| `--scale-pos`, `--scale-neg`                                  | Colour scales: above and below zero (optional)                                                                                                                                      |
| `--cell-hover`                                                | The tint on the table cell under the pointer (optional)                                                                                                                             |

The meanings are named for what they mean, not their hue, so a theme for readers who can't tell red from green sets `--color-good` to a blue and leaves the rest. Each colour set in `&` serves dark mode too; give it its dark value in `:root[data-theme='dark'] & { … }`.

Every other colour is a role mixed from these, so a theme gets them for free. Where a mix isn't what a theme wants, it sets the role itself:

| Role                                                                      | Mixed from                                                    | Drives                                              |
| ------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| `--color-surface`                                                         | the canvas, lifted toward white (dark: toward the ink)        | Tables, cards, menus                                |
| `--color-subtle`, `--color-tint`                                          | the surface with 3% and 6% of the ink                         | Table heads; hover, chips, code                     |
| `--color-line-faint`, `--color-line`, `--color-line-strong`               | the surface with 7%, 13% and 24% of the ink                   | Borders and rules                                   |
| `--color-ink-soft`, `--color-muted`, `--color-faint`                      | the ink at 82%, 64% and 42% over the surface                  | Softer text; secondary text; placeholders and icons |
| `--color-accent-solid`                                                    | the accent                                                    | Filled controls, focus                              |
| `--color-accent-soft`, `--color-accent-line`                              | the accent at 12% and 40% over the surface                    | Selected items, their border                        |
| `--color-code-background`, `--color-code`, `--color-key`                  | the tint; the accent deepened toward the ink                  | Code inside a line of markdown text; keys           |
| `--color-good-tint`, `-bad-tint`, `-warn-tint`, `-info-tint`              | the meaning at 15% over the surface                           | Chips and badges                                    |
| `--color-good-ink`, `-bad-ink`, `-warn-ink`, `-info-ink`                  | the meaning at 65% with the ink                               | Text on a strip, a chip or a badge                  |
| `--color-bad-soft`, `--color-warn-soft`; `--color-bad-line`, `-warn-line` | the meaning at 7% and 40% over the surface                    | Error and warning strips; their border              |
| `--color-bad-solid`                                                       | bad                                                           | An invalid value's flag                             |
| `--color-changed`, and its `-soft`, `-tint`, `-ink`, `-line`              | warn, lighter; warn's                                         | A row that differs, the cells that do, the badges   |
| `--color-added`, `--color-removed`                                        | good, bad                                                     | A number that went up or down; a value struck out   |
| `--color-syntax-string`, `-number`, `-boolean`                            | good, warn, info                                              | The outline's values by type, and coloured code     |
| `--color-syntax-keyword`, `-function`, `-type`, `-variable`               | the accent, info, the accent and warn deepened toward the ink | Coloured code                                       |

```css
/* Ocean: deep blues. */
& {
	--color-canvas: #f4f9ff;
	--color-ink: #0b1a2a;
	--color-accent: #0b5cad;
	background: var(--color-canvas);
}
:root[data-theme='dark'] & {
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
