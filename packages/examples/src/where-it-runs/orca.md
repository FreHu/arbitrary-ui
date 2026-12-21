# Orca

The Orca plugin shows a data file in an Orca editor tab, as the app shows it.

## What it adds

- **An editor for data files**, never the default: Orca's own editor stays it, and you pick **Arbitrary UI** when you open a file.
- **Edit values in place**: a table's cells, and markdown's text and blocks. The tab saves as with Orca's own editor.
- **What it can't show**: Orca gives a plugin the file's text alone. So no aui file or CSS beside it applies, embeds stay links, and only text files open.

## Getting it

Install **Arbitrary UI** (`frehu.arbitrary-ui`) from Orca's plugin catalog.

## Try it

Turn on **Edit** in the toolbar and change a stock count below: in Orca the change goes into the tab's text the same way.

```csv #stock
sku,product,stock,price
LAMP-01,Desk lamp,42,29.90
NOTE-03,Notebook,310,4.50
HEAD-07,Headphones,18,79.00
BOTL-02,Water bottle,96,12.00
```

## More

Installing it, and what it can't show: [docs/orca.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/orca.md).
