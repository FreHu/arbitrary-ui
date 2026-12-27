# Spreadsheets

An Excel workbook opens as a table for each sheet. A markdown file can show one in its place (`[Budget](budget.xlsx "embed")`), each sheet a table, as it shows opened alone.

## Excel workbooks

It opens `.xlsx` and `.xlsm` files (macros aren't read). An `.xls`, `.xlsb` or `.ods` file opens as its name and size and says to save it as XLSX or CSV. A workbook that needs a password to open says so, and isn't read; one with protected sheets opens. Each sheet shows under its name, in the workbook's order, as a table or as its grid:

- **A sheet laid out like a CSV becomes a table.** Its first row with a value is the header, starting in column A with no empty heading in it, no row is wider than the header, and no empty row sits inside. The headings show as written; a repeated one gets a number (`Amount 2`).
- **Any other sheet shows as its grid**, as Excel lays it out: a row per sheet row, numbered as in Excel, its cells under their column letters. A title above a table, tables side by side or stacked, a form and a report with notes under it show this way. Nothing is guessed about where a table starts or which row is a total.
- **Sheets with nothing in them are left out.**
- **A chart on a sheet of its own isn't shown.** A line above the tables names it, as the command line does. The same goes for the rare sheets that hold a dialog or macros.
- **A table's columns keep their number formats.** Each column shows the way most of its cells are formatted (a grid's column mixes kinds, so its cells show their values, dates as dates):
  - money in the currency its sign names, such as `€` or `[$€-407]`; a dollar or krone by the locale beside it
  - percentages, and a number's decimals
  - dates as dates: only the date, the date and time, the month and year, or the time alone, as the format shows. Excel's dates have no time zone, so they show as written.
  - text kept as written, so postcodes and customer numbers keep their leading zeros
- **A formula shows the result Excel saved** with the file, not the formula.

Your own aui file wins over the workbook's formats, and so does a schema's ([reading-formats.md](../../docs/reading-formats.md#number-formats-in-a-workbook)).

The workbook is read on your machine; nothing is sent anywhere.

The example library has a shop's export as a workbook: orders, customers and monthly totals.
