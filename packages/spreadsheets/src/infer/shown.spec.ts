// Holds a workbook to showing what Excel shows, over what the reader, the options and the viewer make of it together.
import { install } from '@arbitrary-ui/core/plugins';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { fileWarnings } from '@arbitrary-ui/core/input/file-warnings';
import { exportedPart, selectMatches } from '@arbitrary-ui/core/infer/as-shown';
import { readAsShown } from '@arbitrary-ui/core/infer/shown-table';
import { entriesInOrder } from '@arbitrary-ui/core/infer/values/key-order';
import { formatDerived, formatValue } from '@arbitrary-ui/core/infer/values';
import {
	aggregate,
	columnReads,
	leftOutOf,
	sampleOf,
	settledOptions,
	totalSampleOf
} from '@arbitrary-ui/core/infer/table';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import sheetJs from './sheetjs-formats.xlsx?inline';
import { beforeAll, describe, expect, it } from 'vitest';
import { spreadsheetsCore } from '../core';
import { book, shown, type Cell } from './shown-testing';
import { buildXlsx, textCell } from './xlsx-build';

beforeAll(() => install(spreadsheetsCore));

/** Gives what a page carries of the rows `query` finds. */
function pageOf(read: Awaited<ReturnType<typeof readFile>>, query: string) {
	const found = selectMatches(read.value, query, {});
	const matches = 'matches' in found ? found.matches : [];
	const part = exportedPart(read.value, {}, [], matches, read.auiOptions);
	return JSON.parse(JSON.stringify(part)) as typeof part;
}

const PERCENT = '0.0%';
const MILLIONS = '#,##0,,';

