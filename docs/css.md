# CSS, color scales and themes

CSS beside a data file styles that file: `orders.css` for `orders.json`. A [theme](#themes) restyles every file you open.

## Custom CSS

In the web app, open the folder that holds both files, or write in the CSS tab beside the data. Your rules reach only this file's preview. `&` stands for the preview itself.

An image your CSS loads from the web shows only after the reader agrees, once per site in each document, even where they allowed its site. [security.md](security.md#css-that-comes-with-a-file) says why. A `data:` address in the CSS shows at once.

> [!WARNING]
> **CSS doesn't remove data.** A value hidden with `display: none`, covered or blurred is still in the file, in copies and in an exported page, and search finds it. To keep a field's values out of what you send, use the [`mask`](aui-file.md#what-a-field-is-called-and-whether-it-shows) option.

```css
.au-th {
	text-transform: uppercase;
}
.au-td[data-key='amount'] {
	font-weight: 600;
}
[data-color-scheme='dark'] & .au-th {
	color: #9ab;
}
```

The page follows the file each time you save it, in whatever editor. The browser leaves out what it can't read in broken CSS and applies the rest. Nothing after an extra `}` applies. Your next save puts it right.

A look that depends on a value, such as a chip's color for `cancelled`, is the aui file's, not CSS's: set it with [`tones`](aui-file.md#how-a-value-shows), or with [`scale`](#color-scales) for numbers.

`data-key` is the field's key. These are the classes you can use:

### The document

| Class           | What it is                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `.au-heading`   | The title the `heading` option sets                                                                                                       |
| `.au-doc-tools` | The buttons in the document's top corner                                                                                                  |
| `.au-maximized` | The document or table that fills the window                                                                                               |
| `.au-select`    | The lines about the `select` option: `.au-select-caption` over what it found, `.au-select-running`, `.au-select-none`, `.au-select-error` |
| `.au-tooltip`   | A tooltip                                                                                                                                 |

### Objects and lists

| Class                                                                 | What it is                                                                                                            |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `.au-object`, `.au-fields`                                            | An object, and the grid of its simple fields                                                                          |
| `.au-field`, `.au-field-block`                                        | A field, and one that takes the whole row                                                                             |
| `.au-label`, `.au-value`                                              | A field's name and its value (`data-key`)                                                                             |
| `.au-kind`                                                            | The icon before a name, its kind in `data-kind`, such as `money` or `date`. `.au-kind { display: none }` removes them |
| `.au-section`, `.au-section-title`, `.au-section-body`                | A nested field that opens and closes (`data-key`), its title and content                                              |
| `.au-beside`, `.au-aside`                                             | An object with one field in a column beside the others, and that column                                               |
| `.au-list`, `.au-item`, `.au-boxed`                                   | A list, its items (`data-index`), and an item drawn as a card                                                         |
| `.au-variants`, `.au-variant`, `.au-variant-open`, `.au-variant-none` | The tabs of a schema's `oneOf`, one tab, the open one, and the note when no form fits                                 |

### Tables

| Class                                                                | What it is                                                                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `.au-table-block`, `.au-table-toolbar`, `.au-table-box`, `.au-table` | The table with its toolbar, the toolbar, the scrolling frame, the table alone                                                               |
| `.au-table-modes`                                                    | The buttons for table, cards and code                                                                                                       |
| `.au-th`, `.au-td`                                                   | Heading and body cells (`data-key`). Use the class: a body cell that names its row is a `th`                                                |
| `.au-th-num`, `.au-td-num`                                           | The cells of a number column                                                                                                                |
| `.au-td-line`, `.au-td-long`, `.au-td-text`                          | A cell of short text (one line, except in a narrow comparison), of long text, and of text that can open below                               |
| `.au-row`                                                            | A row (`data-row`: its index or key)                                                                                                        |
| `.au-open`                                                           | The row that is open beside the table, as in the web app's Files                                                                            |
| `.au-tfoot`, `.au-tf`                                                | The footer and its cells (`data-key`, `data-aggregate`)                                                                                     |
| `.au-counted`                                                        | How many cells a total counts, when it leaves some out                                                                                      |
| `.au-detail`, `.au-has-detail`                                       | The line below a row, and a row that has one                                                                                                |
| `.au-cards`, `.au-cards-grid`, `.au-cards-fit`                       | A table shown as cards, cards side by side, and as many as fit. `--cards-per-row` holds the number set, and `--cards-gap` the space between |
| `.au-th-sort`, `.au-th-menu`, `.au-th-filter`, `.au-th-filter-on`    | A heading's sort button, its menu button, the menu's place, and that place while the column filters                                         |
| `.au-resize`, `.au-resizing`, `.au-sized`                            | The grip that sets a column's width, the one being dragged, and the cells of a column with a set width                                      |
| `.au-value-distribution`                                             | The small chart under a heading                                                                                                             |
| `.au-expand`, `.au-expand-chevron`                                   | A nested value that opens below its cell, and its arrow                                                                                     |
| `.au-long`, `.au-open-below`                                         | A long text in a cell (`[data-cut]` when it is cut), and the arrow that opens it                                                            |
| `.au-ellipsis`                                                       | A value cut with "…". `[data-overflowing]::after` is its end                                                                                |
| `.au-variant-name`                                                   | In a cell, the name of the `oneOf` form its object takes                                                                                    |

### Values

| Class                                                                                                                  | What it is                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `.au-money`, `.au-number`, `.au-percent`, `.au-bytes`, `.au-duration`, `.au-date`, `.au-plain`, `.au-text`, `.au-null` | A value, by how it shows                                                                               |
| `.au-hidden-in-file`                                                                                                   | A value in a row or column its sender hid in Excel                                                     |
| `.au-aligned`                                                                                                          | A value whose digits line up down its column                                                           |
| `.au-chip`                                                                                                             | A chip, with `.au-chip-good`, `-bad`, `-warn`, `-neutral` or `-hue`. `-hue` takes its color from `--h` |
| `.au-boolean`, `.au-boolean-yes`                                                                                       | A yes/no mark, and the yes                                                                             |
| `.au-link`, `.au-email`, `.au-color`                                                                                   | A link, an address, a color                                                                            |
| `.au-image`, `.au-image-link`, `.au-image-large`, `.au-image-object`                                                   | An image, one on the web shown as its link, an opened image file, and an object that wraps an image    |
| `.au-h1` … `.au-h6`, `.au-bold`, `.au-italic`, `.au-underline`                                                         | A value the `text` option styles                                                                       |

### Marks on values

| Class                                               | What it is                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `.au-invalid`                                       | A value that breaks the JSON Schema. The flag is its `::before`                                  |
| `.au-worked`                                        | An empty cell that shows what its `check` formula gives                                          |
| `.au-unclear-unit`                                  | A column whose unit or time zone is missing                                                      |
| `.au-sorted-by-currency`                            | The warning on a sorted column that mixes currencies                                             |
| `.au-repeated`                                      | A key written more than once in its object. The mark is its `::after`                            |
| `.au-key-note`                                      | A key the browser extension has a warning about. The mark is its `::after`                       |
| `.au-readonly`                                      | A value that can't be changed, while you edit                                                    |
| `.au-damaged`                                       | A value with something wrong and its warning mark: a damaged one, or a date that doesn't exist   |
| `.au-cut-value`, `.au-cut-mark`                     | The value where a cut-off file stops, and the mark beside it                                     |
| `.au-hidden-char`, `.au-odd-space`, `.au-lookalike` | An invisible character (its name in `data-abbr`), an unusual space, a letter from another script |
| `.au-missing`                                       | In a comparison, the icon where one side has no value                                            |
| `.au-wrong-placeholders`, `.au-source-language`     | A translation with wrong placeholders, and the heading of the source language                    |

### Code and markdown

| Class                                                       | What it is                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.au-code-view`, `.au-json`, `.au-json-string`, `.au-empty` | A part shown as code, its JSON, JSON inside a string, an empty list or object                                                                                                                                     |
| `.au-syntax-…`                                              | Colored code: `keyword`, `string`, `number`, `boolean`, `comment`, `function`, `type`, `variable`, `operator`, `arrow`, `heading`, `escape`, `added`, `removed`. In a CSV, `column0` to `column4` and `delimiter` |
| `.au-code-diff-…`                                           | Marked lines in a code block: `add`, `del`, `highlight`, `focus`, `error`, `warning`, `info`. `.l` is a line and `.ln` its number                                                                                 |
| `.au-decoded`                                               | Encoded text in code, shown decoded: `.au-decoded-toggle` is its button, `.au-decoded-text` the decoded text, `.au-decoded-original` the text as written                                                          |
| `.au-aria`                                                  | An accessibility tree: `.au-aria-tree`, `.au-aria-node`, `.au-aria-line`, `.au-aria-role`, `.au-aria-name`, `.au-aria-attr`, `.au-aria-text`                                                                      |
| `.au-markdown`                                              | Rendered markdown. Style its `h1`, `p`, `ul`, `a` and `pre` inside                                                                                                                                                |
| `.au-callout`, `.au-callout-title`                          | A callout. `data-callout` is its kind, `--callout` its color, `--callout-icon` its icon                                                                                                                           |
| `.au-fence`, `.au-fence-caption`                            | A block such as a diagram (`data-lang`, and `data-drawn` once drawn), and its caption                                                                                                                             |
| `.au-contents`                                              | The outline `[[_TOC_]]` puts in the text                                                                                                                                                                          |
| `.au-heading-rail`, `.au-heading-dash`, `.au-heading-popup` | The outline at the text's edge, its dashes (`.current` where you are), and the list it opens                                                                                                                      |
| `.au-heading-list`, `.au-heading-entry`                     | The headings in an outline. `aria-current="location"` marks where you are                                                                                                                                         |
| `.au-markdown-outline`                                      | The headings in the Outline pane                                                                                                                                                                                  |
| `.au-prose-editable`                                        | A paragraph a click opens for editing                                                                                                                                                                             |
| `.au-prose-hidden`                                          | The line for what the page doesn't show, such as a comment: while editing, or once the reader asks for it                                                                                                         |
| `.au-prose-field`                                           | The field it opens in                                                                                                                                                                                             |
| `.au-prose-mark`, `.au-prose-code`, `.au-prose-link`        | In that field: the marks (`**`, `#`, a link's address), inline code, a link's text                                                                                                                                |

The music player's classes are in [its README](../packages/music/README.md#css-hooks).

Two lines sit outside the preview, so a file's CSS doesn't reach them: `.au-brand`, which names what shows the page, and `.au-formulas-as-of`, the date of an exported page's formulas. A page that embeds the viewer can style the first ([embedding.md](embedding.md#the-line-under-the-document)).

## Color scales

A color scale colors a number column's cells by their value. Pick one under **Color** in the column's settings, or write it in the aui file ([aui-file.md](aui-file.md#tables)):

- **Shade** (`"scale": "shade"`): light to dark, low to high
- **Bar** (`"bar"`): a bar behind each value, from zero
- **± around 0** (`"diverge"`): red below zero, blue above

A scale runs from the column's lowest value to its highest, so ratings of 4 and 5 look as far apart as 1 and 5. `"range": [1, 5]` runs it over the whole scale instead. A JSON Schema's `minimum` and `maximum` do the same.

For your own coloring, each number cell has `--value`, its number, and `--t`, its place in the column from 0 to 1. A cell that holds a list of objects counts them:

```css
/* red → yellow → green */
.au-td[data-key='items'] {
	background: hsl(calc(var(--t) * 120) 70% 50% / 0.3);
}
```

> [!WARNING]
> Scales compare the numbers alone. In a column that mixes currencies, 100 CZK looks bigger than 90 EUR. Scale a [converted column](aui-file.md#currency-conversion) instead.

## Themes

A theme restyles the preview and carries its colors to the app around it. Pick one in the display settings. A file's own CSS wins over it.

### Built-in themes and your own

Slate is the default. The others are in [packages/viewer/src/themes/](../packages/viewer/src/themes/).

To add your own, put `ocean.theme.css` in a folder you open, not in a folder inside it. The display settings then list it. The page follows the file each time you save it.

### What a theme meets

The theme picker names the standards each built-in theme meets, and tests hold the themes to them:

- **AA contrast** (WCAG 2.2): Slate, Paper, Raw, Terminal and Color-blind safe. Nord doesn't meet it.
- **Color-vision safe**: good and bad, added and removed stay apart for readers who can't tell red from green. Color-blind safe meets it.

Nothing checks a theme of your own.

### Color-blind safe

**Color-blind safe** meets both, so it is the one to choose when readers need accessible colors. Good is blue and bad is vermillion.

### Writing a theme

Start with a few colors on `&`. The others are mixed from them.

```css
/* Ocean: deep blues. */
& {
	--color-canvas: #f4f9ff;
	--color-ink: #0b1a2a;
	--color-accent: #0b5cad;
	background: var(--color-canvas);
}
:root[data-color-scheme='dark'] & {
	--color-canvas: #0b1a2a;
	--color-ink: #e6f0fa;
	--color-accent: #6fb0f0;
	--color-on-accent: #0b1a2a;
}
```

- **The first comment** names the theme in the picker, and the text after the colon is its tooltip. Without the colon, the file's name is used.
- **A color set only on `&`** serves dark mode too, so give each its dark value.
- **Other rules** work as in a file's CSS. [paper.theme.css](../packages/viewer/src/themes/paper.theme.css) is a complete example.

| Variable                                                      | What it colors                                                                                                       |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`                                              | The page                                                                                                             |
| `--color-ink`                                                 | Text                                                                                                                 |
| `--color-accent`                                              | Links, selection, buttons, focus                                                                                     |
| `--color-on-accent`                                           | Text on a filled button                                                                                              |
| `--color-good`, `--color-bad`, `--color-warn`, `--color-info` | Yes and a number that went up, errors and a number that went down, warnings and differences, what the app worked out |
| `--cat-1` … `--cat-8`, `--cat-other`                          | Charts. `--cat-surface` is what they sit on                                                                          |
| `--scale-pos`, `--scale-neg`                                  | Color scales, above and below zero                                                                                   |
| `--cell-hover`                                                | The cell under the pointer                                                                                           |

When a mixed color isn't what you want, set it yourself:

| Variable                                                               | What it colors                                                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `--color-surface`                                                      | Tables, cards, menus                                                                            |
| `--color-subtle`, `--color-tint`                                       | Table headings; hover, chips and code                                                           |
| `--color-line-faint`, `--color-line`, `--color-line-strong`            | Borders                                                                                         |
| `--color-ink-soft`, `--color-muted`, `--color-faint`                   | Softer text, secondary text, placeholders and icons                                             |
| `--color-accent-solid`, `--color-accent-soft`, `--color-accent-line`   | Filled controls, selected items, their border                                                   |
| `--control-on-border`, `--control-on-background`, `--control-on-color` | The chosen one of several buttons, and a switch that is on: its edge, fill and text             |
| `--color-code-background`, `--color-code`, `--color-key`               | Code inside a line of text, and keys                                                            |
| `--color-code-in-field`                                                | The background of code in a markdown text open for editing                                      |
| `--color-good-tint`, `--color-good-ink`                                | A chip's background and its text. Also for `bad`, `warn` and `info`                             |
| `--color-bad-soft`, `--color-bad-line`                                 | An error's strip and its border. Also for `warn`                                                |
| `--color-bad-solid`                                                    | An invalid value's flag                                                                         |
| `--color-changed`                                                      | An item that differs, with `-soft`, `-tint`, `-ink` and `-line`                                 |
| `--color-added`, `--color-removed`                                     | A number that went up or down, and a value struck out                                           |
| `--color-syntax-…`                                                     | Colored code: `string`, `number`, `boolean`, `keyword`, `function`, `type`, `variable`, `arrow` |
