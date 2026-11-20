# Welcome to Arbitrary UI

Arbitrary UI turns data into a page you can read: tables, formatted numbers and dates, charts. Open a file, drop one on the page or paste its text, and it lays itself out. Nothing to set up, no code to write.

This page is a file too: a markdown file, its text written as text and its data in code blocks, each drawn as the file it holds would be. The text behind it is under this page; the two pane pickers at the top right put it beside the page or instead of it.

## What it reads

- **JSON** and JSONC, **YAML**, **CSV** and TSV, XML.
- **Logs**: JSON lines, logfmt, web server access logs, syslog.
- **Markdown**: its tables become tables, and JSON, CSV or YAML in a code block shows as its data, as on this page.

## Your data stays with you

There is no server. Files you open are read and saved by your browser, on your own disk. Nothing is uploaded, and the page is not allowed to send anything anywhere.

## Getting started

- **Paste or type data** in the Data tab. The page follows as you type.
- **Open files** from the sidebar. Any browser shows them; in Chrome or Edge on a computer they stay listed between visits, a whole folder opens too, and Ctrl+S saves your edits back to the file.
- **Pick several files together**, or drop them on the page. They are compared side by side, differences marked.
- **Arrange it** with clicks: sort, hide or move columns, group, draw a chart. **Save to hints** keeps the layout in a file beside the data, `name.hints.json`, so it opens that way next time; one setting saves every change as you make it. The Hints tab shows that file, to read or write by hand.
- **Install it**: the install button in the address bar of Chrome or Edge, Add to Home Screen on Android, Share › Add to Home Screen on an iPhone. It gets its own window or icon, and works offline.

## Values read by their names

The block below is one order as an online shop might store it, every value a plain string or number. Nobody said what any of them is. The page reads it from the names: `placedAt` is a date, `total` an amount in the `currency` beside it, `deliveryTime` a duration, `brandColor` a colour, `tags` a few labels.

```json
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
  "tags": [
    "gift",
    "express"
  ],
  "brandColor": "#0ea5e9"
}
```

Hover a name for the field as the data writes it; the icon before it says what kind of value it holds.

## When the names don't say

Names only go so far. These are a night's jobs as a scheduler logs them. `duration` is 5400, but 5400 what: seconds, milliseconds? `startedAt` names no time zone. `cpuPercent` at 0.42 could be 42% or under half a percent. The page doesn't guess: it shows each as written and puts a question mark beside its column's name. Hover it for what is missing.

```json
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

Say it once and it stays said. The same jobs again, with three hints for what the data leaves out: the durations are seconds, the times were written in Prague, the percentages are fractions of one.

```json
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

Hints like these, for what the data can't say, are the ones written by hand; the Hints tab shows this page's.

## Tables

A list of objects that share their fields is a table. Click a heading to sort, click it again to reverse. Right-click one for its menu: filter, group, totals, colour scales, pinning. The magnifier above the table searches every column.

```json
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

## Charts

Sales by day. Grouped by channel, the revenue drawn as bars: arranged with the buttons above the chart and saved, so the hints beside this file hold the layout. Under the chart, each channel's line opens to its days.

```json
[
  {
    "date": "2025-11-03",
    "channel": "Store",
    "product": "Wireless Headphones",
    "revenue": 493.05
  },
  {
    "date": "2025-04-23",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 747.31
  },
  {
    "date": "2025-05-20",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 786.24
  },
  {
    "date": "2025-08-15",
    "channel": "Store",
    "product": "Wireless Headphones",
    "revenue": 167.83
  },
  {
    "date": "2026-02-19",
    "channel": "Online",
    "product": "Running Shoes",
    "revenue": 367.47
  },
  {
    "date": "2025-10-12",
    "channel": "Online",
    "product": "Mechanical Keyboard",
    "revenue": 706.87
  },
  {
    "date": "2025-12-13",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 152.1
  },
  {
    "date": "2026-06-10",
    "channel": "Online",
    "product": "Organic Coffee Beans",
    "revenue": 99.86
  },
  {
    "date": "2025-10-31",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 586.8
  },
  {
    "date": "2025-11-30",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 142.09
  },
  {
    "date": "2025-03-16",
    "channel": "Partner",
    "product": "Wireless Headphones",
    "revenue": 730.78
  },
  {
    "date": "2025-01-08",
    "channel": "Online",
    "product": "Desk Lamp",
    "revenue": 53.33
  },
  {
    "date": "2025-11-02",
    "channel": "Store",
    "product": "Organic Coffee Beans",
    "revenue": 113.77
  },
  {
    "date": "2025-08-06",
    "channel": "Online",
    "product": "Wireless Headphones",
    "revenue": 1005.04
  },
  {
    "date": "2026-01-01",
    "channel": "Online",
    "product": "Desk Lamp",
    "revenue": 89.33
  },
  {
    "date": "2025-01-23",
    "channel": "Store",
    "product": "Organic Coffee Beans",
    "revenue": 165.37
  }
]
```

## CSV, pasted

What a spreadsheet copies is CSV, and it reads the same. A few products, as one would copy them:

```csv
product,units,revenue
Desk lamp,42,1260.00
Notebook,310,1550.00
Headphones,18,1440.00
Water bottle,96,1152.00
```

## Try this next

- Pick an example in the sidebar: each shows what the page makes of a different shape of data.
- Open a file of your own and arrange it: what you save opens the same way next time.
- Show the text beside this page and edit it: the page follows.