describe('a sheet shown as its grid', () => {
	const results = book({
		Results: [
			['Contoso Ltd, results'],
			['(Amounts are in EUR million)'],
			['Year', 'Net sales', 'Growth', 'Spread'],
			[[2024], [74210000000, MILLIONS], [0.041, PERCENT], [35, '0" bps"']],
			[[2025], [79195000000, MILLIONS], [-0.067, PERCENT], [-4, '0" bps"']]
		]
	});

	it('shows each number in its own format: years, millions, percentages, units', async () => {
		const { texts, sheets } = await shown(results);
		expect(texts('Results').slice(3)).toEqual([
			['4', '2024', '74,210', '4.1%', '35 bps'],
			['5', '2025', '79,195', '-6.7%', '-4 bps']
		]);
		// The data stays the values.
		expect(sheets.Results[3]).toEqual({
			Row: 4,
			A: 2024,
			B: 74210000000,
			C: 0.041,
			D: 35
		});
	});

	it('separates the thousands of a long number without a format, not of four digits', async () => {
		const { texts } = await shown(
			book({ S: [['Title'], ['x', [1234], [12345], [0.5], [1234567.25]]] })
		);
		expect(texts('S')[1]).toEqual([
			'2',
			'x',
			'1234',
			'12,345',
			'0.5',
			'1,234,567.25'
		]);
	});

	it('writes currencies, and a number with its own sign where the format has parentheses', async () => {
		const { texts } = await shown(
			book({
				S: [
					['Title'],
					[
						[1250, '[$€-407] #,##0.00'],
						[1250, '"$"#,##0,"k"'],
						[10, '\\(#,##0\\)\\ ;#,##0\\ '],
						[-10, '\\(#,##0\\)\\ ;#,##0\\ ']
					]
				]
			})
		);
		expect(texts('S')[1]).toEqual(['2', '€1,250.00', '$1k', '10', '-10']);
	});

	it('shows them so in a table too, whose columns settle on one scale otherwise', async () => {
		const { rows, optionsOf } = await shown(
			book({
				S: [
					['Title'],
					['Sales', [79195000000, MILLIONS]],
					['Growth', [0.06, '0%']]
				]
			})
		);
		const settled = settledOptions(
			rows('S'),
			columnKey('B'),
			{},
			optionsOf('S', 'B')
		);
		expect(
			rows('S')
				.slice(1)
				.map(
					({ cells }) =>
						formatValue('B', cells.B, cells, { locale: 'en-US' }, settled).text
				)
		).toEqual(['79,195', '6%']);
	});

	it('keeps how rows show that a query took out of their sheet, one or several', async () => {
		const read = await readFile(new File([results], 'book.xlsx'));
		const o = { locale: 'en-US' };
		for (const query of ['$.Results[4]', '$.Results[?@.C]']) {
			const page = pageOf(read, query);
			const { doc, optionsAt } = readAsShown(
				page.value,
				page.auiOptions,
				read.auiOptions,
				page.path
			);
			const row = (Array.isArray(doc) ? doc.at(-1) : doc) as Record<
				string,
				unknown
			>;
			const at = page.path ?? [0];
			expect(
				['A', 'B', 'C'].map(
					(c) => formatValue(c, row[c], row, o, optionsAt([...at, c])).text
				),
				query
			).toEqual(['2025', '79,195', '-6.7%']);
		}
	});

	it('keeps the whole look of a table in the rows a query took out of it', async () => {
		const xlsx = book(
			{
				S: [
					['Dept', 'Sales', 'Post', 'Rate', 'Pay'],
					...['Ops', 'HR', 'Ops', 'HR', 'Ops'].map((dept, i): Cell[] => [
						dept,
						[(i + 1) * 1e6, MILLIONS],
						[2108 + i, '00000'],
						[i + 1, i === 2 ? '0.0' : '0" bps"'],
						[4200 + i, '#,##0']
					])
				]
			},
			{ S: { hiddenColumns: [5] } }
		);
		const read = await readFile(new File([xlsx], 'book.xlsx'));
		const page = pageOf(read, '$.S[?@.Dept=="Ops"]');
		const { doc, optionsAt } = readAsShown(page.value, page.auiOptions);
		const rows = doc as Record<string, unknown>[];
		expect(
			rows.map((r) =>
				Object.entries(r).map(
					([c, v]) =>
						formatValue(c, v, r, { locale: 'en-US' }, optionsAt([0, c])).text
				)
			)
		).toEqual([
			['Ops', '1', '02108', '1 bps', '4,200'],
			['Ops', '3', '02110', '3.0', '4,202'],
			['Ops', '5', '02112', '5 bps', '4,204']
		]);
		expect(optionsAt([0, 'Pay'])?.label).toBe('Pay (hidden)');
		expect(
			formatValue('Pay', 4200, rows[0], {}, optionsAt([0, 'Pay'])).hidden
		).toBe(true);
	});

	it('leaves a column to the options its reader set', async () => {
		const { texts } = await shown(results, {
			'$.Results[].C': { format: 'number', decimals: 3 }
		});
		expect(texts('Results')[3][3]).toBe('0.041');
	});

	it('counts one kind in a total and says what it leaves out', async () => {
		const { rows, optionsOf } = await shown(
			book({
				S: [
					['Title'],
					['Sales', [100, '#,##0']],
					['Costs', [60, '#,##0']],
					['Margin', [0.4, '0%']]
				]
			})
		);
		const reads = columnReads(rows('S'), 'B', optionsOf('S', 'B'));
		expect(aggregate(rows('S'), 'B', 'sum', reads)).toBe(160);
		expect(aggregate(rows('S'), 'B', 'min', reads)).toBe(60);
		expect(leftOutOf(rows('S'), 'B', 'sum', reads)).toMatchObject({
			count: 1,
			values: ['0.4']
		});
		expect(sampleOf(rows('S'), columnKey('B'), reads)?.value).toBe(100);
	});
});

describe('a table', () => {
	it('shows a cell of another kind than its column in its own format', async () => {
		const { texts } = await shown(
			book({
				Results: [
					['Metric', 'FY25'],
					['Revenue', [45320, '#,##0']],
					['Costs', [28552, '#,##0']],
					['Margin', [0.16, PERCENT]],
					['Imports', [0.18, '#,##0.0']],
					['Rate', [0.5]]
				]
			})
		);
		expect(texts('Results').map((r) => r[1])).toEqual([
			'45,320',
			'28,552',
			'16.0%',
			'0.2',
			'0.5'
		]);
	});

	it('takes no format from one odd cell for the others', async () => {
		const { texts } = await shown(
			book({
				S: [
					['A', 'B'],
					['x', [12]],
					['y', [15]],
					['z', [0.2, '0%']]
				]
			})
		);
		expect(texts('S').map((r) => r[1])).toEqual(['12', '15', '20%']);
	});

	it('keeps leading zeros its format writes, the number staying one', async () => {
		const { texts, sheets } = await shown(
			book({
				S: [
					['Town', 'Post'],
					['Boston', [2108, '00000']],
					['Chicago', [60601, '00000']]
				]
			})
		);
		expect(texts('S').map((r) => r[1])).toEqual(['02108', '60601']);
		expect(sheets.S[0].Post).toBe(2108);
	});
});

