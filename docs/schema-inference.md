# Writing a schema from the data

You receive a file nobody described. `arbitrary-ui infer-schema` reads it and writes a JSON Schema: each field's type, which fields every item has, which take only a few values, and which values look like mistakes.

> [!WARNING]
> The schema describes the files you gave it. The next one may hold a status they didn't, so edit the schema before you reject data by it.

## Running it

```sh
arbitrary-ui infer-schema orders.json                         # the schema to stdout
arbitrary-ui infer-schema orders.json -o orders.schema.json   # to a file, and prints its path
arbitrary-ui infer-schema may.json june.json july.json -o orders.schema.json   # one schema for all three
```

[cli.md](cli.md#installing) says how to install the command. It reads the data files the app opens and writes draft 2020-12.

### Several files of one kind

One API response can't tell a field that is always there from one it happens to have. Give several, and the schema fits them all. Its comments count the files: `In 2 of 3 files`.

- **Give five or more if you can.** With two or three, a field they all happen to have is still written as required.
- **They must hold the same kind of thing**: all lists, or all objects. Their formats may differ, such as a CSV and a JSON file.
- **Each file's own aui file applies.** A field masked in one of them is masked in the schema.
- **Warnings name the file.** An aui file or a schema among the files is not described, so in a shell that expands it, `orders*.json` picks only the data.

With `-o`, the command ends with the entry to paste into the folder's `aui.json`, so that the schema checks these files and the next ones ([json-schema.md](json-schema.md#one-schema-for-many-files)). It doesn't write it for you:

```
To check these files against the schema, add this to D:\data\aui.json:
{"$":{"files":[{"$":{"match":"orders-2026-*.csv","schema":"orders.schema.json"}}]}}
```

### In VS Code

Select the files in the Explorer, right-click, and pick **Make JSON Schema from the Data with Arbitrary UI**.

- **One file** gets `orders.schema.json` beside it.
- **Several files** get one schema that fits them all, as [above](#several-files-of-one-kind). You say where to save it.
- **Then it offers the entry** for the folder's `aui.json`. It shows the pattern and which files it matches, those you didn't select too. `aui.json` changes only when you agree.

A file with unsaved changes is read as it is in the editor.

### In the web app

Use one of these:

- **Make from the data** in the editor's **Schema** tab puts the schema where you can edit it, and checks the data against it at once.
- **Export → JSON Schema of this data** saves it beside the file, or downloads it.

### Where the comments go

Each field has a `$comment` that says what its rules rest on, such as `In all 1,200 items. 4 values`. `--comments` moves them:

- **`schema`** (the default): in the schema.
- **`stdout`**: printed after the schema's path, one line per field. It needs `-o <file>`.
- **`none`**: left out.

```
$ arbitrary-ui infer-schema orders.json --comments stdout -o orders.schema.json
warning: $[211].status: The schema allows only “delivered”, “shipped”, “pending”, or “cancelled” here.
warning: $[640].total: The schema expects a whole number here, not text.
D:\data\orders.schema.json
$[].id: In all 1,200 items. All are whole numbers
$[].status: In all 1,200 items. 4 values, and 1 other ("shiped")
$[].total: In all 1,200 items. All 1,199 are whole numbers. Exceptions: 1 string ("n/a")
```

## What it writes

Part of the schema for those orders:

```json
"status": {
	"$comment": "In all 1,200 items. 4 values, and 1 other (\"shiped\")",
	"type": "string",
	"enum": ["delivered", "shipped", "pending", "cancelled"]
},
"placedAt": {
	"$comment": "In all 1,200 items. All fit date-time",
	"type": "string",
	"format": "date-time"
},
"coupon": {
	"$comment": "In 310 of 1,200 items",
	"type": "string"
}
```

- **`type`**: `integer`, `number`, `string`, `boolean`, `array` or `object`. A field that is sometimes `null` takes both types. One that is always `null` here gets no type, so it takes any value.
  - `integer` allows whole numbers only. Money, percentages and fields that hold only 0 and 1 get `number`, even when every value here is whole: the next score may be `0.94`. IDs and amounts in cents stay `integer`.
  - A price with no currency beside it can still get `integer`. Change it to `number` if prices have cents.
- **Text that looks like a number**: in a CSV, ZIP codes, phone numbers and versions stay text ([reading-formats.md](reading-formats.md#csv)).
- **`format`**: `date-time`, `date`, `email`, `uri` or `duration`. JSON Schema has none for money, percentages or colors. An ID that looks like a date gets none.
- **A masked field** gets its type alone, so the schema doesn't give its values away.
- **`required`**: the fields every object has. It takes at least two objects, or two files.
- **`additionalProperties`**: one schema for every entry of an object keyed by name, such as a list of locales. The entries must have a field in common.
- **`enum`**: the values of a field that has 2 to 12 different short words, in data with at least 50 of them.
  - Fields named like a name, a person, free text or a running thing get none: `customer`, `updatedBy`, `message`, `host`.
  - Nor do identifiers, paths, URLs and codes written as numbers, such as `"404"`.
  - Nor does a field where a separator line, such as `------`, was read as a value.

A field that holds different kinds of values gets a list of types, never a `oneOf`.

In a file nested more than 64 levels deep, a `$comment` says where the description stops. Anything is allowed below it.

### Values that look like mistakes

A value that breaks a rule the rest of its field keeps is taken for a mistake when it is 1 in 1,000 or rarer. The rule stays, and the value is a warning. When it is more common, the rule goes: the field takes both types, or loses its `enum`.

So in data with fewer than 1,000 items, nothing is reported as a mistake. Look for odd values in each `enum` yourself.

## Using the schema

Save it beside the data as `orders.schema.json`, or [name it for several files](json-schema.md#one-schema-for-many-files). The app and `arbitrary-ui export` then flag the values that break it ([json-schema.md](json-schema.md)). First edit it:

- **Drop an `enum` that will grow**, such as one of warehouses or cities. A `city` field with 4 cities in it gets an `enum` of the 4.
- **Remove fields from `required`** that this data happens to have in every item.
- **Add `title` and `description`**, which the app shows as headings and on hover.
