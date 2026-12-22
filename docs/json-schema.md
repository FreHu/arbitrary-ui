# JSON Schema

A JSON Schema for the data is read as options. The [aui file](aui-file.md)'s options win where both say something.

- `title` names a field or column. `description` explains it on hover.
- `format` (`date-time`, `date`, `duration`, `email`, `uri`) settles how values show.
- `contentMediaType` on a string does too: `image/…` shows its base64 as the image, and `text/markdown` renders it.
- `type: integer` shows no decimals. `multipleOf` shows as many as it has (`0.01` → two).
- `minimum` and `maximum` together, or their `exclusive` forms, set the `range` a color scale runs over. One alone sets nothing: `minimum: 0` says a value can't be negative, not where a scale ends.
- A short `enum` of words shows as chips.
- Named values show their names: `oneOf: [{ "const": "P", "title": "Paid" }]`, or `enum` with `x-enumNames`.
- A table's columns follow the order of its `properties`.
- `$ref`, `allOf` and nullable `anyOf` are followed, and so is each form a `oneOf` or `anyOf` allows.
  - A field one form describes takes its title and format wherever it appears.
  - A field several forms describe takes what they agree on. One form's "Amount" against another's "Refunded" gives neither.
- A `$ref` can point into another file, by its path from the schema's folder (`"defs/money.json#/$defs/amount"`). Generated and OpenAPI schemas split theirs this way. This works when the data is in an opened folder. A file outside that folder, or a URL, is left out.
  - The **What a JSON Schema adds** example has both: invoices whose schema refers to a shared file of types, and an API response whose schema points into an OpenAPI-style definitions file.

## Where the schema comes from

- `orders.schema.json` beside `orders.json`, opened or dropped with it
- the data's own `"$schema"`, when that's a path within an opened folder. A `$schema` URL isn't fetched.

A file a markdown page embeds finds its schema the same way, beside it, and its values are checked against it there too.

A schema that isn't JSON is left out, and the note about it names the file it was read from, in every host and on the command line.

The **What a JSON Schema adds** example shows a terse export made readable this way, types shared across files, and a value a schema refuses. For data without a schema, **Make from the data** in the web app's **Schema** tab writes one ([schema-inference.md](schema-inference.md)).

## One of several forms (`oneOf`)

Where the schema says a value takes exactly one of several forms (`oneOf`), the forms show as tabs above the object's fields. The form the value takes is open.

- The other tabs can't be opened. They show what else the value could be. Hovering one gives its `description`, or its fields where the schema neither names nor describes it.
- A value that takes none of the forms, or fits several, has no tab open, and a note beside or under the tabs says so.
- In a table, the cell names the form before its summary, and the tabs show when it opens.
- `anyOf`, where a value may fit several forms at once, shows no tabs.

A tab is named by the first of these that exists:

1. the form's `title`
2. the value that tells the form apart: `"type": { "const": "bank_transfer" }` → Bank Transfer, or the name the aui file gives that value
3. the definition it refers to (`#/$defs/BankTransfer`)
4. a field no other form has

The **Webhook deliveries** example shows a `oneOf`: each event type its own tab.

## Checking the data

The data is checked against the schema too. A value that breaks it carries a red flag, and hovering it says what the schema expects there. Values that break it include:

- a wrong type
- a value the schema doesn't list
- a number past its `minimum` or `maximum`
- a required field left out

A required field that has nowhere to show is named where it would be:

- a column no item holds, on the table's header
- an object's missing fields, on its title, in red
- the document's own missing fields, above its fields

A large file's flags may show a moment after it. Exported pages carry the schema and check it the same way.

## The schema over the structure

The Structure pane's **Schema** button lays the schema over the structure. It shows how well the data covers what the schema allows, which flags on single values can't:

- fields the schema names that no object has, as rows of their own
- fields the data has that the schema doesn't name
- how many of the values a field may hold the data uses ("3 of 5 allowed"), and the range a number may take
- a required field some objects lack
- how many of the forms a `oneOf` offers the data takes ("2 of 3 kinds"), and each form it doesn't take as a faded box of its fields
- how many values at each field break the schema
