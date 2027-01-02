# Columns from formulas

The orders from **Shaping a table** again. The columns after the first few in each table are worked out by a formula from the item's fields. Nothing in the file holds these values. Click the mark before a computed column's name: its formula opens in a row under the column names. Change it, and the column follows as you type.

To add your own, right-click a column heading and open **New column**. It lists formulas to start from for what that column holds: a text's first word, a number rounded, a date's month. **Formulas** in the table's toolbar, or **Add a column with a formula…** in its **…** menu, starts with a blank formula. **Save view** writes them to the aui file as `compute`.

## Numbers and money

A formula reads a field by its name and works with it as a spreadsheet cell would. An amount beside its currency stays money, so the tax keeps its € or $. A formula can read the columns worked out before it: **VAT** reads **Subtotal**.

```json #money
[
	{
		"orderNumber": "ORD-5000",
		"placedAt": "2026-04-13T18:28:47.376Z",
		"status": "delivered",
		"customer": {
			"id": 7192,
			"name": "Ann Novak",
			"email": "ann.novak@example.com",
			"tier": "silver",
			"address": {
				"street": "25 Main St",
				"city": "Brno",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 387,
			"card": {
				"brand": "visa",
				"last4": "4531"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-13T18:28:47.376Z"
			},
			{
				"status": "paid",
				"at": "2026-04-15T06:28:47.376Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5001",
		"placedAt": "2026-05-25T05:19:18.928Z",
		"status": "refunded",
		"customer": {
			"id": 7655,
			"name": "Dan Smith",
			"email": "dan.smith@example.com",
			"tier": "gold",
			"address": {
				"street": "5 Main St",
				"city": "Brno",
				"country": "DE"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 1,
				"unitPrice": 34.99,
				"total": 34.99
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 209.97,
			"card": {
				"brand": "visa",
				"last4": "8735"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T05:19:18.928Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T17:19:18.928Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-28T05:19:18.928Z"
			},
			{
				"status": "delivered",
				"at": "2026-05-29T17:19:18.928Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5002",
		"placedAt": "2026-07-02T14:49:14.009Z",
		"status": "paid",
		"customer": {
			"id": 7683,
			"name": "Hugo Svoboda",
			"email": "hugo.svoboda@example.com",
			"tier": "bronze",
			"address": {
				"street": "4 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 2,
				"unitPrice": 129,
				"total": 258
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "USD",
			"amount": 582.97,
			"card": {
				"brand": "visa",
				"last4": "9953"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T14:49:14.009Z"
			},
			{
				"status": "paid",
				"at": "2026-07-04T02:49:14.009Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5003",
		"placedAt": "2026-04-30T06:08:49.506Z",
		"status": "shipped",
		"customer": {
			"id": 7134,
			"name": "Ann Smith",
			"email": "ann.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "63 Main St",
				"city": "Oslo",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 2,
				"unitPrice": 34.99,
				"total": 69.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 369.96,
			"card": {
				"brand": "visa",
				"last4": "8173"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-30T06:08:49.506Z"
			},
			{
				"status": "paid",
				"at": "2026-05-01T18:08:49.506Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-03T06:08:49.506Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5004",
		"placedAt": "2026-07-02T05:59:58.448Z",
		"status": "refunded",
		"customer": {
			"id": 7546,
			"name": "Jan Müller",
			"email": "jan.muller@example.com",
			"tier": "bronze",
			"address": {
				"street": "10 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "USD",
			"amount": 474.91,
			"card": {
				"brand": "visa",
				"last4": "6993"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T05:59:58.448Z"
			},
			{
				"status": "paid",
				"at": "2026-07-03T17:59:58.448Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5005",
		"placedAt": "2026-05-25T00:36:42.137Z",
		"status": "paid",
		"customer": {
			"id": 7054,
			"name": "Dan Berg",
			"email": "dan.berg@example.com",
			"tier": "bronze",
			"address": {
				"street": "53 Main St",
				"city": "Lisbon",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 3,
				"unitPrice": 149.99,
				"total": 449.97
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 1136.95,
			"card": {
				"brand": "mastercard",
				"last4": "4762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T00:36:42.137Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T12:36:42.137Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5006",
		"placedAt": "2026-06-01T19:34:35.511Z",
		"status": "shipped",
		"customer": {
			"id": 7235,
			"name": "Filip Smith",
			"email": "filip.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "45 Main St",
				"city": "Vienna",
				"country": "AT"
			}
		},
		"lineItems": [
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "EUR",
			"amount": 249.95,
			"card": {
				"brand": "mastercard",
				"last4": "7762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-06-01T19:34:35.511Z"
			},
			{
				"status": "paid",
				"at": "2026-06-03T07:34:35.511Z"
			},
			{
				"status": "shipped",
				"at": "2026-06-04T19:34:35.511Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5007",
		"placedAt": "2026-07-18T21:58:39.265Z",
		"status": "refunded",
		"customer": {
			"id": 7085,
			"name": "Eva Müller",
			"email": "eva.muller@example.com",
			"tier": "gold",
			"address": {
				"street": "77 Main St",
				"city": "Prague",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 1,
				"unitPrice": 129,
				"total": 129
			},
			{
				"sku": "MK-7001",
				"name": "Mechanical Keyboard",
				"quantity": 1,
				"unitPrice": 159.99,
				"total": 159.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 288.99,
			"card": {
				"brand": "mastercard",
				"last4": "2210"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-18T21:58:39.265Z"
			},
			{
				"status": "paid",
				"at": "2026-07-20T09:58:39.265Z"
			},
			{
				"status": "shipped",
				"at": "2026-07-21T21:58:39.265Z"
			},
			{
				"status": "delivered",
				"at": "2026-07-23T09:58:39.265Z"
			}
		],
		"notes": []
	}
]
```

