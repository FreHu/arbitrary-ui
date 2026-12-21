# Labels in your language

Headings and values can read in your language. You write each wording once per language in the aui file, and the page picks the one for the language in **Settings** (at the bottom of the rail) › **Language and formats** › **Language**.

```json #orders
[
	{
		"orderNumber": "ORD-202600001",
		"status": "cancelled",
		"amount": 1830.91,
		"currency": "EUR",
		"createdAt": "2026-01-15T20:52:28.608Z"
	},
	{
		"orderNumber": "ORD-202600002",
		"status": "shipped",
		"amount": 915.17,
		"currency": "CZK",
		"createdAt": "2026-08-07T08:20:20.809Z"
	},
	{
		"orderNumber": "ORD-202600003",
		"status": "shipped",
		"amount": 1403.02,
		"currency": "USD",
		"createdAt": "2026-04-11T06:31:08.263Z"
	},
	{
		"orderNumber": "ORD-202600004",
		"status": "shipped",
		"amount": 32.5,
		"currency": "CZK",
		"createdAt": "2026-08-05T09:24:34.186Z"
	},
	{
		"orderNumber": "ORD-202600005",
		"status": "paid",
		"amount": 244.55,
		"currency": "EUR",
		"createdAt": "2026-07-19T06:32:30.362Z"
	},
	{
		"orderNumber": "ORD-202600006",
		"status": "delivered",
		"amount": 587,
		"currency": "EUR",
		"createdAt": "2026-03-13T00:52:58.594Z"
	}
]
```

Switch **Language** to čeština or slovenčina: the table's headings and its status values change, and the data doesn't. The aui file holds the wordings as:

```json #labels
{
	"orderNumber": {
		"label": {
			"en": "Order",
			"cs": "Objednávka",
			"sk": "Objednávka",
			"uk": "Замовлення"
		}
	},
	"status": {
		"label": {
			"en": "Status",
			"cs": "Stav",
			"sk": "Stav",
			"uk": "Статус"
		},
		"values": {
			"paid": {
				"cs": "zaplaceno",
				"sk": "zaplatené",
				"uk": "оплачено"
			},
			"shipped": {
				"cs": "odesláno",
				"sk": "odoslané",
				"uk": "відправлено"
			},
			"delivered": {
				"cs": "doručeno",
				"sk": "doručené",
				"uk": "доставлено"
			},
			"cancelled": {
				"cs": "zrušeno",
				"sk": "zrušené",
				"uk": "скасовано"
			}
		}
	},
	"amount": {
		"label": {
			"en": "Amount",
			"cs": "Částka",
			"sk": "Suma",
			"uk": "Сума"
		}
	},
	"createdAt": {
		"label": {
			"en": "Placed",
			"cs": "Objednáno",
			"sk": "Objednané",
			"uk": "Замовлено"
		}
	}
}
```

The closest language wins: `cs-CZ`, then `cs`, then English. A field without your language reads in English.

Every example here is worded this way, so switching the language translates them all.
