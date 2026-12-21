# Totals across currencies

Orders come in euros, crowns and dollars. Adding them up as plain numbers would mean nothing, so a sum keeps each currency apart:

```json #as-they-are
[
	{
		"order": "ORD-202600001",
		"currency": "EUR",
		"amount": 1830.91,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600002",
		"currency": "CZK",
		"amount": 915.17,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600003",
		"currency": "USD",
		"amount": 1403.02,
		"exchangeRate": 0.9213
	},
	{
		"order": "ORD-202600004",
		"currency": "CZK",
		"amount": 32.5,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600005",
		"currency": "EUR",
		"amount": 244.55,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600006",
		"currency": "EUR",
		"amount": 587,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600007",
		"currency": "CZK",
		"amount": 0.01,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600008",
		"currency": "USD",
		"amount": 1018.78,
		"exchangeRate": 0.9213
	}
]
```

With `convert`, each amount also shows in euros, at the rate in its row's `exchangeRate` column, and the total adds those up into one:

```json #in-euros
[
	{
		"order": "ORD-202600001",
		"currency": "EUR",
		"amount": 1830.91,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600002",
		"currency": "CZK",
		"amount": 915.17,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600003",
		"currency": "USD",
		"amount": 1403.02,
		"exchangeRate": 0.9213
	},
	{
		"order": "ORD-202600004",
		"currency": "CZK",
		"amount": 32.5,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600005",
		"currency": "EUR",
		"amount": 244.55,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600006",
		"currency": "EUR",
		"amount": 587,
		"exchangeRate": 1
	},
	{
		"order": "ORD-202600007",
		"currency": "CZK",
		"amount": 0.01,
		"exchangeRate": 0.0398
	},
	{
		"order": "ORD-202600008",
		"currency": "USD",
		"amount": 1018.78,
		"exchangeRate": 0.9213
	}
]
```

The option that does it, as the aui file beside your data holds it:

```json #option
{
	"amount": {
		"aggregate": "sum",
		"convert": {
			"to": "EUR",
			"rate": "exchangeRate"
		}
	}
}
```
