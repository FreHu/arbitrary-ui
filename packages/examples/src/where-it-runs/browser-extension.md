# Browser extension

The browser extension shows the data a website loads as a page, in the side panel or a DevTools tab. It works in Chromium browsers.

## What it adds

- **The data a page loads**, listed: an admin page that fetches its grid from an API becomes a table to sort and filter.
- **No site at install.** It reads a tab only after you click its button there, or turn it on for a site.
- **What a page says about itself** without showing it: its title and description, its JSON-LD, the data a server-rendered page writes into its HTML.
- **A part of the page** you pick, read as a table.
- **Open in app** hands the data to the web app.

## Getting it

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal).

## Try it

The response below is what an admin page's API call might send, and what the side panel shows for it.

```json #response
{
	"data": [
		{
			"orderNumber": "ORD-202600001",
			"customer": "Ann Berg",
			"status": "cancelled",
			"amount": 1830.91,
			"currency": "EUR"
		},
		{
			"orderNumber": "ORD-202600002",
			"customer": "Jan Horvat",
			"status": "shipped",
			"amount": 915.17,
			"currency": "EUR"
		},
		{
			"orderNumber": "ORD-202600003",
			"customer": "Bob Silva",
			"status": "shipped",
			"amount": 1403.02,
			"currency": "EUR"
		},
		{
			"orderNumber": "ORD-202600004",
			"customer": "Jan Novak",
			"status": "shipped",
			"amount": 32.5,
			"currency": "EUR"
		},
		{
			"orderNumber": "ORD-202600005",
			"customer": "Dan Berg",
			"status": "paid",
			"amount": 244.55,
			"currency": "EUR"
		}
	],
	"page": 1,
	"total": 5
}
```

A shop's product page writes this JSON-LD for search engines, and shows none of it. The extension lists it under **Page**.

```json #about-the-page
{
	"@context": "https://schema.org",
	"@type": "Product",
	"name": "Desk lamp",
	"sku": "LAMP-01",
	"brand": "Northlight",
	"offers": {
		"@type": "Offer",
		"price": 29.9,
		"priceCurrency": "EUR"
	}
}
```

## More

What it reads, and when: [docs/browser-extension.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/browser-extension.md).