describe('a negative number', () => {
	it.each(['0;[Red]0', '0;;', '0;', '(0);0'])(
		'has its minus under %s, and so has its total',
		async (code) => {
			const { rows, cell, optionsOf } = await shown(
				book({
					S: [
						['Item', 'N'],
						['a', [-10, code]],
						['b', [-20, code]]
					]
				})
			);
			const f = cell('S', 0, 'N');
			expect(f.text).toBe('-10');
			// What Excel leaves blank shows faded.
			expect(!!f.hidden).toBe(code === '0;;' || code === '0;');
			const reads = columnReads(rows('S'), 'N', optionsOf('S', 'N'));
			expect(
				formatDerived(
					'N',
					-30,
					totalSampleOf(rows('S'), columnKey('N'), reads),
					undefined,
					{ locale: 'en-US' },
					optionsOf('S', 'N')
				).text
			).toBe('-30');
		}
	);
});

describe('a negative amount of money', () => {
	it.each(['$#,##0', '$#,##0;($#,##0)', '$#,##0;[Red]$#,##0'])(
		'shows in red under %s, a positive one not',
		async (code) => {
			const { cell } = await shown(
				book({
					S: [
						['Item', 'Cash'],
						['a', [-30, code]],
						['b', [30, code]]
					]
				})
			);
			expect(cell('S', 0, 'Cash').tone).toBe('bad');
			expect(cell('S', 1, 'Cash').tone).toBeUndefined();
		}
	);
});

describe('a total', () => {
	/** Writes the sum of a sheet's column as its footer does. */
	async function total(cells: Cell[], heading = 'Amount') {
		const { rows, texts, optionsOf } = await shown(
			book({
				S: [['Item', heading], ...cells.map((c, i): Cell[] => [`i${i}`, c])]
			})
		);
		const options = optionsOf('S', heading);
		const reads = columnReads(rows('S'), heading, options);
		return {
			cells: texts('S').map((r) => r[1]),
			sum: formatDerived(
				heading,
				aggregate(rows('S'), heading, 'sum', reads) as number,
				totalSampleOf(rows('S'), columnKey(heading), reads),
				undefined,
				{ locale: 'en-US' },
				options
			).text
		};
	}
	const PAID = '(#,##0);(#,##0)';

	it.each([
		['(#,##0)', ['10', '20', '30'], '60'],
		['($#,##0);$#,##0', ['$10', '$20', '$30'], '$60'],
		['(0%);0%', ['1,000%', '2,000%', '3,000%'], '6,000%'],
		['#,##0" up";#,##0" down"', ['10 up', '20 up', '30 up'], '60 up']
	])('over cells under %s is written by it', async (code, cells, sum) => {
		expect(
			await total([
				[10, code],
				[20, code],
				[30, code]
			])
		).toEqual({
			cells,
			sum
		});
		// In a grid each cell has the format of its own.
		const grid = await shown(
			book({
				S: [['Title'], ...[10, 20, 30].map((n): Cell[] => ['x', [n, code]])]
			})
		);
		const reads = columnReads(grid.rows('S'), 'B', undefined);
		expect(
			formatDerived(
				'B',
				60,
				totalSampleOf(grid.rows('S'), columnKey('B'), reads),
				undefined,
				{ locale: 'en-US' }
			).text
		).toBe(sum);
	});

	it('adds up what its cells show, some of them in parentheses in Excel', async () => {
		expect(
			await total([
				[100, '#,##0'],
				[40, '#,##0'],
				[30, PAID],
				[20, PAID],
				[5, '#,##0']
			])
		).toEqual({ cells: ['100', '40', '30', '20', '5'], sum: '195' });
	});

	it('adds up no percentages with numbers a percent sign is written beside', async () => {
		expect(
			await total([
				[0.067, '0.0%'],
				[0.5, '0.0%'],
				[4.2, '0.0"%"']
			])
		).toEqual({ cells: ['6.7%', '50.0%', '4.2%'], sum: '56.7%' });
		expect(
			await total([
				[4.2, '0.0"%"'],
				[1.1, '0.0"%"'],
				[0.067, '0.0%']
			])
		).toEqual({ cells: ['4.2%', '1.1%', '6.7%'], sum: '5.3%' });
	});
});

