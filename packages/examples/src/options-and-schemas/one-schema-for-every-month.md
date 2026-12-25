# One schema for every month

A shop exports its orders as a CSV file each month. A CSV file has no place to name a schema, and a copy of the schema for each month would soon differ from the others. The folder's `aui.json` names one for all of them:

```json #folder
{
	"$": {
		"files": [
			{
				"$": {
					"match": "orders-*.csv",
					"schema": "orders.schema.json"
				}
			}
		]
	}
}
```

July's file is checked the day it arrives, with nothing to add.

## May

Every order fits the schema.

[May](one-schema-for-every-month/orders-2026-05.csv 'embed')

## June

One order has no email, and one status is misspelled. Hover a mark for what the schema expects.

[June](one-schema-for-every-month/orders-2026-06.csv 'embed')
