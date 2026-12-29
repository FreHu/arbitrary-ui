// Formulas a script wrote without a result, from the file to what a table and its totals say of them.
import { install } from '@arbitrary-ui/core/plugins';
import { beforeAll, describe, expect, it } from 'vitest';
import {
	aggregate,
	columnReads,
	leftOutOf,
	sortRows
} from '@arbitrary-ui/core/infer/table';
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import {
	comparisonOf,
	markdownOf,
	patchText
} from '@arbitrary-ui/core/infer/patch';
import { placeCellLooks } from '@arbitrary-ui/core/infer/place-cell-looks';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import { fileWarnings } from '@arbitrary-ui/core/input/file-warnings';
import { spreadsheetsCore } from '../core';
import { shown } from './shown-testing';
import { relativeFormula, shiftedFormula } from './formula-text';
import { buildXlsx, numberCell, textCell } from './xlsx-build';

beforeAll(() => install(spreadsheetsCore));

const cell = (ref: string, inner: string, tag = '') =>
	`<c r="${ref}"${tag}>${inner}</c>`;

/** Builds a sheet S from its rows' cells. */
const sheet = (...rows: string[]) =>
	buildXlsx([
		{
			name: 'S',
			rows: rows.map((r, i) => `<row r="${i + 1}">${r}</row>`).join('')
		}
	]);

const head = textCell('A1', 'item') + textCell('B1', 'qty');
const total = textCell('C1', 'total');
const line = (row: number, qty: number, c: string) =>
	textCell(`A${row}`, `Item ${row}`) + numberCell(`B${row}`, String(qty)) + c;

const orders = sheet(
	head + total,
	line(2, 1, cell('C2', '<f>B2*10</f><v></v>')),
	line(3, 2, cell('C3', '<f>B3*10</f>')),
	line(4, 3, cell('C4', '<f>B4*10</f><v>30</v>'))
);

describe('a formula without a saved result', () => {
	it('keeps its column, shows as written and holds no value', async () => {
		const { sheets, cell } = await shown(orders);
		expect(sheets.S.map((r) => r.total)).toEqual([null, null, 30]);
		expect(cell('S', 0, 'total')).toMatchObject({
			kind: 'null',
			text: '=B2*10'
		});
		expect(cell('S', 2, 'total').text).toBe('30');
	});

	it('shows under an option the reader sets for its column, unless that masks it', async () => {
		const money = await shown(orders, { total: { format: 'money' } });
		expect(money.cell('S', 0, 'total').text).toBe('=B2*10');
		const masked = await shown(orders, { total: { mask: 'redact' } });
		expect(masked.cell('S', 0, 'total').text).not.toContain('B2');
	});

	it('is left out of a total and sorted as an empty cell', async () => {
		const { rows, optionsOf } = await shown(orders);
		const all = rows('S');
		const reads = columnReads(all, 'total', optionsOf('S', 'total'));
		expect(aggregate(all, 'total', 'sum', reads)).toBe(30);
		expect(leftOutOf(all, 'total', 'sum', reads)).toEqual({
			count: 2,
			of: 3,
			values: ['=B2*10', '=B3*10'],
			more: 0
		});
		expect(leftOutOf(all, 'total', 'count', reads)).toBeUndefined();
		for (const dir of ['asc', 'desc'] as const)
			expect(sortRows(all, 'total', dir, reads).map((r) => r.key)).toEqual([
				2, 0, 1
			]);
	});

	it('is counted for the notice above the workbook', async () => {
		const { read } = await shown(orders);
		expect(read.leftOut).toEqual({ sheets: [], formulas: 2 });
		expect(fileWarnings('orders.xlsx', { leftOut: read.leftOut })).toEqual([
			'orders.xlsx: 2 formulas have no saved results. The cells show the formulas, and totals leave them out. To add the results, open the file in a spreadsheet program and save it.'
		]);
	});

	it('shows in a sheet that is no table, in a heading and as all a row holds', async () => {
		const { sheets, texts } = await shown(
			sheet(
				textCell('A1', 'Report'),
				'',
				textCell('A3', 'Sum') + cell('B3', '<f>SUM(1,2)</f>'),
				cell('C4', '<f>TODAY()</f>')
			)
		);
		expect(sheets.S).toHaveLength(4);
		expect(texts('S').slice(2)).toEqual([
			['3', 'Sum', '=SUM(1,2)'],
			['4', '=TODAY()']
		]);
		const headed = await shown(
			sheet(
				textCell('A1', 'item') + cell('B1', '<f>"Q"&amp;1</f>'),
				textCell('A2', 'Desk') + numberCell('B2', '4')
			)
		);
		expect(headed.sheets.S).toEqual([{ item: 'Desk', '="Q"&1': 4 }]);
	});

	it('tells a saved empty text and an error from no result', async () => {
		const { sheets, read } = await shown(
			sheet(
				head + total,
				line(2, 1, cell('C2', '<f>""</f><v></v>', ' t="str"')),
				line(3, 1, cell('C3', '<f>1/0</f><v>#DIV/0!</v>', ' t="e"'))
			)
		);
		expect(sheets.S[0].total ?? '').toBe('');
		expect(sheets.S[1].total).toBe('#DIV/0!');
		expect(read.leftOut).toBeUndefined();
	});

	it('reads letters outside ASCII, cells without a place and a shared formula', async () => {
		const { texts } = await shown(
			sheet(
				head + total,
				'<c><v>1</v></c><c><v>2</v></c><c><f t="shared" ref="C2:C3" si="0">Umsätze!A2&amp;"–"&amp;$B2</f></c>',
				line(3, 1, cell('C3', '<f t="shared" si="0"/><v></v>'))
			)
		);
		expect(texts('S').map((r) => r.at(-1))).toEqual([
			'=Umsätze!A2&"–"&$B2',
			'=Umsätze!A3&"–"&$B3'
		]);
	});

	it('stays out of a page where its column is masked', async () => {
		const { read } = await shown(orders);
		const hidden = new HiddenValues();
		hidden.addFields({ total: { mask: 'redact' } });
		const kept = JSON.stringify(hidden.inOptions(read.auiOptions!));
		expect(JSON.stringify(read.auiOptions)).toContain('B2*10');
		expect(kept).not.toContain('B2*10');
	});
});

