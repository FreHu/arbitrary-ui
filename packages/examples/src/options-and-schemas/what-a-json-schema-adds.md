# What a JSON Schema adds

A JSON Schema says what each field of the data may hold. Put it beside the data as `name.schema.json`, or name it in the data's own `"$schema"`, and the page reads it: names for what the data abbreviates, and a mark on each value it doesn't allow. Each file below has its schema beside it.

## Names for terse keys and codes

The export has `ord_no` and `st: "P"`. The schema's `title` and `oneOf` name them, so the table reads Order number and Paid. Hover a heading or a value to see it as written in the file.

[Orders](what-a-json-schema-adds/orders.json "embed")

The part of the schema that names the status and the channel:

```json #names
{
	"st": {
		"title": "Status",
		"description": "Where the order is in fulfilment",
		"oneOf": [
			{
				"const": "P",
				"title": "Paid"
			},
			{
				"const": "S",
				"title": "Shipped"
			},
			{
				"const": "D",
				"title": "Delivered"
			},
			{
				"const": "C",
				"title": "Cancelled"
			}
		]
	},
	"chan": {
		"type": "string",
		"enum": ["W", "S", "T"],
		"x-enumNames": ["Web shop", "Store", "Telephone"],
		"title": "Channel"
	}
}
```

## Types shared across files

Generated schemas split common types into a file of their own. A `$ref` to `common.schema.json#/$defs/party` brings that type's titles along, and so does every other export that refers to it.

[Invoices](what-a-json-schema-adds/invoices.json "embed")

```json #shared-types
{
	"buy": {
		"$ref": "common.schema.json#/$defs/party",
		"title": "Customer"
	},
	"st": {
		"$ref": "common.schema.json#/$defs/documentStatus"
	}
}
```

OpenAPI keeps its types under `components`. A response's schema can be one `$ref` into the API's own document:

[Shipments](what-a-json-schema-adds/shipments.json "embed")

```json #openapi
{
	"$ref": "shipping-api.schema.json#/components/schemas/ShipmentPage"
}
```

## Values the schema refuses

Each payment is paid by card, bank transfer or PayPal, and the schema allows those three. One was taken in cash, PAY-5018: its value is marked, and the mark says which rule it breaks.

[Payments](what-a-json-schema-adds/payments.json "embed")

```json #refused
{
	"method": {
		"title": "Paid by",
		"description": "How the customer paid: each way has its own fields",
		"oneOf": [
			{
				"$ref": "#/$defs/card"
			},
			{
				"$ref": "#/$defs/bankTransfer"
			},
			{
				"$ref": "#/$defs/payPal"
			}
		]
	}
}
```

## One field, several shapes

A `oneOf` whose forms have fields of their own shows each form as a tab: the **Webhook deliveries** example's events, each type with its own fields.
