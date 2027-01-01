# The aui file

The aui file says how a data file shows: labels, formats, columns, totals, charts. This page is for you if you want others to see the view you set up, and for an agent you ask to write the file.

It is a JSON object beside the data: `orders.aui.json` for `orders.json`. Each key says which field it applies to, and its value holds that field's options:

```json
{
	"$": {
		"columns": ["orderNumber", "customer", "amount", "status"],
		"sort": [{ "by": "amount", "dir": "desc" }]
	},
	"amount": { "format": "money", "currency": "EUR", "aggregate": "sum" },
	"status": { "tones": { "on hold": "warn" } }
}
```

- **Settings go inside `"$"`**: those of the whole document, and those of the file itself, `files` and `schema`. Every other key is the name of a field, even one called `files` or `schema`.
- **Set what you can by clicking**, then save it ([below](#saving-what-you-set-in-a-table)). Write by hand what no menu offers.
- **The editor completes and checks the options** as you type, with your data's field names. **Reference** beside it explains each one.
- **For a program or an agent**, `arbitrary-ui schema` prints the file's JSON Schema. `arbitrary-ui options orders.json` lists the options that apply and where each comes from ([cli.md](cli.md#where-each-option-comes-from)).

This table lists every option, the keys it applies to and the values it takes:

[Every option](aui-options.csv 'embed')

## Saving what you set in a table

The save icon turns amber when the view has changes that aren't in the aui file.

- **Save view** writes them. The rest of the file stays as it was.
- **Always save**, under the arrow beside it, saves every change from then on. To turn it off, use **Save view changes automatically** in the web app's settings or DeepSeek Harness's display settings, or `arbitraryUi.saveViewAutomatically` in VS Code.

What you set on a table inside a list's item applies to that table in every item. Grouping a table is saved, but not what you change in the table of groups, such as its sort.

## Keys

| Key                                      | Matches                                         |
| ---------------------------------------- | ----------------------------------------------- |
| `amount`                                 | Any field named `amount`, at any depth          |
| `$.orders[].amount` or `orders.*.amount` | `amount` in every item of the root `orders`     |
| `orders[2].amount`                       | Only the third item, and never in a table       |
| `$.labels["app.kubernetes.io/name"]`     | A key with dots or brackets in it               |
| `$`                                      | The whole document, or the table when it is one |

When several keys match a field, their options are merged. A path wins over a name, and a more specific path over a less specific one.

## Keys in a markdown file

A markdown file's tables, data blocks and embedded files are under `$.blocks`:

| The block                                          | Its key                  | Its column                    |
| -------------------------------------------------- | ------------------------ | ----------------------------- |
| A data block named on its fence: ` ```csv #sales ` | `$.blocks.sales`         | `$.blocks.sales[].city`       |
| An embedded file: `[Timings](timings.csv "embed")` | `$.blocks.timings`       | `$.blocks.timings[].ms`       |
| The first table or block under `## Over time`      | `$.blocks["#over-time"]` | `$.blocks["#over-time"][].ms` |
| A table, by its place                              | `$.blocks[3].rows`       | `$.blocks[3].rows[].ms`       |
| A data block, by its place                         | `$.blocks[3].value`      | `$.blocks[3].value[].ms`      |

- **A name alone reaches the data, never a block as a whole.** `value` is every column or field called `value`: in a table, a data block, an embedded file or the front matter. For a whole block, write its key from the table above.
- **Name a data block on its fence.** GitHub doesn't show the name, and the options stay on the block when the text around it changes. A renamed heading loses its options, and a place changes with every paragraph added above.
- **Two blocks of one name:** the options reach the first. Letter case counts, so `sales` and `Sales` are two names.
- **Places** start at 0 and count the text between blocks as blocks too.
- **An embedded file shows as it does opened alone**, with its own aui file and [its folder's `aui.json`](#options-for-a-whole-folder). The document's options win over them, option by option. What the `aui.json` beside the document says of a field by its name isn't the document's own, so the embedded file's aui file wins over that. `select` and `heading` on its `"$"` do nothing in an embed: it shows whole, under its link.

## Options

### What a field is called and whether it shows

- **`heading`**, on `$`: a title above the document. An exported page takes its title and file name from it. **Document heading…**, in the menu beside **Save view**, sets it.
- **`select`**, on `$`: shows only what a JSONPath query ([RFC 9535](https://www.rfc-editor.org/rfc/rfc9535)) finds, such as `"$.data.products"` or `"$..orders[?@.total > 100]"`. An exported page holds only that part.
  - **When one value matches**, options still name it by its path in the document: `$.data.products[].price`.
  - **When several match**, they show as a list, and paths start at that list: `$[*].price`.
- **`label`**: the name shown instead of the key. Without it, `orderTotal` reads "Order Total". It can hold a text per language ([below](#labels-in-other-languages)).
- **`labelHidden`**: `true` hides the name beside the value, in cards and objects. A table column keeps its heading.
- **`description`**: what the field means, shown on hover over its name, and at the top of its menu (right-click, or a long press).
- **`hidden`**: `true` hides the field. A table column stays in the column list, where you can show it again. Columns that few or no items fill start hidden, and so do OData's own fields: `false` shows one. Copies and downloads take these, but not a column you hide.
- **`mask`**: hides the value itself. Copies, charts, exported pages and the command line get only the mask, and no search or query finds the value. A list or object is redacted whole, and on `"$"` so is the document. The outline and the structure show the file itself, masked values too.
  - `"redact"`: `••••••••`, however long the value is
  - `"ends"`: the last few characters, `•••• •••• •••• 4242`
  - `"prefix"`: a secret's kind and first characters, `sk_live_51H…`
  - `"email"`: the first letter and the domain, `z•••@example.com`

  **A mask on a formula's column** doesn't hide the fields the formula reads: mask those too. A mask that hides nothing, such as one on a misspelt name, is named above the document and by the command line, also when an embedded file's own aui file sets it. One in a folder's `aui.json` is named with each export and by the command line, once no file of the folder has the field.

- **`collapsed`**: `true` starts a section closed, `false` open. Without it, the top two levels start open.
- **`title`**, on a list or object: the field that names each item where it shows in one line, such as `"method"` for payments. Without it, a name is guessed, else a code or an ID. In a table, a screen reader says it with each value of the row.

> [!WARNING]
> `hidden` only stops showing a field. An exported page still carries its values, for anyone who looks. To keep them out, use `mask`.

### How a value shows

- **`format`**: how the value shows, when the guess is wrong. A value that can't show that way is shown as written, and a total leaves it out. Under `"date"`, digits such as `20260305` are a day. `"percent"` doesn't say whether 0.05 is 5% or 0.05%: where one value is above 1 and the name doesn't tell, set `sourceUnit`.
  - **Text**: `text` (as written, wrapped), `plain` (as written, in the code font), `markdown`, `json`, `code`, `version` (keeps `1.10` as it is, and puts it after `1.9` in a sort and a formula)
  - **IP addresses**: `ip`, for IPv4, IPv6 and ranges such as `10.0.0.0/8`. See [IP addresses](#ip-addresses).
  - **Numbers**: `number`, `money`, `percent`, `bytes`, `duration`
  - **Others**: `date`, `chip`, `boolean`, `link`, `email`, `image`, `audio`, `color`

  `percent` shows 15 as 15%. A number of 1 or less, and any number under `duration`, needs a [unit](#units-sourceunit). `duration` also reads text that says its unit: `4 ms`, `1 h 30 min`, `1h30m`, `PT45M`. Text such as `2,495 ms` stays as written, as the comma may start decimals. `date` reads ISO 8601 text and Unix seconds or milliseconds. `05/03/2024` stays text, as it is May in one country and March in another.

- **`language`**: the language `"format": "code"` colors, by its file extension: `"ts"`, `"sql"`. `"icu"` colors the placeholders of a message.
- **`link`**: makes the value a link, to the address a formula gives: `"'https://store.steampowered.com/app/' + appId"`. Formulas are written as for [`compute`](#formulas).
  - An address is a URL, or a path to a file in the opened folder. `"'/src/' + file + '#L' + line"` starts at the folder's root. Without the first slash, the path starts at the data file.
  - Values from the data are encoded for you: `Tom & Jerry` stays one value in a query.
  - The tooltip shows the whole address, so the reader sees which values a click sends.
  - A formula that gives nothing gives no link: `"binary ? null : path"`.
- **`text`**: styles a simple value: `h1` to `h6`, `bold`, `italic`, `underline`, or several, `["h2", "bold"]`. In an object, a heading shows without the field's name.
- **`ellipsis`**: where a table cell too narrow for its value is cut. `middle` keeps the end, `end` keeps the start, and `none` wraps the value. Without it, paths, links and IDs are cut in the middle, and other text wraps.
- **`currency`**: shows a number as money in this currency, an ISO 4217 code such as `"EUR"`. It wins over a currency field in the item, so leave it out when the items name their own. An amount written with its currency, such as `10.00 €`, keeps it. The option also makes money of a label such as `EUR 42`. `$`, `£`, `¥`, `₩` and `kr` are written in several countries: this option or a currency field says which one is meant.
- **`decimals`**: digits after the decimal point, 0 to 100.
- **`sourceDecimals`**: how many decimals the numbers are written with, 2 for `1004.40`. The numbers and their totals keep that many. A CSV or markdown column sets it by itself. JSON needs it to show `1004.4` as 1,004.40. `decimals` wins over it.
- **`sourceUnit`**: the unit the number is in. See [Units](#units-sourceunit).
- **`multiplier`**: how much one written number stands for. With `1000`, for a column written in thousands, 1,234 reads 1,234,000. Totals and charts scale with it. A name such as `total_cents` or `cost_micros` says it by itself, and so do Stripe's objects, known by their ID (`ch_…`) or `livemode` field. The option replaces what the name says: with `1`, a `total_cents` of 1999 reads 1,999. Amounts written as text, such as `PT45M`, stay as written, and so do their totals. Formulas, `check`, `filter`, `range` and `split` take the number as written, and a formula's column [keeps the scale](#cents-and-other-scales-in-a-formula).
- **`separator`**: reads each cell of a CSV or markdown column as a list. With `";"`, `gift;priority` is two items.
- **`header`**, on `$`: whether a CSV file's first line names its columns (`true`) or is data (`false`). Without it, the first line is data when it holds a number in every column of numbers.
- **`dateFormat`**: `auto`, `date`, `datetime`, `time`, `month` ("Jan 2026"), `iso`, or `relative` ("3 days ago").
- **`sourceClock`**: what `2:15` counts under a duration, `h:mm` or `m:ss`. Without it, it shows as written.
- **`sourceZone`**: the time zone that times without an offset were written in, such as `"UTC"` or `"Europe/Prague"`. Without it, they show as written, whatever the reader's time zone. A time in the hour the clock repeats in autumn is the first of the two, and one in the hour it skips in spring reads an hour later.
- **`sourceLocale`**, on `$`: the regional format of the file's numbers and dates, such as `"de-DE"`. See [The file's regional format](#the-files-regional-format-sourcelocale).
- **`sourceDecimalSeparator`**, on a column: `","` or `"."`, what stands before its decimals. It wins over the file's regional format.
- **`values`**: what a value reads as: `{ "P": "Paid" }`. `tones` and `filter` still match the value as written. A column sorts by these names, unless most of its values are numbers, or alike but for a number: `"1"` Low, `"2"` Medium or `"P1"` Urgent, `"P2"` High keep the order of the numbers. Any other value comes after them.
- **`tones`**: a color per value: `{ "on hold": "warn" }`. The colors are `good`, `bad`, `warn` and `neutral`. It works on chips and yes/no marks, so add `"format": "chip"` where the values aren't chips.

In `values`, `tones`, `icons` and `filter`, a number counts by its value: write `1.50` as `"1.5"`.

#### Units (`sourceUnit`)

`sourceUnit` says what unit the data's number is in, not how it shows. A mark on the column's heading tells you a unit is missing: 180 is three minutes in one API and 0.18 s in another. Until you set it, the numbers show as written.

| The number is | `sourceUnit`                                                | Example                               |
| ------------- | ----------------------------------------------------------- | ------------------------------------- |
| A duration    | `us`, `ms`, `s`, `min` or `h`                               | `90` with `"s"` reads 1.5 min         |
| A percentage  | `fraction` or `percent`                                     | `0.15` with `"fraction"` reads 15%    |
| A bitrate     | `bps`, `kbps` or `Mbps`                                     | `320` with `"kbps"` reads 320 kb/s    |
| Basis points  | `bp`                                                        | `30` reads 30 bp, with 0.30% on hover |
| A weight      | `µg`, `mg`, `g`, `kg`, `t`, `oz` or `lb`                    | `5` with `"kg"` reads 5 kg            |
| A length      | `nm`, `µm`, `mm`, `cm`, `m`, `km`, `in`, `ft`, `yd` or `mi` | `5` with `"km"` reads 5 km            |
| An area       | `mm²`, `cm²`, `m²`, `ha`, `km²` or `ac`                     | `80` with `"m²"` reads 80 m²          |
| A volume      | `ml`, `cl`, `dl`, `l`, `cm³` or `m³`                        | `2` with `"l"` reads 2 L              |
| A speed       | `m/s`, `km/h` or `mph`                                      | `50` with `"km/h"` reads 50 km/h      |
| A frequency   | `Hz`, `kHz`, `MHz` or `GHz`                                 | `3.2` with `"GHz"` reads 3.2 GHz      |
| A temperature | `°C`, `°F` or `K`                                           | `21` with `"°C"` reads 21°C           |

A weight, a length or another measure wins over what the name says: `weight_kg` with `"lb"` is in pounds. It says what the numbers are, so it converts none of them. In the app, pick it under **Unit** in a column's settings.

A key that says its unit, such as `durationMs`, `Wait (ms)`, `bitrateKbps` or `basisPoints`, needs none. `pause_s` counts seconds only where another column's name states a time, such as `wait_ms`. `(min)` is not read, as it may be a minimum: write `(minutes)`, or set `sourceUnit`. Neither does a rate that says what it is of, such as `errorRate`: it is read as a fraction.

#### IP addresses

A column with an IP address in it holds IP addresses. They show as written and sort by address: `10.0.0.9` before `10.0.0.10`, IPv4 before IPv6, any other text last. Formulas, `check`, `min` and `max` compare them the same way.

- **One type for IPv4 and IPv6.** `::ffff:192.0.2.1` is an IPv6 address and doesn't equal `192.0.2.1`.
- **A range** such as `10.0.0.0/8` comes before the addresses in it. `10.0.0.1/32` equals `10.0.0.1`.
- **`1.2.3.4` is an address**, unless the column's name says otherwise (`version`, `release`, `firmware`, `build`, `phone`), or at least as many of its texts are versions such as `1.2.3` or `120.0.6099.109`.
- **Not addresses**: one with a port (`10.0.0.1:8080`), numbers with a zero before them (`010.001.002.003`), a MAC address, and `dead::beef`, whose letters alone may be a name.
- **Groups, distinct counts, duplicates and comparisons** go by what is written.

`"format": "ip"` sets the type where the name says otherwise. `"version"`, `"text"` or any other format takes it away.

#### The file's regional format (`sourceLocale`)

Without it, each column is worked out from its own values, and one that could be read two ways stays text. Set it when you know how the file was written:

```json
{
	"$": { "sourceLocale": "de-DE" },
	"weight": { "sourceDecimalSeparator": "." }
}
```

- **It covers** numbers (`1.420,50`), dates (`15.03.2024`, `15. März 2024`), a 12-hour clock where the regional format has one, and words for yes and no (`ja`, `nein`) where a column holds nothing else. Under a heading that says language or country, `ja` stays text.
- **It applies to text**: a CSV or markdown cell, XML, and a string in JSON, YAML or TOML. A number that JSON, YAML or TOML writes as a number stays as it is. Columns and fields named as an ID, a ZIP code or a phone number stay text, and so do IP addresses.
- **It is strict.** A value written another way, such as `1,000.00`, `9.50 €` or the code `007`, stays as written and counts in no total, and formulas refuse it. A note above the document and a warning of the command line name each such column. ISO dates read in every regional format. A currency or a sign beside the number is no other way: `9,50 €` and `1.000,00-` count, and show as written.
- **It takes** the larger languages of Europe, Chinese, Hebrew, Hindi, Indonesian, Japanese, Korean and Malay, alone (`"de"`) or with a region (`"de-CH"`). Any other is named in a warning and ignored. The editor lists them.
- **`values`, `tones`, `icons` and `filter`** take a value as the file writes it: `"filter": ["ja"]`. Formulas get what was read: `paid`, not `paid == 'ja'`.
- **Copies of the file** keep the text as written. A column that `compute` adds is written as the file writes its own in a CSV, `2841,5` or `16.03.2024`, and is a plain number in every other format. So the copy reads the same with the same aui file.
- **It never changes how values show.** That is the reader's choice.
- **To pick it by clicking**, open **Numbers and dates in the file** in the menu beside **Save view**. Its list has every format with a country, and finds one by language, country, or a number as the file writes it, such as `1.234,5`. **Decimal separator** is in the column's settings.
- **Files compared** are each read by their own aui file.

`sourceDecimalSeparator` applies where its key points: `$.us[].price` leaves the `price` in other tables alone.

> [!WARNING]
> A number from another system can fit by accident: an English `1.420` in a German file reads as 1,420. Set `sourceDecimalSeparator` on that column.

### Tables

Set these on the table: on `$` when the data is a list, or on the list's path (`"$.orders"`).

- **`columns`**: the columns, in order. `"..."` stands for the ones you don't name: `["id", "..."]` puts `id` first and keeps the rest. Without `"..."`, the others are gone from the column list too. To only start a column hidden, set `hidden` on it.
  - `"customer.name"` makes a nested field a column.
  - `"lineItems[].sku"` joins that field of every item in one cell.
- **`sort`**: `[{ "by": "amount", "dir": "desc" }]`. Each next entry orders the items the ones before leave tied. Without `dir`, it sorts ascending.
- **`compute`**: columns worked out by a formula. See [Formulas](#formulas).
- **`check`**: what a column should hold, as a formula: `{ "total": "price * qty" }`. A cell that differs is marked, and an empty one shows what the formula gives. The two are compared as `==` does, by their value: `PT60M` against `PT1H` is no difference. Unlike `==`, it also takes `9.50` and `9.5` in a column of text for the same number, but not `1.10` and `1.1` in a column of versions.
  - A formula that gives true or false is a condition: `{ "end": "end >= start" }` marks `end` where it is false.
- **`unnest`**: one item for each object in a nested list. `["departments", "projects"]` on a list of companies gives an item per project, with its company and department beside it. A mask you pick on a column there goes on the field's name, so it hides that field everywhere in the file.
- **`cards`**: `true` shows each item as a card. A column with `"detail": false` stays a column.
- **`cardsPerRow`**: at most this many cards side by side, 1 to 12. Without it, as many as fit.
- **`pageSize`**: items per page, up to 100. Without it, the reader's own setting applies, else 25.
- **`pager`**: where the page buttons sit: `"top"`, `"bottom"`, `"both"`, or `"none"` to scroll through all items without pages. Printed, a table without pages stops after the first 1,000 items and says so.
- **`tree`**: the column of paths (`"docs/setup.md"`) to nest the items by, as folders. A path ending in `/` is a folder of its own.
- **`valueDistribution`**: `true` shows a small chart of the values under each heading, `false` hides it. Without it, tables of 20 to 5,000 items show it.

Set these on a column:

- **`width`**: in pixels.
- **`pinned`**: `"start"` or `"end"` keeps the column at that edge while the table scrolls sideways.
- **`detail`**: `true` shows the column on a line below each row, for long text. `"closed"` shows that line closed, for text you read only now and then, such as a stack trace.
- **`filter`**: what the column opens filtered to. The reader can change it.
  - **Values**: `["paid", "shipped"]`, or all but these: `{ "except": ["Vienna"] }`. `null` stands for empty cells. A column of objects goes by the text its cells show, so by the field its `title` names.
  - **Numbers**: `{ "min": 100, "max": 500 }`, or either alone. Durations written as text, such as `PT45M`, count in milliseconds, or in the column's `sourceUnit`. Where a field beside each number states its unit (`value` and `unit`), limits count in the smallest unit of the column: with `ms` and `s` in it, `"min": 1000` is one second.
  - **Dates**: `{ "from": "2026-03-01", "to": "2026-03-31" }`, or either alone. A bound may have a time: `"2026-03-01T08:00"`.
  - **Time of the week**: `{ "weekday": 1, "hour": 3 }`, or either alone. 1 is Monday.
  - **Text**: `{ "contains": ["X-"] }` ignores case and accents. `{ "equals": ["ORD-1"] }` ignores case.
  - **Repeats and gaps**: `"duplicates"`, `"empty"` or `"notEmpty"`. `{ "empty": ["null"] }` tells kinds of empty apart: `"missing"`, `"null"`, `"emptyString"`.
- **`aggregate`**: a total under the column.
  - For any column: `count`, `distinct`
  - For numbers: `sum`, `avg`, `min`, `max`, `median`, `stdev`, `range`, `p90`, `p95`, `p99`. Dates take `min`, `max` and `median`.
  - A few dates or numbers among texts, such as "unpaid", have these totals too. The total says how many cells it counts.
  - `p90` needs 10 values, `p95` 20 and `p99` 100. With fewer, the total shows "—".
- **`scale`**: colors number cells by their value: `shade`, `bar` or `diverge`. See [Color scales](css.md#color-scales).
- **`range`**: the values the scale runs between, such as `[1, 5]` for a rating. Without it, it runs from the column's lowest to its highest.
- **`convert`**: adds the amounts in one currency. See [Currency conversion](#currency-conversion).

Computed, nested and converted columns aren't in the data file. `arbitrary-ui add-fields` writes a copy that has them ([cli.md](cli.md#a-copy-with-columns-added-or-left-out)).

#### Formulas

```json
{
	"$": {
		"compute": {
			"total": "price * qty",
			"late": "deliveredAt - placedAt > 3d",
			"refunds": "count(lines[refund])",
			"lines total": "sum(lines[].(price * qty))"
		}
	}
}
```

**Formulas** in a table's toolbar suggests fields and functions as you type, and **Save view** writes the result here.

- **Fields** go by their name, or in backticks when it has spaces: `` `Unit price` * qty ``. A formula can read the columns computed before it.
- **Lists** take `[ ]`: `sum(lines[].total)` adds up every line. A condition inside keeps some of them: `count(tags[@ == 'gift'])`, where `@` is the list's item. `row` is the table's item.
- **Dates** subtract to a duration, which compares with `3d`, `12h` or `30m`, or with a column that [counts time](#units-in-a-formula).
- **`today()` and `now()`** are when you open the file. An exported page keeps the day of the export, and says so.
- **An empty cell gives an empty result.** `firstOf(discount, 0)` takes 0 instead.
- **Text from a template**: `fill('{name}, {city}', row)`.
- **A field of mixed kinds**: `kindOf(content) == 'list' ? join(content[].text) : content`. The kinds are `text`, `number`, `boolean`, `day`, `moment`, `duration`, `money`, `list`, `record` and `empty`. It gives the type the cell has, so digits in a text column are `text`, and so are versions and IP addresses ([below](#types-in-a-formula)).
- **A field that is `null` or absent** is `empty` in both cases. `has(row, 'skipped')` is true only when the item has the field.
- **A field nothing in the data has** is taken for a mistake: `sum(lines[].prce)` gives nothing, and the page says which field isn't there. To use one that may come later, ask for it first: `sum(lines[].(has(@, 'discount') ? discount : 0))`.

`arbitrary-ui expr` tries a formula on a file and lists the items it fails for.

##### Types in a formula

A formula reads a value as the type its cell shows, found by itself or forced with `format`:

- **Durations, amounts and percentages written as text count as what they are.** `PT45M`, `1:05:00`, `9%`, `1,234.50`, `$9.50` and a `price` of `"9.50"` add, subtract and compare. Functions of text still read them as written: `split(runtime, ':')`.
- **A cell that shows a date is that date**, however the file writes it: `20240105` or `1704412800` under a name such as `order_date`, `2024年1月5日`, a time in its `sourceZone`, in a nested list too. `year(order_date)` and `today() - order_date` work, and `kindOf` gives `day` or `moment`.
  - Beside other numbers, such a number stays the number it is: `floor(order_date / 10000)` gives 2024, and microseconds less microseconds are microseconds. Two days written in digits subtract to a duration (`20240301` less `20240228` is 2 days), and so do Unix seconds or milliseconds.
  - **A number beside a Unix time, or beside the length between two, counts as the file does.** With times in seconds, `end - start > 600` is 10 minutes, `(end - start) / 60` is a plain number of minutes, and `rows / (end - start)` is rows per second. Between two days it counts days: `shipped - ordered > 10`. Beside any other length, write the unit: `> 10m`.
  - **0 fits every length**: `end > 0 ? end - start : 0`.
  - A month or a week alone (`2024-03`) is its first day beside a day, as it sorts: `month >= '2024-03-01'` keeps March. Functions of text and `+` still read it as written.
- **Each cell counts as what it is.** In a column of times, a 0 for "never" fails in its own row, and the others work. `8%` in a column of numbers stays a percentage, and so does what a formula makes of it.
- **A cell that can't tell by itself follows the others.** `950.00` counts as an amount where most of the column's texts are like `1,234.50`. `1:30:00` counts as a duration where half of the cells are durations, and `1998` as a year among dates. Digits with a zero before them, such as `020`, are never amounts.
- **A total, a chart and an axis need one kind.** They take the one most cells have, and say how many cells they left out.
- **A percentage written as text counts 20 for `20%`.** `price * tax` fails, and the message gives `price * (tax / 100)`. A formula that divides by 100 runs: `price * (100 - tax) / 100`.
- **Text joins with `+`, digits too.** `area + zip` gives `02001100`. For digits that are numbers, set `"format": "number"` on both columns: `"9.50" + "10.50"` is then 20. `"format": "text"` does the opposite, for numbers.
- **`<`, `>`, `min` and `max`** go by the order the column sorts in. They read the file: where `values` names the values, they go by the values, not by the names.
- **`==` goes by the value**: `PT60M` equals `PT1H`, and a moment equals itself in another time zone. `2001:0DB8::2` equals `2001:db8::2`. Text that is no amount has to match as written, so `0012345` isn't `12345`. IDs of any length compare by every digit.
- **Text such as `6,420` fails**, as it could be 6420 or 6.420, and `format` doesn't say which. The message gives the `replace()` for either.
- **A duration in months or years**, such as `P1M`, compares only with another: a month has no fixed length.

##### What a formula's column keeps

A formula's column shows its numbers and dates as the columns it reads do. An option set on the formula's own column wins. A formula that only picks a value of one column, such as `max(price, price)`, shows as that column.

| Option       | Kept in                                                                                   | Where two columns differ                                   |
| ------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `multiplier` | everything but a ratio of two amounts                                                     | [both are converted](#cents-and-other-scales-in-a-formula) |
| `sourceUnit` | sums, differences, rounding, `abs`, `min`, `max`, `%`, times or divided by a plain number | the result is in the [finer unit](#units-in-a-formula)     |
| `decimals`   | sums, differences, `abs`, `min`, `max`, times or divided by a number without them         | the higher number wins                                     |
| `dateFormat` | a date worked out from dates, such as `max(start, end)` or `start + 7d`                   | the more detailed wins: `month`, `date`, `datetime`, `iso` |

A sum of a column with the option and one without it shows with its whole date.

A written number that steps between two units may be a conversion you made by hand. Then the result keeps no `sourceUnit` or `decimals`, so `wait / 1000` shows as written. Such a number is:

- for a time, a step such as 60, 1000 or 3600
- for a percentage, 100 or 10000
- for bytes and bitrates, 1000, 1024 or a power of them

A span of time divided by a column with a unit, such as `(end - start) / wait`, is a plain number.

##### Cents and other scales in a formula

A `multiplier` and a name such as `total_cents` both say how much one written number stands for. A formula treats them alike:

- **A number you write counts as the file does.** `total_cents > 1500` is true for 1999, and `max(total_cents, 1000)` takes at least 10.00.
  - Added or subtracted, too: `total_cents + 5` adds five cents, `price + 5` adds 5 in the price's currency, and `total_cents * 0.029 + 30` adds a fee of 30 cents. To add whole euros to cents, make them whole first: `total_cents / 100 + 5`.
  - It fails beside a sum of two scales, as in `total_cents + shipping_fee + 5`: nothing says which of them the 5 counts like.
- **Two columns with different scales are converted first.** `total_cents + shipping_fee` with 1999 and 5 gives 24.99. So do comparisons, `min`, `max`, `? :` and a ratio.
- **Dividing by the scale makes the number whole**, in one step or in several: `total_cents / 100`, `cost_micros / 1000 / 1000`, `round(total_cents / 10) / 10`.
- **Multiplying a whole amount by the scale's inverse counts it in cents**, beside cents: `total_cents == price * 100`.
- **A hundred that belongs to a percentage scales nothing**: `total_cents * share_percent / 100` and `total_cents * 21 / 100` are shares.
- **Any other amount divided by a written ten, hundred or thousand is a plain number**, without a currency: `total_cents * 1.21 / 100` or `spend_cents / views * 1000 / 100`. It may be whole or not, and the formula doesn't say. To keep the currency, make the amount whole first: `total_cents / 100 * 1.21`.
- **A column without a unit beside money fails**, as in `total_cents + qty`. If it is money, set its `currency`.
  - A price per piece fails too, as in `total_cents + 30 * qty`: `qty` may be a count or an amount. Write `(total_cents / qty + 30) * qty`. The message suggests it with your names, where it gives the same sum.
- **Digits are kept and rounded only when shown.** Three fees of 0.335 add up to 1.005, not to three times 0.34.

A copy with added columns holds whole amounts, with their currency where the item has one.

##### Units in a formula

A formula converts units of time, weight, length, area, volume, speed, frequency and temperature, bitrates and percentages, where the whole column states its unit:

- **Two columns**: `wait + pause` with 4000 ms and 2 s gives 6 s, and so does `PT4S` with 2 s. So do comparisons, `min`, `max`, `avg`, `%` and `? :`.
- **A written time**: `wait > 2s`, `wait in [4s, 9s]`.
- **Dates**: `end - start > wait`, `start + wait`.

The result counts in the smaller unit, milliseconds here, and in a metric one where metric meets imperial: `box_kg + bag_lb` is in kilograms. Set `sourceUnit` on the formula's column to get another: with `"s"`, its value is 6.

A column states its unit by `sourceUnit`, `"format": "bytes"` or its name, such as `durationMs`, `weightKg` or `Wait (ms)`. A field beside each number can state it too, as `unit` does beside `value`. Where those units convert, the formula counts in one of them, picked the same way: with 4 ms and 2 s, `value * 2` gives 8 ms and 4 s. A column or a written number without a unit is taken as written, so `wait + 500` adds 500.

Units that don't convert fail, and the message names both: a time and a size. Temperatures in °C, °F and K compare, average and subtract, but a sum of two scales fails. So does a column with a `multiplier` beside another unit.

> [!WARNING]
> `*` and `/` never convert units: `wait / pause` divides 4000 by 2. After `*` or `/` by a column, a sum adds the numbers as written too, as in `retries * wait + pause`. Convert one side yourself: `retries * wait / 1000 + pause`. Where a product of a column named for its unit, such as `durationMs * 2`, meets another unit, a note says that it counts as a plain number.

### Layout (`view`)

`view` lays out a list or object another way:

- **`auto`, `table`, `list`, `object`, `chips`**: the basic layouts. `auto` is the guess.
- **`json`** and **`code`**: the part as JSON, or as written in the file with its comments.
- **`sparkline`**: a list of numbers as a small line, with its last value.
- **`pivot`**: `{ "a": {…}, "b": {…} }` as a column for each of `a` and `b`, with differences marked. Translations and settings per environment show so by themselves.
  - **`sourceLanguage`**: for translations, the language the others are checked against ([comparison-rules.md](comparison-rules.md#translation-files)).
- **`diff`**: an object of two lists as one table of what was added, removed and changed, or of two texts side by side. See [Comparison rules](comparison-rules.md).
- **`graph`**: a table's items as links between two columns: `{ "view": "graph", "from": "origin", "to": "destination" }`.
- **`tiles`**: a list as pictures or icons. See [below](#tiles).
- **`gallery`**: thumbnails of items that each hold an image, above their table.
- **`playlist`** and **`frames`**: for [sound](../packages/music/README.md) and [animated images](../packages/images/README.md).

#### Tiles

```json
{
	"$": { "view": "tiles", "title": "path", "badge": "state" },
	"type": { "icons": { "folder": "folder", "json": "file-json" } },
	"state": {
		"hidden": true,
		"icons": { "gone": "alert" },
		"values": { "gone": "Not there" }
	}
}
```

Each tile is named by its `title` field. It shows the item's image, else the icon `icons` gives for a value.

- **`icons`**, on a column: an icon per value: `folder`, `file`, `file-text`, `file-json`, `file-code`, `table`, `image`, `music`, `video`, `archive`, `book-open`, `file-plus`, `folder-plus`, `clipboard`, `settings`, `sparkles`, `alert` or `lock`.
- **`badge`**, on the list: the field that marks a tile with a small icon, where the item has a value in it.
- **`tileSize`**, on the list: `small`, `medium` (unset) or `large`.

### Charts

Set these on the table.

- **`groupBy`**: the column to group the table by. The next four need it.
- **`chart`**: `bar`, `column` (vertical bars), `line` (over dates), `pie`, `treemap` or `boxPlot`. A `treemap` also works with `tree` instead of `groupBy`, sized by the column you total.
- **`measure`**: the number column the chart adds up per group. Without it, the chart counts items. For one of several currencies: `{ "column": "amount", "currency": "EUR" }`. For one of several units that fields beside the numbers state: `{ "column": "weight", "unit": "kg" }`.
- **`split`**: a column to stack each bar by, with 2 to 12 different values.
- **`period`**: what a group of dates spans: `day`, `week`, `month`, `quarter`, `year`, or `exact` for each date apart. Without it, it is picked to fit the data.

  ```json
  {
  	"$.orders": {
  		"groupBy": "date",
  		"period": "quarter",
  		"chart": "column",
  		"measure": "amount"
  	}
  }
  ```

- **`weekHours`**: a date column, as a heatmap of weekdays and hours. A time written with an offset counts at the hour written, not at the reader's.
- **`scatter`**: a dot per item: `{ "x": "area", "y": "price", "color": "city" }`. `x` is a column of numbers or dates, and `y` of numbers.
  - **`quadrants`** names the four quarters, in this order: top right, top left, bottom left, bottom right. Dots are named by the table's `title`.
  - **`split`** moves the middle of an axis: `{ "x": "useful", "y": "cool", "quadrants": true, "split": { "x": 3 } }`.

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

A note says what the data can't, such as "Corrected by hand on 3 Nov". It shows as a small mark in the cell, with its text on hover, also on an exported page.

To add one, right-click a value and pick **This value…** or **This item…** beside **Note**. **Save view** writes it on the list, under the item's key:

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

The key is the value of the field that is different in every item, such as an ID. A table without such a field takes no notes.

## Currency conversion

A total of amounts in different currencies means nothing. `convert` adds a column in one currency beside the original, such as `amount_EUR`, which you can total, sort and chart. An `aggregate` on the original moves to it.

```json
{
	"amount": {
		"convert": { "to": "EUR", "rates": { "CZK": 0.04, "USD": 0.92 } }
	},
	"price": {
		"convert": { "to": "EUR", "rate": "czkPerEur", "divide": true }
	}
}
```

- **`rates`**: how many units of `to` one unit of each currency is. The item's currency field picks the rate, or the currency written beside the amount. Amounts written with `$` need the column's `currency`: the sign doesn't say which dollar it is, and a warning says so.
- **`rate`**: the field on each item that holds its rate. The amount is multiplied by it. Set `"divide": true` when the rate says how many units make one `to`: the data doesn't say which it is, and the wrong choice gives wrong amounts.
- **What is converted is the amount the cell shows.** The 1250 of `total_cents` is $12.50, so `total_cents_EUR` holds euros: 11.25.
- **An item without a rate** is left out of the total, which says how many are.

## Options for a whole folder

An `aui.json` applies to every data file in its folder, also where a markdown file embeds it, but not in the folders inside it. It takes the same keys and options. A data file's own aui file wins over it, option by option.

**Save view** writes to the data file's own aui file, not to the folder's. Only an option that came from a [`files` entry](#options-for-some-files-only) goes back there.

### Options for some files only

A `files` list in the `"$"` of the folder's `aui.json` gives options to some files. Each entry is written as an aui file is, and `match` in its own `"$"` names its files. It keeps one view for an export that comes under a new name every month:

```json
{
	"$": {
		"files": [
			{
				"$": {
					"match": "statement-*.csv",
					"sort": [{ "by": "date", "dir": "desc" }]
				},
				"category": { "label": "Category" }
			}
		]
	},
	"amount": { "format": "money", "currency": "EUR" }
}
```

- **`match`** is a file name or a list of them. `*` stands for any characters and `?` for one. Letter case doesn't count.
- **An entry wins over the rest of the file**, and a later entry over an earlier one.
- **`schema`** names a JSON Schema for the files the entry matches ([json-schema.md](json-schema.md#one-schema-for-many-files)). It also works in the `"$"` of the aui file itself.

### Two files that share a column

Two CSV files or logs compared show as one table, so both files' options meet in each column.

- **What a number means** (a currency, a conversion, a unit, a multiplier, a clock, a time zone) applies only when both files agree. Else neither applies, and a note names both files. So a dollar amount never shows as euros.
- **`format`, `separator` and `values`** apply where the files don't contradict each other.
- **`mask`** covers both files, whichever sets it. Where two aui files mask a field differently, it is hidden whole, a folder's `aui.json` and the comparison's own among them. A mask works this way in every comparison.
- **Any other option** comes from the first file that sets it.

Except for masks, the comparison's own aui file wins over both files' ([comparison-rules.md](comparison-rules.md#where-the-rules-go)).

## Labels in other languages

A `label`, and each text under `values`, can hold a text per language:

```json
{
	"amount": { "label": { "en": "Amount", "cs": "Částka" } },
	"status": {
		"values": { "paid": { "en": "Paid", "cs": "zaplaceno" } }
	},
	"orderNumber": { "label": "Order no." }
}
```

The reader's own language wins: `cs-CZ`, then `cs`. Next comes a text without a language, then English. With none of these, the key shows. In VS Code, the language is VS Code's own.
