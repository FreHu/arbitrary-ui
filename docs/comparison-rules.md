# Comparison rules

Two answers from the same API differ in their `requestId` and `timestamp` every time, and that hides the delivery date that really moved. Rules say which differences don't count.

They work the same for files opened together and for the `pivot` and `diff` views of the [aui file](aui-file.md#layout-view).

## Setting rules by clicking

Open the files together, then:

- **Don't compare them**, above the comparison, leaves out the fields that change with every call, when it finds any.
- **Ignore…** turns on rules for the whole comparison: letter case, spaces at the ends of text, the order of lists, and a tolerance for numbers.
- **One field's rules** are under **Compare** when you right-click its line, or its column's heading in a diff of two lists.

**Save view** keeps the rules, and everything else you set in the comparison, such as a label, a mask or a sort. The first time, it asks which file to keep them in. What that file holds already stays, unless you took it out here. It applies to every comparison you keep in the same file.

In the web app, **Save view** is off where a side is pasted, or a file the browser let the app read only once. The icon stays amber, and its menu says why. What you set lasts until you open something else.

Differences a rule lets pass show faintly, and a note above the comparison counts them. The note also says what else isn't compared: comments, the order of keys, and values that read the same, such as `1` and `"1"`. In a diff of two lists, those items count as unchanged: click **show** after that count to see them.

**Copy differences…** copies what still differs, as a Markdown list or a JSON Patch. `arbitrary-ui diff` writes the same ([cli.md](cli.md#the-differences-between-two-files)).

## Writing rules

Rules are the `compare` option:

```json
{
	"$": { "compare": { "tolerance": 0.01, "trim": true } },
	"requestId": { "compare": false },
	"timestamp": { "compare": false },
	"status": { "compare": { "ignoreCase": true } },
	"warehouses": { "compare": { "unordered": true } },
	"lines": { "compare": { "by": "sku" } }
}
```

- **`false`**: the field isn't compared. It still shows, marked **not compared**.
- **`unordered`**: a list of values, such as tags, holds the same items in any order. Lists of objects need no rule for this.
- **`by`**: the field a list of objects is matched by. See [How items are matched](#how-items-are-matched).
- **`tolerance`**: numbers at most this far apart are the same: `0.01`. As text, it is a share of the larger number: `"1%"`. It doesn't apply to masked values.
- **`ignoreCase`**: `Shipped` and `SHIPPED` are the same.
- **`trim`**: spaces, tabs and line breaks at the ends of a text don't count.

The key says what a rule applies to:

- **`$`**: everything in files opened together. For a `pivot` or `diff` view, use the view's path.
- **A field's name**: that field and what it holds, at any depth. Its rule wins over the one on `$`.
- **A path**: starts at the comparison, with `*` for each file.
  - `"$.*.order.id"`: a field of files opened together
  - `"$.*[].price"`: a column in a diff of two lists
  - `"$.*.lines[\"A-1\"].price"`: one item, by its key

A note above the comparison names a rule whose path matches nothing.

### Where the rules go

- **An aui file of the comparison's own**, opened with the files: any `.aui.json` that isn't named after one of them. `get-order.aui.json` goes with `get-order.first-call.json` and `get-order.second-call.json`. One such file can hold the rules for many comparisons.
- **The folder's `aui.json`**, for every comparison of files in it. A path there starts at each file: `"$.requestId"`, and `"$"` is all a file holds.
- **A compared file's own aui file.** Its rules apply to all the files compared, one on `"$"` to all they hold.

When two of the files set different rules for a field, neither applies, and a note says so. Another note names the files the rules come from, so a rule you didn't set can't hide a difference unnoticed.

## How items are matched

Two lists, and lists inside compared files, are matched item by item. An item that only moved doesn't count as a difference.

- **By a key**: a field that is different in every item, such as an ID or a SKU. It is guessed unless you name it with `by`.
- **Without a key**, items are matched by what they hold, then by their place.

> [!WARNING]
> A wrong key pairs the wrong items, and the differences then mean nothing. When a comparison shows far more changes than you expect, check **Items matched by** above it.

To pick another key:

- **In a diff of two lists**, use **Items matched by**. **Save view** keeps a key, but not **all their values** or **position**.
- **For a list inside compared files**, right-click a value in one of its items and use **Match items by**.

If the key you named has the same value twice, or no item has it, a note says so and names what is used instead.

Lists of plain values, such as coordinates, are compared in their order unless a rule says `unordered`. In files named by their language, a title or a name that both translate isn't used as a key: name an ID with `by`.

## Translation files

Files named by their language, or in folders named by it, are compared text by text. Missing texts and wrong placeholders are marked.

| Layout             | Files                                         |
| ------------------ | --------------------------------------------- |
| Named by language  | `en.json`, `messages.cs.json`                 |
| Folder by language | `en/common.json`, `cs/common.json`            |
| Rails              | `en.yml`, `devise.en.yml`                     |
| Android            | `values/strings.xml`, `values-cs/strings.xml` |

- **Every file or folder needs a language's code.** `cn` is a country, so with one `cn.json` among them the files compare as plain data. Chinese is `zh`.
- **Open the folder** when the folders name the languages. Files picked in a file dialog come without them.
- **Paths leave the language out**: `"$.*.title"` is the title in every language. For an Android file, use field names, as paths don't apply.
- **Android texts that need no translation** aren't counted as missing, such as those with `translatable="false"`.

### Placeholders

A translation whose placeholders differ from the source language's is marked, with the reason on hover: `{cout}` for `{count}`.

- **The styles read** are ICU messages and `{name}`, i18next's `{{name}}`, Rails' `%{name}`, Python's `%(name)s`, and `%s`.
- **Files that mix styles aren't checked**, so no mark doesn't mean no mistakes there.
- **The source language** is Android's `values` folder, else English when it is nearly complete, else the language with the fewest missing texts. To set another, pick **Source language** in a column's menu, or write `"sourceLanguage": "de"` on `$`.

## Expected changes

You compare this month's payroll with last month's. A raise from 3,000 to 3,300 shows as a change, and it is right. Mark it as expected:

1. Right-click the changed value and pick **This change is expected…**.
2. Type the reason and press Enter.
3. Click **Save view**.

```json
{
	"$": {
		"expected": {
			"E17": {
				"salary": { "from": 3000, "to": 3300, "note": "Raise, HR ticket 412." }
			}
		}
	}
}
```

- **That exact change** shows as **expected** and doesn't count. Any other change to the value does: 3,000 to 3,600 still counts.
- **When it didn't happen**, a note above the comparison says so.
- **Items go by their key**, `E17` above. `from` and `to` are the values as written.
- **In files opened together**, a value goes by the path of what holds it, then its field:

  ```json
  {
  	"$": {
  		"expected": {
  			"$.order.shipping": {
  				"estimatedDelivery": {
  					"from": "2026-11-12",
  					"to": "2026-11-14",
  					"note": "Carrier delay."
  				}
  			}
  		}
  	}
  }
  ```

  An item of a list is under its key: `"$.lines.A-1"`, or `"$.lines[1]"` for the key 1. Where no item has the key 1, that means the item at that place in the first file.

**Copy differences…** and `arbitrary-ui diff` list expected changes apart, with their reasons, and those that didn't happen. A JSON Patch leaves them out.
