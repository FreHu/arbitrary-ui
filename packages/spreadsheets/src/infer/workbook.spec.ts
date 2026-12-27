import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/universal';
import { describe, expect, it } from 'vitest';
import { readWorkbook } from './workbook';
import { buildXlsx, numberCell, textCell, type SheetXml } from './xlsx-build';

// Cell styles by index: each is a numFmtId; 164 and 165 are custom, the rest built in.
const GENERAL = 0;
const DATE_TIME = 1; // 164: yyyy-mm-dd hh:mm
const MONEY = 2; // 4: #,##0.00
const TEXT = 3; // 49: @
const DATE = 4; // 165: dd.mm.yyyy
const PERCENT = 5; // 9: 0%

const workbook = buildXlsx(
	[
		{
			name: 'Payments',
			rows:
				`<row r="1">${textCell('A1', 'Date')}${textCell('B1', 'Amount')}</row>`
				// 2026-01-15 09:30 as ExcelJS stores it: a hair below the exact millisecond.
				+ `<row r="2">${numberCell('A2', '46037.39583333333', DATE_TIME)}${numberCell('B2', '1254.49', MONEY)}${textCell('D2', '02134', TEXT)}</row>`
				+ `<row r="4">${numberCell('A4', '46054', DATE)}${numberCell('B4', '0.25', PERCENT)}</row>`
		},
		{
			name: 'Notes',
			rows: `<row r="1">${textCell('A1', 'Checked')}${numberCell('B1', '7', GENERAL)}</row>`
		}
	],
	{
		formats: { 164: 'yyyy-mm-dd hh:mm', 165: 'dd.mm.yyyy' },
		styles: [0, 164, 4, 49, 165, 9]
	}
);

describe('readWorkbook', () => {
	it('reads each sheet by name, in order', async () => {
		const { sheets } = await readWorkbook(workbook);
		expect(sheets.map((s) => s.name)).toEqual(['Payments', 'Notes']);
	});

	it('reads values, with dates to the exact minute and gaps as empty cells', async () => {
		const [payments] = (await readWorkbook(workbook)).sheets;
		expect(payments.rows).toEqual([
			['Date', 'Amount', null, null],
			[new Date('2026-01-15T09:30:00.000Z'), 1254.49, null, '02134'],
			[null, null, null, null],
			[new Date('2026-02-01T00:00:00.000Z'), 0.25, null, null]
		]);
	});

	it("gives each cell's format code, custom and built in, lined up with its value", async () => {
		const [payments, notes] = (await readWorkbook(workbook)).sheets;
		expect(payments.formats).toEqual([
			[null, null, null, null],
			['yyyy-mm-dd hh:mm', '#,##0.00', null, '@'],
			[null, null, null, null],
			['dd.mm.yyyy', '0%', null, null]
		]);
		// General is no format.
		expect(notes.formats).toEqual([[null, null]]);
	});
});

/** Holds one row on a worksheet. */
const table = (name: string) => ({
	name,
	rows: `<row r="1">${textCell('A1', 'x')}</row>`
});

