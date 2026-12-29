# Spreadsheets

An Excel workbook opens as a table for each sheet. A markdown file can show one in its place (`[Budget](budget.xlsx "embed")`), each sheet a table, as it shows opened alone.

## Excel workbooks

It opens `.xlsx` and `.xlsm` files (macros aren't read). An `.xls`, `.xlsb` or `.ods` file opens as its name and size and says to save it as XLSX or CSV. A workbook that needs a password to open says so, and isn't read; one with protected sheets opens. Each sheet shows under its name, in the workbook's order, as a table or as its grid:

- **A sheet laid out like a CSV becomes a table.** Its first row with a value is the header, starting in column A with no empty heading in it, no row is wider than the header, and no empty row sits inside. The headings show as written; a repeated one gets a number (`Amount 2`).
- **Any other sheet shows as its grid**, as Excel lays it out: a row per sheet row, numbered as in Excel, its cells under their column letters. A title above a table, tables side by side or stacked, a form and a report with notes under it show this way. Nothing is guessed about where a table starts or which row is a total.
- **Sheets with nothing in them are left out.**
- **What isn't shown is said** above the sheets, as the command line says it: charts, text boxes, pictures, comments, and sheets that hold nothing else. The page lists five and the rest after a click; an exported page and the command line list all. A single picture is taken for a logo and not mentioned, nor is a text box too small to read.
- **What the sender hid in Excel shows, faded.** Hidden sheets, columns and rows say so in their name or number, and the notice above counts them.
- **Numbers show in their cells' formats**, dates as dates:
  - money in the currency its sign names, such as `€` or `[$€-407]`; a dollar or krone by the locale beside it
  - percentages, a number's decimals, and what the format writes around it (`35 bps`)
  - words and arrows it writes for a sign: 3 down, ▼2.0%
  - the scale: 79,195,000,000 under `#,##0,,` reads 79,195. Hover it for the full number.
  - whole numbers without a comma where the format has none, as years and codes do, with the zeros it puts in front (`02108`)
  - dates: only the date, the date and time, the month and year, or the time alone. Excel's dates have no time zone, so they show as written.
  - hours past a day (`[h]:mm`) as Excel counts them: 37:30
- **A sign and a zero read as anywhere else**, whatever the format makes of them. -30 has its minus where Excel may show (30), 30 has no parentheses, and a zero is 0, not a dash.
- **In a table, a column has one format**, the one most of its cells have. A cell whose format says something else keeps its own, such as a margin in a column of amounts. In a grid every cell keeps its own. A cell without a format shows its plain number where the column's would scale it or write something around it.
- **A formula, a query and a copy get the value**, 0.067 for a cell that shows 6.7%.
- **A total counts one kind**, the one most of its cells have, and says how many it leaves out: amounts and percentages don't add up, nor do 6.7% as a percentage and 6.7 with a percent sign written after it. It is written as its cells are, or plainly where they differ. Each group counts its own cells' kind; a chart of the groups has one for all, and names a group that has none of it.
- **Two workbooks compared** show each cell as its own file does. Where two values differ and look alike, as 12,345 and 12,346 do in thousands, each says its value: 12 · 12,345.
- **An error shows as written** (`#REF!`), and totals leave it out. One whose kind the file leaves out reads `#ERROR!`.
- **Text is kept as written**, so postcodes and customer numbers stored as text keep their leading zeros.
- **A formula shows the result Excel saved** with the file, not the formula.
- **A formula without a saved result shows itself**, dimmed: `=B2*C2`. Scripts often write such files.
  - We don't calculate it. Totals leave it out and say so. Filters, sorting, charts, formulas and copies treat the cell as empty.
  - Two workbooks compared show both formulas where they differ. A formula that only moved to another row with its item is the same: `=B2*C2` in row 2 and `=B3*C3` in row 3.
  - A line above the workbook counts these formulas, and every command warns about them. To add the results, open the file in a spreadsheet program and save it.

Your own aui file wins over the workbook's formats, and so does a schema's ([reading-formats.md](../../docs/reading-formats.md#number-formats-in-a-workbook)).

The workbook is read on your machine; nothing is sent anywhere.

The example library has a shop's export as a workbook: orders, customers and monthly totals.
