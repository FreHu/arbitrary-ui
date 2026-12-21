# Web app

The web app runs in your browser at [ui.arbitrary.one/app](https://ui.arbitrary.one/app). It reads your files on your machine: nothing is uploaded.

## What it adds

- **Your files on its home page**: **Open folder**, **Open files…**, or drop a file or a folder anywhere on the page. Paste data with Ctrl+V.
- **Folders** open and stay listed between visits in Chrome and Edge on a computer, and Ctrl+S saves your changes back to the file.
- **Install it** from the browser's address bar, or Add to Home Screen on a phone: it gets its own window and works offline.
- **Save view** writes what you arranged into the aui file beside your file, so it opens that way next time.
- **Export**: one page that opens offline, a PDF, the data and settings zipped, a copy with the columns you added, or a JSON Schema.

## Try it

The orders below are a block of this page. Right-click the **Status** heading and group by it: this example updates its in-browser aui file right away (shown in the editor tab, with **Reset to original** to undo it). On your own files, **Save view** writes that change to disk. **Export > A page** saves this page as one file that opens with no connection.

```json #orders
[
	{
		"id": 100000,
		"orderNumber": "ORD-202600001",
		"customer": "Ann Berg",
		"city": "Vienna",
		"status": "cancelled",
		"items": 1,
		"amount": 1830.91,
		"currency": "EUR",
		"createdAt": "2026-01-15T20:52:28.608Z",
		"express": true
	},
	{
		"id": 100001,
		"orderNumber": "ORD-202600002",
		"customer": "Jan Horvat",
		"city": "Vienna",
		"status": "shipped",
		"items": 3,
		"amount": 915.17,
		"currency": "EUR",
		"createdAt": "2026-08-07T08:20:20.809Z",
		"express": false
	},
	{
		"id": 100002,
		"orderNumber": "ORD-202600003",
		"customer": "Bob Silva",
		"city": "Brno",
		"status": "shipped",
		"items": 1,
		"amount": 1403.02,
		"currency": "EUR",
		"createdAt": "2026-04-11T06:31:08.263Z",
		"express": true
	},
	{
		"id": 100003,
		"orderNumber": "ORD-202600004",
		"customer": "Jan Novak",
		"city": "Brno",
		"status": "shipped",
		"items": 1,
		"amount": 32.5,
		"currency": "EUR",
		"createdAt": "2026-08-05T09:24:34.186Z",
		"express": true
	},
	{
		"id": 100004,
		"orderNumber": "ORD-202600005",
		"customer": "Dan Berg",
		"city": "Prague",
		"status": "paid",
		"items": 2,
		"amount": 244.55,
		"currency": "EUR",
		"createdAt": "2026-07-19T06:32:30.362Z",
		"express": false
	},
	{
		"id": 100005,
		"orderNumber": "ORD-202600006",
		"customer": "Ann Silva",
		"city": "Vienna",
		"status": "delivered",
		"items": 9,
		"amount": 587,
		"currency": "EUR",
		"createdAt": "2026-03-13T00:52:58.594Z",
		"express": false
	},
	{
		"id": 100006,
		"orderNumber": "ORD-202600007",
		"customer": "Cleo Smith",
		"city": "Prague",
		"status": "shipped",
		"items": 1,
		"amount": 0.01,
		"currency": "EUR",
		"createdAt": "2026-08-01T19:28:12.441Z",
		"express": true
	},
	{
		"id": 100007,
		"orderNumber": "ORD-202600008",
		"customer": "Cleo Kowalski",
		"city": "Bratislava",
		"status": "delivered",
		"items": 2,
		"amount": 1018.78,
		"currency": "EUR",
		"createdAt": "2026-05-22T00:19:37.441Z",
		"express": false
	}
]
```

Then open a file of your own: drop it anywhere on this page.

## More

What the web app adds, in full: [docs/web-app.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/web-app.md).