describe('a cell without a format', () => {
	it.each(['#,##0,,', '0" bps"', '#,##0;(#,##0)', '"INV-"0000', '0%'])(
		'keeps its plain look in a column of %s',
		async (code) => {
			const { texts } = await shown(
				book({
					S: [
						['Item', 'Value'],
						...[1, 2, 3, 4].map((n): Cell[] => ['x', [n, code]]),
						['plain', [12]],
						['plain', [-5]]
					]
				})
			);
			expect(texts('S').slice(4)).toEqual([
				['plain', '12'],
				['plain', '-5']
			]);
		}
	);
});

describe('a workbook written by SheetJS', () => {
	it('shows its own formats, whose numbers are ones Excel keeps for itself', async () => {
		const { texts } = await shown(
			Uint8Array.from(atob(sheetJs.split(',')[1]), (c) => c.charCodeAt(0))
		);
		expect(texts('Orders')).toEqual([
			['A-1', '$1,250.50', '6.7%', '12,345', 'Jan 1, 2026', '37:30', '00042'],
			['A-2', '-$80.00', '12.0%', '980', 'Dec 24, 2025', '7:15', '01200']
		]);
	});
});

describe('values the reader loses', () => {
	it('reads an error without a value as one, and nothing of its formula or the next cell', async () => {
		const cells = (r: number, b: string, c: string) =>
			`<row r="${r}">${textCell(`A${r}`, 'x')}${b}${c}</row>`;
		const { sheets, texts } = await shown(
			buildXlsx([
				{
					name: 'S',
					rows: [
						`<row r="1">${['Item', 'Rate', 'Next'].map((h, i) => textCell(`${'ABC'[i]}1`, h)).join('')}</row>`,
						cells(2, '<c r="B2" t="e"><f>A1</f></c>', '<c r="C2"><v>7</v></c>'),
						cells(3, '<c r="B3" t="e"/>', '<c r="C3"><v>8</v></c>'),
						cells(
							4,
							'<c r="B4" t="e"><f>IF(A1>0,1,2)</f><v>#REF!</v></c>',
							'<c r="C4"><v>9</v></c>'
						),
						cells(
							5,
							'<c r="B5" t="e"><f>IF(A1>0,"v>",2)</f><v>#NULL!</v></c>',
							'<c r="C5"><v>9</v></c>'
						)
					].join('')
				}
			])
		);
		expect(sheets.S.map((r) => [r.Rate, r.Next])).toEqual([
			['#ERROR!', 7],
			['#ERROR!', 8],
			['#REF!', 9],
			['#NULL!', 9]
		]);
		expect(texts('S').at(-1)).toEqual(['x', '#NULL!', '9']);
	});

	it('reads hours past a day as a length of time, as many days as they are', async () => {
		const { sheets, texts, rows, optionsOf } = await shown(
			book({
				Hours: [
					['Person', 'Week', 'Run'],
					['Ann', [1.5625, '[h]:mm'], [1.5, '[h]:mm:ss']],
					['Ben', [0.3125, '[h]:mm'], [0, '[h]:mm:ss']],
					// Around day 60, where Excel counts a day that never was.
					['Cleo', [59.5, '[h]:mm'], [60.5, '[mm]:ss']]
				]
			})
		);
		expect(sheets.Hours).toEqual([
			{ Person: 'Ann', Week: 'PT37H30M', Run: 'PT36H' },
			{ Person: 'Ben', Week: 'PT7H30M', Run: 'PT0S' },
			{ Person: 'Cleo', Week: 'PT1428H', Run: 'PT1452H' }
		]);
		expect(texts('Hours')).toEqual([
			['Ann', '37:30', '36:00:00'],
			['Ben', '7:30', '0:00:00'],
			['Cleo', '1428:00', '87120:00']
		]);
		const week = columnReads(rows('Hours'), 'Week', optionsOf('Hours', 'Week'));
		const total = aggregate(rows('Hours'), 'Week', 'sum', week);
		expect(
			formatDerived(
				'Week',
				total as number,
				sampleOf(rows('Hours'), columnKey('Week'), week),
				undefined,
				{ locale: 'en-US' },
				optionsOf('Hours', 'Week')
			).text
		).toBe('1473:00');
	});

	it('shows an error as written, and a total leaves it out', async () => {
		const { rows, texts, optionsOf } = await shown(
			book({
				S: [
					['Product', 'Margin'],
					['Desk', [0.25, '0%']],
					['Lamp', '#DIV/0!'],
					['Rug', '#N/A']
				]
			})
		);
		expect(texts('S').map((r) => r[1])).toEqual(['25%', '#DIV/0!', '#N/A']);
		const reads = columnReads(rows('S'), 'Margin', optionsOf('S', 'Margin'));
		expect(aggregate(rows('S'), 'Margin', 'sum', reads)).toBe(0.25);
		expect(leftOutOf(rows('S'), 'Margin', 'sum', reads)?.values).toEqual([
			'#DIV/0!'
		]);
	});

	it('shows a number no date can be as the number, beside the dates', async () => {
		const { sheets, read } = await shown(
			book({
				S: [
					['Order', 'Due'],
					['A-1', [46023, 'yyyy-mm-dd']],
					['A-2', [20260115000, 'yyyy-mm-dd']],
					['A-3', [-5, 'yyyy-mm-dd']]
				]
			})
		);
		expect(read.error).toBeUndefined();
		expect(sheets.S.map((r) => r.Due)).toEqual(['2026-01-01', 20260115000, -5]);
	});

	it('gives a repeated heading a name no other heading has', async () => {
		const { sheets } = await shown(
			book({
				S: [
					['Order', 'Amount', 'Amount', 'Amount 2'],
					['A-1', [100], [7], [900]]
				]
			})
		);
		expect(sheets.S[0]).toEqual({
			Order: 'A-1',
			Amount: 100,
			'Amount 3': 7,
			'Amount 2': 900
		});
	});
});

