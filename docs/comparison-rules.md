# Comparison rules

Calling the same API twice gives two responses that differ in their `requestId` and `timestamp` every time. Compared as they are, those two items hide the delivery date that really moved.

`compare`, an option of the [aui file](aui-file.md), says which differences don't count. It works the same in every comparison:

- files opened together
- a `pivot` view
- a `diff` of two lists

```json
{
	"$": {
		"compare": {
			"tolerance": 0.01,
			"trim": true
		}
	},
	"requestId": {
		"compare": false
	},
	"timestamp": {
		"compare": false
	},
	"status": {
		"compare": {
			"ignoreCase": true
		}
	},
	"warehouses": {
		"compare": {
			"unordered": true
		}
	}
}
```

- **`false`**: not compared. The field still shows, marked **not compared**, and never counts as a difference. A diff's column says so in its heading.
- **`unordered`**: a list holds the same items in any order. Lists of objects are matched by their id field where they have one, as they already are side by side. Otherwise they are matched by their values.
- **`by`**: the field a list of objects is matched by, in any order (`"lines": { "compare": { "by": "sku" } }`). On a diff of two lists, it is the column the items are matched by: the key picked above the diff, which Save view writes here. It applies to that list only. See [How items are matched](#how-items-are-matched).
- **`tolerance`**: numbers at most this far apart are the same: `0.01`. As a share of the larger, write it as text: `"1%"` lets 990 and 1000 pass. Numbers are measured by every digit written, also past the 17 a JavaScript number holds.
- **`ignoreCase`**: `Shipped` and `SHIPPED` are the same.
- **`trim`**: text that differs only in spaces, tabs or line breaks at its ends is the same.

### How items are matched

- **By a key**: a field whose values are all different in each list, such as a SKU. `by` names it. Without `by`, a diff of two lists guesses it, and a list inside a document goes by its id field.
- **Items without the key** are matched among themselves. A shop's product export needs this: extra images get rows of their own, with no SKU. One that changed takes no other with it. They are matched by, in this order:
  1. the same content
  2. what else names them, such as a product's handle and an image's position
  3. their place between items already matched
- **An item that got its key since** is matched by what else names it.
- **A diff of two lists with no key** matches all its items that way. A list of objects inside a document, with neither a key nor `unordered`, is compared by position.
- **The guess** takes a field some items lack only when its name says it is an ID, a code or a handle, and at most a third of the items in either list lack it. A field most items lack usually says what happened to a few of them, such as a return number. Name such a field in `by` to use it.
- **A key that can't be used is said**, in a note above the comparison and on the command line's stderr: several items have one value of it, or no item has it. The note names the value and what the items are matched by instead.

**Items matched by**, above a diff of two lists, picks another key, **all their values** or **position**. Save view keeps a key you pick, not the other two.

A value a rule lets pass doesn't count as a difference, but it doesn't disappear either.

- **It shows faintly**, and hovering it says what it differs from.
- **A note above the comparison** counts them: "The rules let 3 differences pass."
- **In a diff of two lists**, such an item counts as unchanged. Click **show** after the count of unchanged items to see it.

Where the rules go:

- **On the comparison itself**, a rule applies to every value. That is `"$"` for files opened together, or the path of a `pivot` or `diff`.
- **On a field name, at any depth, or a path**, a rule applies to that field and to what it holds. Its options win over the comparison's.
  - A path starts at the comparison, with `*` for the compared side and `[]` for every item.
  - `"$.*.meta"` is a path in files opened together, `"$.*[].price"` one in a diff of two lists.
  - A rule on a path that matches nothing compared leaves nothing out. A note above the comparison names it, with the path meant when that one matches.
- **Files opened together** read their rules from the comparison's own aui file: an `.aui.json` opened with them that belongs to none of them by name. For example, `get-order.aui.json` beside `get-order.first-call.json` and `get-order.second-call.json`. When its `"$"` names no view, the view the files ask for is added to it.
  - The `aui.json` in the files' folder can hold rules too. A path there starts at each file (`"$.requestId"`) and applies to every file compared. It is never the comparison's own aui file, so Save view never writes `"$"` or paths into it. Opened or dropped with the files, it applies as their folder's.
  - **Save view** in a comparison without such a file asks which aui file keeps its rules, and remembers it for those files. From then on it is read with them, so one file can keep the rules of many comparisons, such as `api-rules.aui.json` for every pair of API responses.
    - In VS Code, it offers the aui files in the files' folders that already hold rules, or a new one.
    - In the web app, for files picked or dropped together, the browser asks where to save it.
      - A name without `.aui.json` gets it: `rules.json` becomes `rules.aui.json`. Outside a folder you opened, the browser asks again with that name.
      - A compared file's own aui file is refused.
      - An aui file picked with the files is theirs from the start.
  - A note above the comparison says how many rules apply and which aui files they come from, such as "2 rules from api-rules.aui.json apply to these files": the comparison's own, a compared file's own, or a folder's `aui.json` opened with them. Rules hide differences, so you see that they apply even when you didn't set them here.
  - Only the `compare` options are written into it, so it serves any comparison. Its other options stay as they are, and a rule you take away is taken out of it.
  - A `compare` in one compared file's own aui file, such as `get-order.first-call.aui.json`, applies to every file compared. If two of the files set different rules for one field, neither applies, and each is told. The note above the comparison names the file.

The comparison has two buttons:

- **Ignore…** turns on rules for letter case, spaces at the ends of text, the order of lists and a tolerance for numbers. **Save view** writes them as the comparison's `compare`.
- **Copy differences…** copies what differs under the rules, as a Markdown list or a JSON Patch. `arbitrary-ui diff` writes the same ([cli.md](cli.md#the-differences-between-two-files)).

Fields that differ wherever they are compared are offered above the comparison, to leave out with one click: **Don't compare them**. That is one of these:

- a field holding a different date and time, or a different ID, in every item of three or more, such as a sync time or an etag
- a field that differs and whose name says it changes with every call, such as `requestId` or `timestamp`

A number, a date alone or a status that changed in every item is the change you came to see, so it is never offered. Nothing is left out until you click, and **Keep comparing** hides the offer.

A field's own rules are in its menu, under **Compare**. Right-click a line of files opened together, or a column's heading in a diff of two lists.

- The menu offers only the rules that would let that field's differences pass, such as letter case for `Shipped` and `SHIPPED`.
- **Unchanged within** offers two tolerances sized to the values: the smallest round step that covers them, as a difference and as a share. Its field takes any other, such as `0.5` or `1 %`.
- In a diff, each rule says how many of the changed items it lets pass ("38 of 40"). The tolerance is sized to the middle difference, so one outlier stays a change.
- **Don't compare** leaves the field out.
- **Save view** writes it on the field's name, so it applies wherever the field is.
- When the field's name is at several places, such as `order.id` and `customer.id`, an **Applies** line asks where. **Only here**, the default, writes the rule on the path (`$.*.order.id`). **Every “id”** writes it on the name.
- **Ignore…** lists every field's rules under **Rules on fields**, those not saved yet marked so.

## Expected changes

You compare this month's payroll with last month's, and a raise from 3,000 to 3,300 shows as a change. Mark it as expected and say why:

- **Right-click the changed value** in a diff of two lists and pick **This change is expected…**.
- **Type the reason** and press Enter.
- **Save view** writes it into the comparison's aui file:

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

- **Exactly that change** isn't counted as a change. The item shows as **expected**, the value with a green wash, the reason on hover. The counts above the diff include "1 expected".
- **Any other change to the value**, such as 3,000 → 3,600, counts as a change, as it would without the entry.
- **An expected change that didn't happen**, where the value is still 3,000 or became something else, is named in a note above the diff.
- **Next month** the value starts at 3,300, so the entry says nothing and clears nothing. It stays in the file until you take it away.
- Items are found by their key, the column the diff matches them by. One without it is found by the values that name it, such as `"lamp 3"` for a handle and a position. `from` and `to` are values as written: text, a number, true, false or null. `3000` matches a CSV's "3000" too.
- **In files opened together**, such as two API responses, a value has no item key. It is kept by its place instead, the path of what holds it, then its field. Right-click the value's line to mark it:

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

  A value at the top is under `"$"`.

- **Copy differences** and the command line's `diff` list an expected change apart, under **Expected changes**, with its reason. The JSON Patch leaves it out.
