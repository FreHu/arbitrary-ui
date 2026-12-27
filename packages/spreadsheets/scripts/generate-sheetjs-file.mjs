// Writes src/infer/sheetjs-formats.xlsx, the workbook a spec reads as one a web app exported with SheetJS: its own
// formats stand under numbers Excel keeps for built-in ones. SheetJS is no dependency of this repo, and the file only
// changes with the rows below. To write it again, install it somewhere else and name the folder:
//   npm install --ignore-scripts --prefix <folder> xlsx@0.18.5
//   node packages/spreadsheets/scripts/generate-sheetjs-file.mjs <folder>
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { utils, write } = createRequire(
	resolve(process.argv[2] ?? '.', 'node_modules', 'x.js')
)('xlsx');

const COLUMNS = [
	['Order'],
	['Total', '$#,##0.00;($#,##0.00)'],
	['Margin', '0.0%'],
	['Sales', '#,##0,'],
	['Paid on', 'dd.mm.yyyy'],
	['Worked', '[h]:mm'],
	['Code', '00000']
];
const ROWS = [
	['A-1', 1250.5, 0.067, 12345000, 46023, 1.5625, 42],
	['A-2', -80, 0.12, 980000, 46015, 0.302083333333333, 1200]
];

const sheet = utils.aoa_to_sheet([COLUMNS.map(([name]) => name), ...ROWS]);
for (const r of ROWS.keys())
	for (const [c, [, format]] of COLUMNS.entries())
		if (format) sheet[utils.encode_cell({ r: r + 1, c })].z = format;
const book = utils.book_new();
utils.book_append_sheet(book, sheet, 'Orders');
writeFileSync(
	new URL('../src/infer/sheetjs-formats.xlsx', import.meta.url),
	write(book, { type: 'buffer', bookType: 'xlsx', compression: true })
);
