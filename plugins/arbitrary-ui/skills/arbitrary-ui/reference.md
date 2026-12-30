# arbitrary-ui: options and formulas

What `--help` doesn't say. `arbitrary-ui schema` prints every option.

## Options

A JSON object, in an aui file beside the data or as `--options '<json>'`. A key is a field name, which matches at any depth, or a JSONPath for a table (`"$"`, `"$.rows"`). In a Markdown file's own aui file, `"$.blocks.invoices"` is the embed `[Invoices](invoices.csv 'embed')`.

- **Filters**, on a column: `{ "filter": … }` with a list of values (`["paid", "shipped"]`), `{ "except": [...] }`, `{ "min": 100, "max": 500 }`, `{ "from": "2026-03-01", "to": "2026-03-31" }`, `{ "contains": [...] }`, `"duplicates"`, `"empty"` or `"notEmpty"`.
- **`aggregate`**, on a column: `count`, `distinct`, `sum`, `avg`, `min`, `max`, `median`, `stdev`, `range`, `p90`, `p95`, `p99`.
- **`groupBy`**, on a table: a column. For a date, add `"period"`: `day`, `week`, `month`, `quarter` or `year`.
- In `report`, `items` counts all rows and `shown` those the filters keep.
- `arbitrary-ui options <file>` says which file each option comes from. Run it before you change one.

## Formulas

- Try one with `arbitrary-ui expr <file> 'amount / items'`, then add the column with `--compute 'share=amount / items'`, or `compute` in the options.
- A column with a unit, by its `sourceUnit` or its name, converts by itself in `+`, `-` and comparisons (`wait > 2s`), not in `*` and `/`.
- One answer for the whole file: `expr shop.json 'sum(orders[status == "paid"].total)' --root`. `@` is the document: `count(@[total > 100])`.

## Comparing

Rows and objects are matched by their key, else by what they hold. Key order doesn't count. Rules are a third file or `--options`:

```json
{
	"requestId": { "compare": false },
	"lines": { "compare": { "by": "sku" } },
	"tags": { "compare": { "unordered": true } },
	"latencyMs": { "compare": { "tolerance": "5%" } }
}
```

- A path starts at the comparison, with `*` for each file: `"$.*.lines"`.
- Set no `tolerance` on money unless the user asks. Run once without rules too, to see what they hide.

## Copies and schemas

- `add-fields <file> --drop 'email,phone'` writes a copy without those columns. To share data, read stderr: it says what went.
- To check every file of a kind against one schema, put this in the folder's `aui.json`: `{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "orders.schema.json" } }] } }`.
