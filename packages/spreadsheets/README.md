# Spreadsheets

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). An Excel workbook opens as its tables, one per sheet.

## Excel workbooks

It opens `.xlsx` files. Each sheet becomes a table under the sheet's name, in the workbook's order:

- **The first row with a value names the columns.** A blank heading takes its column's letter (`C`), and a repeated one gets a number (`Amount 2`).
- **Empty rows are left out**, and so are sheets with nothing in them.
- **Dates show as dates.** A cell formatted as a date shows only the date, one formatted with a time shows both, and a time alone shows only the time. Excel's dates have no time zone, so they show as written.
- **Codes stay as written.** Postcodes, customer numbers and other cells stored as text keep their leading zeros.
- **A formula shows the result Excel saved** with the file, not the formula.

The workbook is read on your machine; nothing is sent anywhere. Older `.xls` files and macro-enabled `.xlsm` files don't open.

The example library has a shop's export as a workbook: orders, customers and monthly totals.