describe('readWorkbook: sheets that hold no table', () => {
	it('names them with what they are, and reads the others in order', async () => {
		const { sheets, leftOut } = await readWorkbook(
			buildXlsx([
				{ name: 'Chart1', rows: '', kind: 'chartsheet' },
				table('Data'),
				{ name: 'Ask', rows: '', kind: 'dialogsheet' },
				{ name: 'Macro1', rows: '', kind: 'xlMacrosheet' },
				table('More'),
				{ name: 'Macro2', rows: '', kind: 'xlIntlMacrosheet' }
			])
		);
		expect(sheets.map((s) => s.name)).toEqual(['Data', 'More']);
		expect(sheets[0].rows).toEqual([['x']]);
		expect(leftOut?.sheets).toEqual([
			{ name: 'Chart1', kind: 'chart' },
			{ name: 'Ask', kind: 'noTable' },
			{ name: 'Macro1', kind: 'noTable' },
			{ name: 'Macro2', kind: 'noTable' }
		]);
	});

	it('asks for the others by their name as decoded from the file', async () => {
		const { sheets } = await readWorkbook(
			buildXlsx([
				{ name: 'Chart1', rows: '', kind: 'chartsheet' },
				table('R&D "2026" <a>'),
				table('tab_x0009_bed')
			])
		);
		expect(sheets.map((s) => s.name)).toEqual(['R&D "2026" <a>', 'tab\tbed']);
	});

	it('reads none where there is no other', async () => {
		expect(
			await readWorkbook(
				buildXlsx([{ name: 'Chart1', rows: '', kind: 'chartsheet' }])
			)
		).toEqual({
			sheets: [],
			leftOut: { sheets: [{ name: 'Chart1', kind: 'chart' }] }
		});
	});

	it('leaves it to the reader to say what is wrong with a file that is no ZIP', async () => {
		const xls = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
		await expect(readWorkbook(xls)).rejects.toThrow('legacy');
	});

	it('still tries a kind it does not know, so no sheet goes missing in silence', async () => {
		const parts = unzipSync(buildXlsx([table('Data'), table('New')]));
		const rels = 'xl/_rels/workbook.xml.rels';
		parts[rels] = strToU8(
			strFromU8(parts[rels]).replace(
				/worksheet" Target="worksheets\/sheet2/,
				'newsheet" Target="worksheets/sheet2'
			)
		);
		await expect(readWorkbook(zipSync(parts))).rejects.toThrow('Sheet 2');
	});
});

describe('readWorkbook: what lies on a sheet besides its cells', () => {
	const chart = '<c:chart r:id="rId1"/>';
	const picture = (id: string) =>
		`<xdr:pic><a:blip r:embed="${id}"/></xdr:pic>`;
	const text = (s: string) =>
		`<xdr:sp macro=""><xdr:txBody><a:t>${s}</a:t></xdr:txBody></xdr:sp>`;
	const leftOutOf = async (...sheets: SheetXml[]) =>
		(await readWorkbook(buildXlsx(sheets))).leftOut;

	it('names a sheet without a cell by what is on it, and leaves an empty one out in silence', async () => {
		const bare = (name: string, drawing?: string) => ({
			name,
			rows: '',
			drawing
		});
		expect(
			await leftOutOf(
				table('Data'),
				bare('Dashboard', chart + chart + picture('a')),
				bare('Read me', text('Read this')),
				bare('Photos', picture('a')),
				bare('Sheet3'),
				bare('Lines', text(' '))
			)
		).toEqual({
			sheets: [
				{ name: 'Dashboard', kind: 'charts' },
				{ name: 'Read me', kind: 'text' },
				{ name: 'Photos', kind: 'pictures' }
			]
		});
	});

	it('counts what lies on the sheets shown', async () => {
		expect(
			await leftOutOf({
				...table('Data'),
				drawing: chart + text('Note') + picture('a') + picture('b'),
				comments: 3
			})
		).toEqual({
			sheets: [],
			charts: 1,
			textBoxes: 1,
			comments: 3,
			pictures: 2
		});
	});

	it('counts no stand-in for another version of Excel, no text too small to read and no hidden one', async () => {
		const box = (s: string, cx: number, hidden = '') =>
			`<xdr:sp><xdr:cNvPr id="2" name="n"${hidden}/><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cx}"/></a:xfrm><a:t>${s}</a:t></xdr:sp>`;
		expect(
			await leftOutOf({
				...table('Data'),
				drawing: [
					box('Read this', 2_000_000),
					box('A note of an add-in', 19_050),
					box('Nobody sees it', 0),
					box('Put away', 2_000_000, ' hidden="1"'),
					'<mc:AlternateContent><mc:Choice Requires="a14"/><mc:Fallback>',
					box('This shape represents a slicer.', 2_000_000),
					'</mc:Fallback></mc:AlternateContent>'
				].join('')
			})
		).toEqual({ sheets: [], textBoxes: 1 });
	});

	it('says nothing of a logo, on however many sheets', async () => {
		const logo = picture('logo');
		expect(
			await leftOutOf(
				{ ...table('One'), drawing: logo },
				{ ...table('Two'), drawing: logo }
			)
		).toBeUndefined();
	});
});

