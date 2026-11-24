# Spreadsheets

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). An Excel workbook opens as its tables, one per sheet.

## Excel workbooks

It opens `.xlsx` files. Each sheet becomes a table under the sheet's name, in the workbook's order:

- **The first row with a value names the columns**, and the headings show as written. A blank heading takes its column's letter (`C`), and a repeated one gets a number (`Amount 2`).
- **Empty rows are left out**, and so are sheets with nothing in them. An empty cell stays empty.
- **Columns keep their number formats.** Each column shows the way most of its cells are formatted:
  - money in the currency its sign names, such as `€` or `[$€-407]`; a dollar or krone by the locale beside it
  - percentages, and a number's decimals
  - dates as dates: only the date, the date and time, the month and year, or the time alone, as the format shows. Excel's dates have no time zone, so they show as written.
  - text kept as written, so postcodes and customer numbers keep their leading zeros
- **A formula shows the result Excel saved** with the file, not the formula.

Your own hints win over the workbook's formats, and so do a schema's and a labels file's ([customizing.md](../../docs/customizing.md#number-formats-in-a-workbook)).

The workbook is read on your machine; nothing is sent anywhere. Older `.xls` files and macro-enabled `.xlsm` files don't open.

The example library has a shop's export as a workbook: orders, customers and monthly totals.
