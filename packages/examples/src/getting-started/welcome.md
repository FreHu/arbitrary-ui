# Welcome to Arbitrary UI

Give it any data, and Arbitrary UI makes the interface nobody built for it: tables, charts, formatted numbers and dates. Export it as one page, and anyone can open it. Nothing to set up, no code to write.

This page is a file too: a markdown file, its text written as text and its data in code blocks, each drawn as the file it holds would be.

## What's on the screen

- **The page in the middle is the Preview.** **Structure**, beside **Preview** at the top, switches it to the shape of the data: every field, what kind of value it holds and where it sits.
- **The rail of icons on the left** opens a panel beside the page:
  - **Files** (Alt+1): your files, and these examples.
  - **Editor** (Alt+2): the text. Its **Data** tab holds the data itself. The tab named after the aui file (`welcome.aui.json` here) holds its options, and **CSS** and **Schema** the other files that shape it.
  - **Outline** (Alt+3): this page's headings, or a data file's fields as written.
- **Export**, at the top, saves what you see as one page that opens in any browser.

## What it reads

- **Data**: JSON (JSONC, JSON5, GeoJSON, HAR and Jupyter notebooks too), YAML, TOML, XML (RSS, Atom, RESX and XLIFF too).
- **Tables**: CSV, TSV, Excel workbooks, Parquet.
- **Logs**: JSON Lines (NDJSON, CLEF), logfmt, web server access logs, syslog.
- **Test results**: JUnit, TRX, JTL, CTRF, and the JSON of Jest and Vitest.
- **Markdown**: its tables become tables, and a code block of data shows as that data, as on this page.
- **Media**: images, sound with its LRC lyrics, video.
- **Documents**: PDF.

## Your data stays with you

There is no server. Files you open are read and saved by your browser, on your own disk. Nothing is uploaded, and the page's Content Security Policy blocks it from posting your data to any other site.

## Getting started

- **Paste or type data** in the Editor's **Data** tab (Alt+2). The page follows as you type.
- **Open files** from **Files** (Alt+1). Any browser shows them; in Chrome or Edge on a computer they stay listed between visits, a whole folder opens too, and Ctrl+S saves your edits back to the file.
- **Pick several files together**, or drop them on the page. They are compared side by side, differences marked.
- **Arrange it** with clicks: sort, hide or move columns, group, draw a chart. **Save view** keeps the layout in the aui file beside the data, `name.aui.json`, so it opens that way next time; one setting saves every change as you make it. The Editor's tab named after that file shows it, to read or write by hand.
- **Install it**: the install button in the address bar of Chrome or Edge, Add to Home Screen on Android, Share › Add to Home Screen on an iPhone. It gets its own window or icon. Offline, the app works either way, after your first visit.

## Values read by their names

The block below is one order as an online shop might store it, every value a plain string or number. Nobody said what any of them is. The page reads it from the names: `placedAt` is a date, `total` an amount in the `currency` beside it, `deliveryTime` a duration, `brandColor` a color, `tags` a few labels.

```json #order
{
	"orderNumber": "ORD-202600042",
	"status": "shipped",
	"placedAt": "2026-03-05T14:30:00Z",
	"total": 1249.9,
	"currency": "CZK",
	"weightKg": 2.4,
	"deliveryTime": "P2DT4H",
	"country": "CZ",
	"website": "example.com",
	"phone": "+420 777 123 456",
	"tags": ["gift", "express"],
	"brandColor": "#0ea5e9"
}
```

Hover a name for the field as the data writes it; the icon before it says what kind of value it holds.

## When the names don't say

Names only go so far. These are a night's jobs as a scheduler logs them. `duration` is 5400, but 5400 what: seconds, milliseconds? `startedAt` names no time zone. `cpuPercent` at 0.42 could be 42% or under half a percent. The page doesn't guess: it shows each as written and puts a question mark beside its column's name. Hover it for what is missing.