describe('what the sender hid', () => {
	const staff: Cell[][] = [
		['Name', 'Salary', 'Team'],
		['Ann', [4200, '#,##0'], 'Sales'],
		['Test', [0, '#,##0'], 'none']
	];

	it('shows faded, its heading saying so, and the notice counts it', async () => {
		const { cell, read, optionsOf } = await shown(
			book(
				{ Staff: staff, Lookup: [['Key'], ['a']] },
				{
					Staff: { hiddenColumns: [2], hiddenRows: [3] },
					Lookup: { hidden: true }
				}
			)
		);
		expect(cell('Staff', 0, 'Salary')).toMatchObject({
			text: '4,200',
			hidden: true
		});
		expect(cell('Staff', 1, 'Name').hidden).toBe(true);
		expect(cell('Staff', 0, 'Name').hidden).toBeUndefined();
		expect(optionsOf('Staff', 'Salary')?.label).toBe('Salary (hidden)');
		expect(read.auiOptions?.['$.Lookup'].label).toBe('Lookup (hidden)');
		expect(fileWarnings('book.xlsx', read)).toEqual([
			'book.xlsx: Hidden in Excel, shown here: 1 sheet, 1 column, and 1 row.'
		]);
	});

	it('numbers a hidden row of a grid with the word', async () => {
		const { texts } = await shown(
			book(
				{ S: [['Title'], ['x', [1]], ['y', [2]]] },
				{ S: { hiddenRows: [2] } }
			)
		);
		expect(texts('S').map((r) => r[0])).toEqual(['1', '2 (hidden)', '3']);
	});
});

describe('sheets', () => {
	it('keep their order where their names are years', async () => {
		const sheet = (name: string) => ({
			name,
			rows: `<row r="1">${textCell('A1', 'x')}</row>`
		});
		const { read } = await shown(
			buildXlsx(['Summary', '2026', '2025'].map(sheet))
		);
		expect(entriesInOrder(read.value!).map(([name]) => name)).toEqual([
			'Summary',
			'2026',
			'2025'
		]);
	});
});