describe('two workbooks with formulas without results', () => {
	/** Compares two sheets, as files opened together are, and lists the differences as they are copied. */
	async function compared(
		before: string[],
		after: string[],
		options: AuiOptions = {}
	) {
		const files = await Promise.all(
			[before, after].map((rows, i) =>
				readFile(new File([sheet(...rows)], ['a.xlsx', 'b.xlsx'][i]))
			)
		);
		const c = openTogether(
			files.map((r) => ({
				name: r.name,
				text: r.decoded.text,
				auiOptions: r.auiOptions,
				fromBytes: true
			}))
		);
		const stated = c.statedIn('en');
		const value = placeCellLooks(parseResponse(c.text).value, [], stated);
		const auiOptions = { ...c.optionsIn('en'), ...options };
		const found = comparisonOf(masked(value, auiOptions), auiOptions, stated)!;
		return {
			changes: found.changes,
			list: markdownOf(found.changes, found),
			patch: JSON.parse(patchText(found.changes)) as unknown[]
		};
	}
	const f = (ref: string, formula: string) => cell(ref, `<f>${formula}</f>`);
	const first = line(2, 1, f('C2', 'B2*10'));

	it('differ where the formulas do, and each side says its own', async () => {
		const { changes, list, patch } = await compared(
			[head + total, first, line(3, 2, f('C3', 'B3*10'))],
			[head + total, line(2, 1, f('C2', 'B2*20')), line(3, 2, f('C3', 'B3*10'))]
		);
		expect(changes).toHaveLength(1);
		expect(list).toContain('=B2*10');
		expect(list).toContain('=B2*20');
		expect(patch).toEqual([
			{ op: 'replace', path: '/S/0/total', value: null, text: '=B2*20' }
		]);
	});

	it('differ where one has a value, an empty text too', async () => {
		for (const now of [
			numberCell('C2', '10'),
			cell('C2', '<f>""</f><v></v>', ' t="str"')
		]) {
			const { changes, list } = await compared(
				[head + total, first],
				[head + total, line(2, 1, now)]
			);
			expect(changes).toHaveLength(1);
			expect(list).toContain('=B2*10');
		}
	});

	it('are the same where a row moved and its formula with it', async () => {
		const { changes } = await compared(
			[head + total, textCell('A2', 'Desk') + f('C2', 'B2*10')],
			[
				head + total,
				textCell('A2', 'Lamp') + f('C2', 'B2*10'),
				textCell('A3', 'Desk') + f('C3', 'B3*10')
			]
		);
		expect(changes.map((c) => c.op)).toEqual(['add']);
	});

	it('hide a masked formula, and still say that it changed', async () => {
		const { changes, list } = await compared(
			[head + total, first],
			[head + total, line(2, 1, f('C2', 'B2*20'))],
			{ total: { mask: 'ends' } }
		);
		expect(changes).toHaveLength(1);
		expect(list).not.toContain('B2');
		expect(list).not.toContain('20');
	});
});

describe('relativeFormula', () => {
	it('reads the same where a formula was filled down, and names fixed cells as such', () => {
		expect(relativeFormula('B2*$C$1', 1, 3)).toBe('R[0]C[-2]*R1C3');
		expect(relativeFormula('B3*$C$1', 2, 3)).toBe('R[0]C[-2]*R1C3');
		expect(relativeFormula('SUM(A:A)+SUM(2:$3)&"A1"', 1, 1)).toBe(
			'SUM(C[-1]:C[-1])+SUM(R[0]:R3)&"A1"'
		);
	});
});

describe('shiftedFormula', () => {
	it.each([
		['B2*$C$2+D$2+$E2', 'C4*$C$2+E$2+$E4'],
		['SUM(A1:B2)&"A1"', 'SUM(B3:C4)&"A1"'],
		["'A1'!A1+LOG10(A1)", "'A1'!B3+LOG10(B3)"],
		['T[Q1]+Q1!A1+SUM(A:A)+SUM(2:$3)', 'T[Q1]+Q1!B3+SUM(B:B)+SUM(4:$3)']
	])('moves %s', (from, to) => {
		expect(shiftedFormula(from, 2, 1)).toBe(to);
	});

	it('says where a reference leaves the sheet', () => {
		expect(shiftedFormula('A1', -1, 0)).toBe('#REF!');
	});
});
