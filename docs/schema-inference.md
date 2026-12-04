# Writing a schema from the data

Say your team receives an orders export every week and has never had a description of it. You want to know which fields every order has, which statuses exist, and whether this week's file holds anything odd.

`arbitrary-ui infer-schema` reads the file and writes a JSON Schema of it. The schema says:

- what type each field is
- which fields hold dates, emails and links
- which fields take only a few values
- which fields every item has

Every rule says in a comment what it rests on. A value that looks like a mistake, such as one `shiped` among a thousand `shipped`, is left outside the schema. That way the page and the command both point at it.

The schema is a starting point to edit, not a contract. It describes this file, and the next one may hold a status this one didn't.

- [Running it](#running-it)
- [What it writes](#what-it-writes)
  - [types](#types)
  - [formats](#formats)
  - [allowed values](#allowed-values)
  - [required fields](#required-fields)
  - [values that look like mistakes](#values-that-look-like-mistakes)
  - [objects keyed by name](#objects-keyed-by-name)
  - [CSV](#csv)
- [Using the schema](#using-the-schema)
- [Limits](#limits)

## Running it

```sh
arbitrary-ui infer-schema orders.json                          # the schema to stdout
arbitrary-ui infer-schema orders.json -o orders.schema.json   # to a file, and prints its path
```

- **It reads** whatever the app opens: JSON, JSONC, YAML, TOML, CSV and TSV, JSON lines and other logs, XML.
- **It writes** JSON Schema draft 2020-12, indented with tabs.
- **Values that break the schema it just wrote** go to stderr as `warning:` lines, by path. It lists the first 20 and a count of the rest. They are the [values that look like mistakes](#values-that-look-like-mistakes).
- **A file it can't read** stops it with exit code 1.

The web app writes the same schema in two places:

- **Make from the data** in the editor's **Schema** tab puts it in the tab, where you can read and change it, and the data is checked against it at once. When the data file was opened from disk, the tab saves it beside the file as you type, as the aui file's tab does.
- **Export → JSON Schema of this data** writes it beside a file opened from disk, or downloads it otherwise. A folder's file gets its schema right away. For a single file, you choose where to save it.

Either way, the values that break it show in a bar over the preview. Each one links to its place in the editor.

- Its comments stay in the schema, as `--comments schema` writes them.

### Where the comments go

`--comments` says where each rule's explanation goes:

- **`schema`** (the default): inside the schema, as `$comment` on each field.
- **`stdout`**: the schema is written without them. They are listed after the schema's path, one per field, by the data path each describes. It needs `-o`, so the list never mixes with the schema's JSON.
- **`none`**: the comments are left out.

```
$ arbitrary-ui infer-schema orders.json --comments stdout -o orders.schema.json
warning: $[211].status: The schema allows only “delivered”, “shipped”, “pending”, or “cancelled” here
warning: $[640].total: The schema expects a whole number here, not text
D:\data\orders.schema.json
$[].id: In all 1,200 items. All 1,200 are whole numbers
$[].status: In all 1,200 items. 4 values in 1,200 items, and 1 other ("shiped")
$[].total: In all 1,200 items. All 1,199 are whole numbers. Exceptions: 1 string ("n/a")
```

The paths are written the way an aui file names fields:

- `$[]` for every item of a list
- `.*` for every entry of an object keyed by name (`$.locales.*.decimal`)

[cli.md](cli.md#installing) says how to install the command.

In the examples below, the input is shown as the data. The output is trimmed to the part the example is about. Every output is what the command wrote for that input.

## What it writes

Every schema starts with a comment that says where it came from:

```json
{
	"$schema": "https://json-schema.org/draft/2020-12/schema",
	"$comment": "Written by Arbitrary UI from the data: each $comment says what a restriction rests on",
	"type": "array",
	"items": { … }
}
```

Each field's `$comment` then says what its rules rest on: how many items have it, and what the values were.

### Types

A field's type is the one its values have.

- Whole numbers are `integer`, and numbers with a fraction are `number`.
- A field that is sometimes `null` takes both types.
- A list's items get a schema of their own.

```json
[
	{
		"id": 1,
		"price": 12.5,
		"inStock": true,
		"tags": ["new", "sale"],
		"discontinued": null
	},
	{
		"id": 2,
		"price": 8,
		"inStock": false,
		"tags": [],
		"discontinued": "2026-03-01"
	},
	{
		"id": 3,
		"price": 15.25,
		"inStock": true,
		"tags": ["sale"],
		"discontinued": null
	}
]
```

```json
"id": {
	"$comment": "In all 3 items. All 3 are whole numbers",
	"type": "integer"
},
"price": {
	"$comment": "In all 3 items",
	"type": "number"
},
"inStock": {
	"$comment": "In all 3 items",
	"type": "boolean"
},
"tags": {
	"$comment": "In all 3 items",
	"type": "array",
	"items": {
		"type": "string"
	}
},
"discontinued": {
	"$comment": "In all 3 items. Fits date",
	"type": ["string", "null"],
	"format": "date"
}
```

### Formats

A string field gets a `format` when the viewer recognizes its values as a format that JSON Schema defines, and a JSON Schema validator agrees. These are `date-time`, `date`, `email`, `uri` and `duration`.

```json
[
	{
		"placedAt": "2026-11-02T09:14:00Z",
		"deliverBy": "2026-11-05",
		"email": "ann.berg@example.com",
		"tracking": "https://track.example.com/p/48213",
		"window": "PT2H"
	},
	{
		"placedAt": "2026-11-03T16:40:12Z",
		"deliverBy": "2026-11-07",
		…
	}
]
```

```json
"placedAt": {
	"$comment": "In all 2 items. All 2 fit date-time",
	"type": "string",
	"format": "date-time"
},
"deliverBy": {
	"$comment": "In all 2 items. All 2 fit date",
	"type": "string",
	"format": "date"
},
"email": {
	"$comment": "In all 2 items. All 2 fit email",
	"type": "string",
	"format": "email"
},
"tracking": {
	"$comment": "In all 2 items. All 2 fit uri",
	"type": "string",
	"format": "uri"
},
"window": {
	"$comment": "In all 2 items. All 2 fit duration",
	"type": "string",
	"format": "duration"
}
```

### Allowed values

A string field gets an `enum` when its values are 2 to 12 different short words, over at least 50 values. The `enum` lists the most common first. Fewer than 50 values can't tell a short list from a field that happens to repeat itself.

These get no `enum`:

- a field with a format (dates, emails, links)
- identifiers, numbers and anything longer than a short label
- a field named like a name or a person, such as `name`, `title`, `username`, `email`, `customer`, `assignee` or `author`. Names grow with the data, however few a file holds.
- a field named for free text, such as a log's `message` or `msg`, a `description`, `comment`, `note` or `reason`
- a field named for something running, such as a `thread`, `host`, `pod`, `container` or `logger`. These grow with the system.
- paths, URLs and dotted names such as `/api/orders`, `https://…` or `com.shop.OrderController`

60 orders:

```json
[
	{
		"orderNumber": "ORD-1001",
		"customer": "Ann Berg",
		"status": "delivered",
		"currency": "EUR"
	},
	{
		"orderNumber": "ORD-1002",
		"customer": "Jan Berg",
		"status": "cancelled",
		"currency": "USD"
	},
	…
]
```

```json
"orderNumber": {
	"$comment": "In all 60 items",
	"type": "string"
},
"customer": {
	"$comment": "In all 60 items",
	"type": "string"
},
"status": {
	"$comment": "In all 60 items. 4 values in 60 items",
	"type": "string",
	"enum": ["delivered", "cancelled", "pending", "shipped"]
},
"currency": {
	"$comment": "In all 60 items. 3 values in 60 items",
	"type": "string",
	"enum": ["EUR", "USD", "CZK"]
}
```

`orderNumber` has 60 different values and `customer` 24, more than a short list holds.

### Required fields

A field is `required` when all but 1 in 1,000 of the objects have it. This takes at least two objects, because one object can't tell a required field from one it happens to have. A field that only some objects have says how many in its comment.

```json
[
	{
		"id": 1,
		"total": 120,
		"coupon": "WELCOME10"
	},
	{
		"id": 2,
		"total": 80
	},
	{
		"id": 3,
		"total": 45
	}
]
```

```json
"properties": {
	"id": {
		"$comment": "In all 3 items. All 3 are whole numbers",
		"type": "integer"
	},
	"total": {
		"$comment": "In all 3 items. All 3 are whole numbers",
		"type": "integer"
	},
	"coupon": {
		"$comment": "In 1 of 3 items",
		"type": "string"
	}
},
"required": ["id", "total"]
```

### Values that look like mistakes

Sometimes a value breaks a rule that the rest of the field keeps. When that happens in 1 in 1,000 values or fewer, the value is taken for a mistake in the data:

- The rule holds.
- The comment counts the value and quotes it.
- The command names it on stderr.

When it happens more often, the rule bends instead. The field takes both types, loses its `enum` or its format, or stops being required.

Here are 1,200 orders, one with the status `shiped` and one with the total `"n/a"`:

```json
[
	{
		"id": 1,
		"status": "delivered",
		"total": 10
	},
	…
	{
		"id": 212,
		"status": "shiped",
		"total": 41
	},
	…
	{
		"id": 641,
		"status": "delivered",
		"total": "n/a"
	},
	…
]
```

```
warning: $[211].status: The schema allows only “delivered”, “shipped”, “pending”, or “cancelled” here
warning: $[640].total: The schema expects a whole number here, not text
```

```json
"status": {
	"$comment": "In all 1,200 items. 4 values in 1,200 items, and 1 other (\"shiped\")",
	"type": "string",
	"enum": ["delivered", "shipped", "pending", "cancelled"]
},
"total": {
	"$comment": "In all 1,200 items. All 1,199 are whole numbers. Exceptions: 1 string (\"n/a\")",
	"type": "integer"
}
```

Below 1,000 values, a single odd one is already more than 1 in 1,000. So in a small file every value counts, and nothing is left out.

### Objects keyed by name

Some objects use names as keys, and each key holds the same kind of object. Examples are a locale bundle or `package-lock.json`'s `packages`. Such an object gets one schema for every key, under `additionalProperties`, not a field per name.

```json
{
	"locales": {
		"cs-CZ": {
			"name": "Czech",
			"currency": "CZK",
			"decimal": ","
		},
		"de-DE": {
			"name": "German",
			"currency": "EUR",
			"decimal": ","
		},
		"en-US": {
			"name": "English",
			"currency": "USD",
			"decimal": "."
		}
	}
}
```

```json
"locales": {
	"$comment": "Keyed by name: 3 entries",
	"type": "object",
	"additionalProperties": {
		"type": "object",
		"properties": {
			"name": {
				"$comment": "In all 3 entries",
				"type": "string"
			},
			"currency": {
				"$comment": "In all 3 entries",
				"type": "string"
			},
			"decimal": {
				"$comment": "In all 3 entries",
				"type": "string"
			}
		},
		"required": ["name", "currency", "decimal"]
	}
}
```

### CSV

A CSV's types are the ones the app reads in it ([viewer.md](viewer.md#what-it-reads)). A column is read as numbers or yes/no only if all its values are. ZIP codes, phone numbers, long IDs and versions stay text.

```csv
zip,phone,version,joined,newsletter
00100,+421900123456,1.10,2026-01-15,true
10115,+420777123456,2.0,2026-02-01,false
02134,+14155550123,1.2,2026-03-20,true
```

```json
"zip": {
	"$comment": "In all 3 items",
	"type": "string"
},
"phone": {
	"$comment": "In all 3 items",
	"type": "string"
},
"version": {
	"$comment": "In all 3 items",
	"type": "string"
},
"joined": {
	"$comment": "In all 3 items. All 3 fit date",
	"type": "string",
	"format": "date"
},
"newsletter": {
	"$comment": "In all 3 items",
	"type": "boolean"
}
```

## Using the schema

Save it beside the data as `orders.schema.json`. The app and `arbitrary-ui export` then read it ([customizing.md](customizing.md#json-schema)):

- Allowed values show as chips.
- The values that look like mistakes carry a red flag that says what the schema expects.

Edit it before relying on it:

- Add `title` and `description` to the fields. The app shows them as names and on hover.
- Drop an `enum` that only this file's values make, such as a list of warehouses that will grow, products or customers.
- Widen what next week's file may hold. A field required here may in fact be optional.

An agent with no schema to start from runs `infer-schema` first. It reads the warnings as the values to ask about ([cli.md](cli.md#for-agents)).

## Limits

- **It describes one file.** A status the file doesn't hold isn't in the `enum`. A field every item of this file has may still be optional.
- **A short list of names becomes an `enum`** when the field is named neither like a name nor like a person. For example, 60 orders from 4 people in a field called `placedBy` give an `enum` of the 4 names.
- **No titles or descriptions.** The data doesn't say what a field means.
- **Only the formats JSON Schema defines.** Money, percentages and colors, which the viewer recognizes, have no JSON Schema format.
- **One schema per field across the file.** Where a field holds different kinds of values in different items, it gets a list of types, not a separate shape for each kind of item (`oneOf`).