```json #jobs
[
	{
		"job": "backup",
		"startedAt": "2026-03-05 02:00:00",
		"duration": 5400,
		"cpuPercent": 0.42
	},
	{
		"job": "reindex",
		"startedAt": "2026-03-05 02:30:00",
		"duration": 1260,
		"cpuPercent": 0.87
	},
	{
		"job": "report",
		"startedAt": "2026-03-05 03:15:00",
		"duration": 95,
		"cpuPercent": 0.08
	},
	{
		"job": "cleanup",
		"startedAt": "2026-03-05 04:00:00",
		"duration": 30,
		"cpuPercent": 0.03
	}
]
```

Say it once and it stays said. The same jobs again, with three options for what the data leaves out: the durations are seconds, the times were written in Prague, the percentages are fractions of one.

```json #jobs-with-units
[
	{
		"job": "backup",
		"startedAt": "2026-03-05 02:00:00",
		"duration": 5400,
		"cpuPercent": 0.42
	},
	{
		"job": "reindex",
		"startedAt": "2026-03-05 02:30:00",
		"duration": 1260,
		"cpuPercent": 0.87
	},
	{
		"job": "report",
		"startedAt": "2026-03-05 03:15:00",
		"duration": 95,
		"cpuPercent": 0.08
	},
	{
		"job": "cleanup",
		"startedAt": "2026-03-05 04:00:00",
		"duration": 30,
		"cpuPercent": 0.03
	}
]
```

Options like these, for what the data can't say, are the ones written by hand; the Editor's tab named after this page's aui file shows them (Alt+2).

## Tables

A list of objects that share their fields is a table. Click a heading to sort, click it again to reverse. Right-click one for its menu: filter, group, totals, color scales, pinning. The magnifier above the table searches every column.

```json #orders
[
	{
		"orderNumber": "ORD-202600001",
		"customer": "Ann Berg",
		"city": "Vienna",
		"status": "cancelled",
		"amount": 1830.91,
		"currency": "EUR",
		"createdAt": "2026-01-15T20:52:28.608Z"
	},
	{
		"orderNumber": "ORD-202600002",
		"customer": "Jan Horvat",
		"city": "Vienna",
		"status": "shipped",
		"amount": 915.17,
		"currency": "CZK",
		"createdAt": "2026-08-07T08:20:20.809Z"
	},
	{
		"orderNumber": "ORD-202600003",
		"customer": "Bob Silva",
		"city": "Brno",
		"status": "shipped",
		"amount": 1403.02,
		"currency": "USD",
		"createdAt": "2026-04-11T06:31:08.263Z"
	},
	{
		"orderNumber": "ORD-202600004",
		"customer": "Jan Novak",
		"city": "Brno",
		"status": "shipped",
		"amount": 32.5,
		"currency": "CZK",
		"createdAt": "2026-08-05T09:24:34.186Z"
	},
	{
		"orderNumber": "ORD-202600005",
		"customer": "Dan Berg",
		"city": "Prague",
		"status": "paid",
		"amount": 244.55,
		"currency": "EUR",
		"createdAt": "2026-07-19T06:32:30.362Z"
	},
	{
		"orderNumber": "ORD-202600006",
		"customer": "Ann Silva",
		"city": "Vienna",
		"status": "delivered",
		"amount": 587,
		"currency": "EUR",
		"createdAt": "2026-03-13T00:52:58.594Z"
	}
]
```

In the data, `amount` is only a number: 1830.91, nothing more. The page looked around it, found a field named `currency` in the same order, and wrote each amount in that currency: €1,830.91 beside CZK 915.17. Most software stops at the number. Sorting by amount groups the orders by currency first, as euros and crowns don't compare.

## CSV, pasted

What a spreadsheet copies is CSV, and it reads the same. A few products, as one would copy them:

```csv #products
product,units,revenue
Desk lamp,42,1260.00
Notebook,310,1550.00
Headphones,18,1440.00
Water bottle,96,1152.00
```

## Try this next

- Pick an example in **Files** (Alt+1): each shows what the page makes of a different shape of data.
- Open a file of your own and arrange it: what you save opens the same way next time.
- Open the **Editor** (Alt+2) and edit this page's text: the page follows.
