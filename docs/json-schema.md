# JSON Schema

If your data has a JSON Schema, its titles, descriptions and formats show in the view, and values that break it are marked. The [aui file](aui-file.md) wins where both say something.

No schema yet? **Make from the data**, in the web app's **Schema** tab, writes one ([schema-inference.md](schema-inference.md)). The **What a JSON Schema adds** example shows one at work.

## Where the schema comes from

- **`orders.schema.json` beside `orders.json`**, opened with it or in the same folder.
- **The path the data itself names**, in the opened folder. It wins over the one beside the data.

```json
{ "$schema": "schemas/orders.json", "orders": [] }
```

```yaml
# yaml-language-server: $schema=schemas/orders.json
orders: []
```

In YAML, a `$schema` field at the top works too.

A JSON Web Token comes with a schema of its own, which names the standard claims. Yours replaces it.

A `$ref` may point into another file (`"defs/money.json#/$defs/amount"`) when the folder is open.

## A schema on the web

Only the VS Code extension loads one ([its README](../apps/vscode/README.md#json-schemas-from-the-web)). Elsewhere, a note above the data links to it. To check the data, save the schema beside it as `orders.schema.json`.

The note also shows for a schema file that can't be read, and for a `$ref` that leads outside the folder or to the web. An exported page says the same.

## What a schema sets

| In the schema                                                  | In the view                                       |
| -------------------------------------------------------------- | ------------------------------------------------- |
| `title`                                                        | The field's or column's name                      |
| `description`                                                  | Shown on hover over the name, and in its menu     |
| `format`: `date-time`, `date`, `duration`, `email`, `uri`      | How the value shows                               |
| `contentMediaType`: `image/…`, `text/markdown`                 | Base64 as the image, text as markdown             |
| `type: integer`, `multipleOf: 0.01`                            | No decimals, two decimals                         |
| `minimum` and `maximum` together                               | The [range](css.md#color-scales) of a color scale |
| A short `enum`                                                 | Chips                                             |
| `oneOf: [{ "const": "P", "title": "Paid" }]`, or `x-enumNames` | The name in place of the value                    |
| The order of `properties`                                      | The order of a table's columns                    |

## One of several forms (`oneOf`)

When a value takes one of several forms, such as a payment by card or by bank transfer, the forms show as tabs above its fields. The one it takes is open. The others tell you on hover what they hold. The **Webhook deliveries** example shows this.

Give each form a `title`: it names the tab. Without one, the tab is named by the value that tells the form apart (`"type": { "const": "bank_transfer" }`), or by the definition's name. `anyOf` shows no tabs.

## Checking the data

A value that breaks the schema has a red flag, and hovering it says what the schema expects. A missing required field is named on the table's heading or the object's title. An exported page checks its data too.

A schema that isn't valid JSON is left out, and a note says so. Nothing is marked then, even if the data is wrong.

## The schema over the structure

The Structure pane's **Schema** button shows how well the data covers the schema, which flags on single values can't:

- fields no item has, and fields the schema doesn't name
- how many of the allowed values and forms the data uses
- how many values at each field break the schema
