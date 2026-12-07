# Spreadsheets

An Excel workbook opens as a table for each sheet.

## Excel workbooks

It opens `.xlsx` files. Each sheet becomes a table under the sheet's name, in the workbook's order:

- **The first row with a value names the columns**, and the headings show as written. A blank heading takes its column's letter (`C`), and a repeated one gets a number (`Amount 2`).
- **A header two rows deep reads as one**, as a cross-tab writes it: groups over merged cells on top, each column named below. A column takes its group before its name (`2025 H1`).
- **Columns keep the sheet's order**, a heading such as `2025` included.
- **Empty rows are left out**, and so are sheets with nothing in them.
- **Columns keep their number formats.** Each column shows the way most of its cells are formatted:
  - money in the currency its sign names, such as `€` or `[$€-407]`; a dollar or krone by the locale beside it
  - percentages, and a number's decimals
  - dates as dates: only the date, the date and time, the month and year, or the time alone, as the format shows. Excel's dates have no time zone, so they show as written.
  - text kept as written, so postcodes and customer numbers keep their leading zeros
- **A formula shows the result Excel saved** with the file, not the formula.

Your own aui file wins over the workbook's formats, and so does a schema's ([reading-formats.md](../../docs/reading-formats.md#number-formats-in-a-workbook)).

The workbook is read on your machine; nothing is sent anywhere. Older `.xls` files and macro-enabled `.xlsm` files don't open.

The example library has a shop's export as a workbook: orders, customers and monthly totals.