## Lists inside each item

`[]` marks a list. `sum(lineItems[].total)` adds up every line's total, and a condition inside the brackets keeps only the lines it is true for: `lineItems[quantity > 1]`. `count`, `avg`, `min`, `max`, `first`, `last` and `join` work the same way.

```json #lists
[
	{
		"orderNumber": "ORD-5000",
		"placedAt": "2026-04-13T18:28:47.376Z",
		"status": "delivered",
		"customer": {
			"id": 7192,
			"name": "Ann Novak",
			"email": "ann.novak@example.com",
			"tier": "silver",
			"address": {
				"street": "25 Main St",
				"city": "Brno",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 387,
			"card": {
				"brand": "visa",
				"last4": "4531"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-13T18:28:47.376Z"
			},
			{
				"status": "paid",
				"at": "2026-04-15T06:28:47.376Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5001",
		"placedAt": "2026-05-25T05:19:18.928Z",
		"status": "refunded",
		"customer": {
			"id": 7655,
			"name": "Dan Smith",
			"email": "dan.smith@example.com",
			"tier": "gold",
			"address": {
				"street": "5 Main St",
				"city": "Brno",
				"country": "DE"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 1,
				"unitPrice": 34.99,
				"total": 34.99
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 209.97,
			"card": {
				"brand": "visa",
				"last4": "8735"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T05:19:18.928Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T17:19:18.928Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-28T05:19:18.928Z"
			},
			{
				"status": "delivered",
				"at": "2026-05-29T17:19:18.928Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5002",
		"placedAt": "2026-07-02T14:49:14.009Z",
		"status": "paid",
		"customer": {
			"id": 7683,
			"name": "Hugo Svoboda",
			"email": "hugo.svoboda@example.com",
			"tier": "bronze",
			"address": {
				"street": "4 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 2,
				"unitPrice": 129,
				"total": 258
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "USD",
			"amount": 582.97,
			"card": {
				"brand": "visa",
				"last4": "9953"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T14:49:14.009Z"
			},
			{
				"status": "paid",
				"at": "2026-07-04T02:49:14.009Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5003",
		"placedAt": "2026-04-30T06:08:49.506Z",
		"status": "shipped",
		"customer": {
			"id": 7134,
			"name": "Ann Smith",
			"email": "ann.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "63 Main St",
				"city": "Oslo",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 2,
				"unitPrice": 34.99,
				"total": 69.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 369.96,
			"card": {
				"brand": "visa",
				"last4": "8173"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-30T06:08:49.506Z"
			},
			{
				"status": "paid",
				"at": "2026-05-01T18:08:49.506Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-03T06:08:49.506Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5004",
		"placedAt": "2026-07-02T05:59:58.448Z",
		"status": "refunded",
		"customer": {
			"id": 7546,
			"name": "Jan Müller",
			"email": "jan.muller@example.com",
			"tier": "bronze",
			"address": {
				"street": "10 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "USD",
			"amount": 474.91,
			"card": {
				"brand": "visa",
				"last4": "6993"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T05:59:58.448Z"
			},
			{
				"status": "paid",
				"at": "2026-07-03T17:59:58.448Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5005",
		"placedAt": "2026-05-25T00:36:42.137Z",
		"status": "paid",
		"customer": {
			"id": 7054,
			"name": "Dan Berg",
			"email": "dan.berg@example.com",
			"tier": "bronze",
			"address": {
				"street": "53 Main St",
				"city": "Lisbon",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 3,
				"unitPrice": 149.99,
				"total": 449.97
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 1136.95,
			"card": {
				"brand": "mastercard",
				"last4": "4762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T00:36:42.137Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T12:36:42.137Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5006",
		"placedAt": "2026-06-01T19:34:35.511Z",
		"status": "shipped",
		"customer": {
			"id": 7235,
			"name": "Filip Smith",
			"email": "filip.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "45 Main St",
				"city": "Vienna",
				"country": "AT"
			}
		},
		"lineItems": [
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "EUR",
			"amount": 249.95,
			"card": {
				"brand": "mastercard",
				"last4": "7762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-06-01T19:34:35.511Z"
			},
			{
				"status": "paid",
				"at": "2026-06-03T07:34:35.511Z"
			},
			{
				"status": "shipped",
				"at": "2026-06-04T19:34:35.511Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5007",
		"placedAt": "2026-07-18T21:58:39.265Z",
		"status": "refunded",
		"customer": {
			"id": 7085,
			"name": "Eva Müller",
			"email": "eva.muller@example.com",
			"tier": "gold",
			"address": {
				"street": "77 Main St",
				"city": "Prague",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 1,
				"unitPrice": 129,
				"total": 129
			},
			{
				"sku": "MK-7001",
				"name": "Mechanical Keyboard",
				"quantity": 1,
				"unitPrice": 159.99,
				"total": 159.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 288.99,
			"card": {
				"brand": "mastercard",
				"last4": "2210"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-18T21:58:39.265Z"
			},
			{
				"status": "paid",
				"at": "2026-07-20T09:58:39.265Z"
			},
			{
				"status": "shipped",
				"at": "2026-07-21T21:58:39.265Z"
			},
			{
				"status": "delivered",
				"at": "2026-07-23T09:58:39.265Z"
			}
		],
		"notes": []
	}
]
```