describe('read-excel-file', () => {
	it('reads only the sheets named in its undocumented option', async () => {
		const options = { detailed: true as const, sheets: ['Notes'] };
		const sheets = await readXlsxFile(workbook, options);
		expect(sheets.map((s) => s.sheet)).toEqual(['Notes']);
	});

	it('returns sheets as before when the detail is not asked for', async () => {
		const sheets = await readXlsxFile(workbook);
		expect(sheets[1]).toEqual({ sheet: 'Notes', data: [['Checked', 7]] });
	});

	it('reads a style without numFmtId as no format', async () => {
		const { sheets } = await readWorkbook(
			buildXlsx(
				[
					{
						name: 'S',
						rows: `<row r="1">${numberCell('A1', '1234.5', 0)}</row>`
					}
				],
				{ styles: [null] }
			)
		);
		expect(sheets[0]).toEqual({
			name: 'S',
			rows: [[1234.5]],
			formats: [[null]]
		});
	});

	it('takes a format the file defines before the built-in one of its number, a date or not', async () => {
		const formats = {
			14: '0.00%',
			44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\)',
			57: '0.0" bps"',
			60: 'dd.mm.yyyy',
			61: '[h]:mm',
			62: '"d"0 &amp; "é"'.replace('&amp;', '&')
		};
		const styles = [...Object.keys(formats).map(Number), 58];
		const stored = [
			'0.067',
			'-1234.5',
			'35',
			'46023.25',
			'1.5625',
			'7',
			'46023'
		];
		const { sheets } = await readWorkbook(
			buildXlsx(
				[
					{
						name: 'S',
						rows: `<row r="1">${stored.map((v, i) => numberCell(`${'ABCDEFG'[i]}1`, v, i)).join('')}</row>`
					}
				],
				{ formats, styles }
			)
		);
		expect(sheets[0].rows).toEqual([
			[
				0.067,
				-1234.5,
				35,
				new Date('2026-01-01T06:00:00Z'),
				'PT37H30M',
				7,
				// 58 is a date where Excel is Chinese or Japanese, and no format of the file's own.
				new Date('2026-01-01T00:00:00Z')
			]
		]);
		expect(sheets[0].formats).toEqual([[...Object.values(formats), null]]);
	});

	it('counts such a date from 1904 where the workbook does', async () => {
		const files = unzipSync(
			buildXlsx(
				[{ name: 'S', rows: `<row r="1">${numberCell('A1', '1', 0)}</row>` }],
				{ formats: { 60: 'yyyy-mm-dd' }, styles: [60] }
			)
		);
		const at = 'xl/workbook.xml';
		files[at] = strToU8(
			strFromU8(files[at]).replace(
				'<sheets>',
				'<workbookPr date1904="1"/><sheets>'
			)
		);
		const { sheets } = await readWorkbook(zipSync(files));
		expect(sheets[0].rows).toEqual([[new Date('1904-01-02T00:00:00Z')]]);
	});

	it('gives the code of a custom format numbered below 164', async () => {
		const { sheets } = await readWorkbook(
			buildXlsx(
				[
					{
						name: 'S',
						rows: `<row r="1">${numberCell('A1', '1234.5', 0)}</row>`
					}
				],
				{ formats: { 100: '#,##0.000' }, styles: [100] }
			)
		);
		expect(sheets[0].formats).toEqual([['#,##0.000']]);
	});
});
