# A schema written from the data

A JSON Schema says what each field may hold. You don't have to write one: **Make from the data** in the Editor's **Schema** tab, or the command line, writes it from what the data does:

```sh
npx arbitrary-ui infer-schema orders.json -o orders.schema.json
```

It read 1,200 orders. Each restriction carries a `$comment` that says what it rests on: how many values fit, and the few that don't.

```json #schema
{
	"status": {
		"$comment": "In all 1,200 items. 6 values in 1,200 items, and 1 other (\"shiped\")",
		"type": "string",
		"enum": ["delivered", "shipped", "paid", "pending", "refunded", "cancelled"]
	},
	"email": {
		"$comment": "1 of 1,200 items lacks it. All 1,199 fit email",
		"type": "string",
		"format": "email"
	}
}
```

A few of those orders, the schema beside them. Their three mistakes stay outside it, each flagged: a status no other order has, a customer without an email, an amount left empty. Pointing at a flag says which rule it breaks.

[Orders](a-schema-written-from-the-data/orders.json 'embed')