## Dates and durations

Dates subtract to a duration, and a duration compares with one written as `3d`, `12h` or `30m`. `since(placedAt)` is the time since the order before it, in time order. `month()`, `year()` and `weekday()` take a date apart.

```json #dates
[
	{
		"orderNumber": "ORD-5000",
		"placedAt": "2026-04-13T18:28:47.376Z",
		"status": "delivered",
		"customer": {
			"id": 7192,
			"name": "Ann Novak",
			"email": "ann.novak@example.com",
			"tier": "silver",
			"address": {
				"street": "25 Main St",
				"city": "Brno",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 387,
			"card": {
				"brand": "visa",
				"last4": "4531"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-13T18:28:47.376Z"
			},
			{
				"status": "paid",
				"at": "2026-04-15T06:28:47.376Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5001",
		"placedAt": "2026-05-25T05:19:18.928Z",
		"status": "refunded",
		"customer": {
			"id": 7655,
			"name": "Dan Smith",
			"email": "dan.smith@example.com",
			"tier": "gold",
			"address": {
				"street": "5 Main St",
				"city": "Brno",
				"country": "DE"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 1,
				"unitPrice": 34.99,
				"total": 34.99
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 209.97,
			"card": {
				"brand": "visa",
				"last4": "8735"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T05:19:18.928Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T17:19:18.928Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-28T05:19:18.928Z"
			},
			{
				"status": "delivered",
				"at": "2026-05-29T17:19:18.928Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5002",
		"placedAt": "2026-07-02T14:49:14.009Z",
		"status": "paid",
		"customer": {
			"id": 7683,
			"name": "Hugo Svoboda",
			"email": "hugo.svoboda@example.com",
			"tier": "bronze",
			"address": {
				"street": "4 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 2,
				"unitPrice": 129,
				"total": 258
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "USD",
			"amount": 582.97,
			"card": {
				"brand": "visa",
				"last4": "9953"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T14:49:14.009Z"
			},
			{
				"status": "paid",
				"at": "2026-07-04T02:49:14.009Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5003",
		"placedAt": "2026-04-30T06:08:49.506Z",
		"status": "shipped",
		"customer": {
			"id": 7134,
			"name": "Ann Smith",
			"email": "ann.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "63 Main St",
				"city": "Oslo",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 2,
				"unitPrice": 34.99,
				"total": 69.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 369.96,
			"card": {
				"brand": "visa",
				"last4": "8173"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-30T06:08:49.506Z"
			},
			{
				"status": "paid",
				"at": "2026-05-01T18:08:49.506Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-03T06:08:49.506Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5004",
		"placedAt": "2026-07-02T05:59:58.448Z",
		"status": "refunded",
		"customer": {
			"id": 7546,
			"name": "Jan Müller",
			"email": "jan.muller@example.com",
			"tier": "bronze",
			"address": {
				"street": "10 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "USD",
			"amount": 474.91,
			"card": {
				"brand": "visa",
				"last4": "6993"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T05:59:58.448Z"
			},
			{
				"status": "paid",
				"at": "2026-07-03T17:59:58.448Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5005",
		"placedAt": "2026-05-25T00:36:42.137Z",
		"status": "paid",
		"customer": {
			"id": 7054,
			"name": "Dan Berg",
			"email": "dan.berg@example.com",
			"tier": "bronze",
			"address": {
				"street": "53 Main St",
				"city": "Lisbon",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 3,
				"unitPrice": 149.99,
				"total": 449.97
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 1136.95,
			"card": {
				"brand": "mastercard",
				"last4": "4762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T00:36:42.137Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T12:36:42.137Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5006",
		"placedAt": "2026-06-01T19:34:35.511Z",
		"status": "shipped",
		"customer": {
			"id": 7235,
			"name": "Filip Smith",
			"email": "filip.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "45 Main St",
				"city": "Vienna",
				"country": "AT"
			}
		},
		"lineItems": [
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "EUR",
			"amount": 249.95,
			"card": {
				"brand": "mastercard",
				"last4": "7762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-06-01T19:34:35.511Z"
			},
			{
				"status": "paid",
				"at": "2026-06-03T07:34:35.511Z"
			},
			{
				"status": "shipped",
				"at": "2026-06-04T19:34:35.511Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5007",
		"placedAt": "2026-07-18T21:58:39.265Z",
		"status": "refunded",
		"customer": {
			"id": 7085,
			"name": "Eva Müller",
			"email": "eva.muller@example.com",
			"tier": "gold",
			"address": {
				"street": "77 Main St",
				"city": "Prague",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 1,
				"unitPrice": 129,
				"total": 129
			},
			{
				"sku": "MK-7001",
				"name": "Mechanical Keyboard",
				"quantity": 1,
				"unitPrice": 159.99,
				"total": 159.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 288.99,
			"card": {
				"brand": "mastercard",
				"last4": "2210"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-18T21:58:39.265Z"
			},
			{
				"status": "paid",
				"at": "2026-07-20T09:58:39.265Z"
			},
			{
				"status": "shipped",
				"at": "2026-07-21T21:58:39.265Z"
			},
			{
				"status": "delivered",
				"at": "2026-07-23T09:58:39.265Z"
			}
		],
		"notes": []
	}
]
```

## Text

A function goes before its first value or after it: `split(customer.name, " ")` is `customer.name.split(" ")`. `+` joins texts. Names with spaces go in backticks, as `` `Last update after` `` above.

```json #text
[
	{
		"orderNumber": "ORD-5000",
		"placedAt": "2026-04-13T18:28:47.376Z",
		"status": "delivered",
		"customer": {
			"id": 7192,
			"name": "Ann Novak",
			"email": "ann.novak@example.com",
			"tier": "silver",
			"address": {
				"street": "25 Main St",
				"city": "Brno",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 387,
			"card": {
				"brand": "visa",
				"last4": "4531"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-13T18:28:47.376Z"
			},
			{
				"status": "paid",
				"at": "2026-04-15T06:28:47.376Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5001",
		"placedAt": "2026-05-25T05:19:18.928Z",
		"status": "refunded",
		"customer": {
			"id": 7655,
			"name": "Dan Smith",
			"email": "dan.smith@example.com",
			"tier": "gold",
			"address": {
				"street": "5 Main St",
				"city": "Brno",
				"country": "DE"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 1,
				"unitPrice": 34.99,
				"total": 34.99
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 209.97,
			"card": {
				"brand": "visa",
				"last4": "8735"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T05:19:18.928Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T17:19:18.928Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-28T05:19:18.928Z"
			},
			{
				"status": "delivered",
				"at": "2026-05-29T17:19:18.928Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5002",
		"placedAt": "2026-07-02T14:49:14.009Z",
		"status": "paid",
		"customer": {
			"id": 7683,
			"name": "Hugo Svoboda",
			"email": "hugo.svoboda@example.com",
			"tier": "bronze",
			"address": {
				"street": "4 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 2,
				"unitPrice": 129,
				"total": 258
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "USD",
			"amount": 582.97,
			"card": {
				"brand": "visa",
				"last4": "9953"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T14:49:14.009Z"
			},
			{
				"status": "paid",
				"at": "2026-07-04T02:49:14.009Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5003",
		"placedAt": "2026-04-30T06:08:49.506Z",
		"status": "shipped",
		"customer": {
			"id": 7134,
			"name": "Ann Smith",
			"email": "ann.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "63 Main St",
				"city": "Oslo",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WB-4001",
				"name": "Water Bottle",
				"quantity": 2,
				"unitPrice": 34.99,
				"total": 69.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 369.96,
			"card": {
				"brand": "visa",
				"last4": "8173"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-04-30T06:08:49.506Z"
			},
			{
				"status": "paid",
				"at": "2026-05-01T18:08:49.506Z"
			},
			{
				"status": "shipped",
				"at": "2026-05-03T06:08:49.506Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5004",
		"placedAt": "2026-07-02T05:59:58.448Z",
		"status": "refunded",
		"customer": {
			"id": 7546,
			"name": "Jan Müller",
			"email": "jan.muller@example.com",
			"tier": "bronze",
			"address": {
				"street": "10 Main St",
				"city": "Berlin",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 1,
				"unitPrice": 24.99,
				"total": 24.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 3,
				"unitPrice": 24.99,
				"total": 74.97
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "USD",
			"amount": 474.91,
			"card": {
				"brand": "visa",
				"last4": "6993"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-02T05:59:58.448Z"
			},
			{
				"status": "paid",
				"at": "2026-07-03T17:59:58.448Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5005",
		"placedAt": "2026-05-25T00:36:42.137Z",
		"status": "paid",
		"customer": {
			"id": 7054,
			"name": "Dan Berg",
			"email": "dan.berg@example.com",
			"tier": "bronze",
			"address": {
				"street": "53 Main St",
				"city": "Lisbon",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 3,
				"unitPrice": 149.99,
				"total": 449.97
			},
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 3,
				"unitPrice": 129,
				"total": 387
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 2,
				"unitPrice": 149.99,
				"total": 299.98
			}
		],
		"payment": {
			"method": "card",
			"status": "captured",
			"currency": "EUR",
			"amount": 1136.95,
			"card": {
				"brand": "mastercard",
				"last4": "4762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-05-25T00:36:42.137Z"
			},
			{
				"status": "paid",
				"at": "2026-05-26T12:36:42.137Z"
			}
		],
		"notes": []
	},
	{
		"orderNumber": "ORD-5006",
		"placedAt": "2026-06-01T19:34:35.511Z",
		"status": "shipped",
		"customer": {
			"id": 7235,
			"name": "Filip Smith",
			"email": "filip.smith@example.com",
			"tier": "bronze",
			"address": {
				"street": "45 Main St",
				"city": "Vienna",
				"country": "AT"
			}
		},
		"lineItems": [
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			},
			{
				"sku": "WH-1001",
				"name": "Wireless Headphones",
				"quantity": 1,
				"unitPrice": 149.99,
				"total": 149.99
			},
			{
				"sku": "CF-2001",
				"name": "Organic Coffee Beans",
				"quantity": 2,
				"unitPrice": 24.99,
				"total": 49.98
			}
		],
		"payment": {
			"method": "bank transfer",
			"status": "captured",
			"currency": "EUR",
			"amount": 249.95,
			"card": {
				"brand": "mastercard",
				"last4": "7762"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-06-01T19:34:35.511Z"
			},
			{
				"status": "paid",
				"at": "2026-06-03T07:34:35.511Z"
			},
			{
				"status": "shipped",
				"at": "2026-06-04T19:34:35.511Z"
			}
		],
		"notes": ["Leave at the door"]
	},
	{
		"orderNumber": "ORD-5007",
		"placedAt": "2026-07-18T21:58:39.265Z",
		"status": "refunded",
		"customer": {
			"id": 7085,
			"name": "Eva Müller",
			"email": "eva.muller@example.com",
			"tier": "gold",
			"address": {
				"street": "77 Main St",
				"city": "Prague",
				"country": "CZ"
			}
		},
		"lineItems": [
			{
				"sku": "RS-3001",
				"name": "Running Shoes",
				"quantity": 1,
				"unitPrice": 129,
				"total": 129
			},
			{
				"sku": "MK-7001",
				"name": "Mechanical Keyboard",
				"quantity": 1,
				"unitPrice": 159.99,
				"total": 159.99
			}
		],
		"payment": {
			"method": "card",
			"status": "refunded",
			"currency": "EUR",
			"amount": 288.99,
			"card": {
				"brand": "mastercard",
				"last4": "2210"
			}
		},
		"history": [
			{
				"status": "pending",
				"at": "2026-07-18T21:58:39.265Z"
			},
			{
				"status": "paid",
				"at": "2026-07-20T09:58:39.265Z"
			},
			{
				"status": "shipped",
				"at": "2026-07-21T21:58:39.265Z"
			},
			{
				"status": "delivered",
				"at": "2026-07-23T09:58:39.265Z"
			}
		],
		"notes": []
	}
]
```

## When a formula is wrong

Type `lineItems.total` into a formula row. Before it runs, a note says that `lineItems` is a list and offers `lineItems[].total` instead. A formula that still fails for some items marks its column, and a chip above the table says what failed and for how many items.

The same formulas work from a terminal: `arbitrary-ui expr orders.json "sum(lineItems[].total)"` tries one out, and `--compute` adds it to any command.
