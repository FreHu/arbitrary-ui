import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Label } from '@arbitrary-ui/core/infer/keys';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import type { ColumnKind } from '@arbitrary-ui/core/infer/table';
import { EN_UTC } from '@arbitrary-ui/core/infer/infer-testing';
import { formatValue, type Formatted } from '@arbitrary-ui/core/infer/values';
import { describe, expect, it, vi } from 'vitest';
import {
	copied,
	copyAsItems,
	copyRows,
	pickedColumns,
	pickedRows,
	pickFigures,
	shownCells,
	spreadsheetValueOf
} from './picked-copy';

const [NAME, PRICE, QTY] = ['name', 'price', 'qty'].map(columnKey);
const COLUMNS = [NAME, PRICE, QTY];
const HEADERS = ['Name', 'Price', 'Qty'] as Label[];
const row = (key: number, cells: Record<string, unknown>): Row => ({
	key,
	cells
});
const ROWS = [
	row(0, { name: 'Pen', price: 1.5, qty: 10 }),
	row(1, { name: 'Ink', price: 4, qty: null }),
	row(2, { name: 'Pad', price: 2.5, qty: 3 })
];

const kinds: Record<string, ColumnKind> = {
	name: 'other',
	price: 'measure',
	qty: 'measure'
};
const figures = (columns: typeof COLUMNS, rows = ROWS) =>
	pickFigures(rows, columns, {
		kindOf: (c) => kinds[c],
		optionsOf: () => undefined,
		readsOf: () => ({}),
		label: (fn) => fn,
		format: EN_UTC
	});

const shown = (of: Row[], columns = COLUMNS) =>
	shownCells(of, columns, {
		numeric: (c) => c !== NAME,
		formatted: (c, v, cells) => formatValue(c, v, cells, EN_UTC),
		locale: 'en-US',
		leaving: (rows) => rows
	});

const HIDDEN = columnKey('hidden');
const TABLE = {
	columns: COLUMNS,
	itemColumns: [NAME, HIDDEN, PRICE, QTY],
	labelOf: (c: ColumnKey) => HEADERS[COLUMNS.indexOf(c)] ?? 'Hidden',
	leaving: (of: Row[]) => of
};

describe('what picking takes', () => {
	it('takes the picked columns in the table’s order, with their headings, else every one of an item', () => {
		expect(pickedColumns(new Set([QTY, NAME]), TABLE)).toEqual({
			columns: [NAME, QTY],
			headers: ['Name', 'Qty'],
			leaving: expect.any(Function) as unknown
		});
		expect(pickedColumns(new Set(), TABLE).columns).toEqual(TABLE.itemColumns);
	});

	it('takes the picked rows, else every match once columns are picked', () => {
		const [first] = ROWS;
		expect(pickedRows([first], true, ROWS)).toEqual([first]);
		expect(pickedRows([], true, ROWS)).toBe(ROWS);
		expect(pickedRows([], false, ROWS)).toEqual([]);
	});

	it('copies the keyboard’s row when nothing is picked', () => {
		expect(copyRows([], ROWS[1])).toEqual([ROWS[1]]);
		expect(copyRows([], undefined)).toEqual([]);
		expect(copyRows([ROWS[0]], ROWS[1])).toEqual([ROWS[0]]);
	});
});

describe('pickFigures', () => {
	it('counts the filled cells, and sums up a block of one column of amounts', () => {
		const one = figures([NAME, PRICE]);
		expect(one.cells).toBe(6);
		expect(one.figures.map((f) => f.label)).toEqual([
			'sum',
			'avg',
			'min',
			'max'
		]);
		expect(one.figures[0].text).toBe('8.00');
	});

	it('counts alone over amounts of several columns, which add up to nothing', () => {
		expect(figures(COLUMNS)).toEqual({ cells: 8, figures: [] });
	});
});

describe('copies', () => {
	it('gives a spreadsheet moments, true or false, and numbers, an amount of money’s too', () => {
		const f = (over: Partial<Formatted> = {}): Formatted => ({
			...formatValue('v', '', undefined, EN_UTC),
			...over
		});
		expect(spreadsheetValueOf(3, f())).toBe(3);
		expect(spreadsheetValueOf('yes', f({ yes: true }))).toBe(true);
		expect(spreadsheetValueOf('00501', f())).toBeUndefined();
		expect(
			spreadsheetValueOf({ amount: '12.50', currencyCode: 'EUR' }, f())
		).toBe(12.5);
	});

	it('lists cells as shown, an empty one blank, numbers with their format', () => {
		const [cells] = shown([ROWS[1]]);
		expect(cells[0]).toMatchObject({ text: 'Ink', numeric: false });
		expect(cells[1]).toMatchObject({ text: '4.00', numeric: true, value: 4 });
		expect(cells[2]).toEqual({ text: '', numeric: true });
	});

	it('holds TSV of the values as written beside an HTML table as shown', () => {
		const block = pickedColumns(new Set([NAME, PRICE]), TABLE);
		const copy = copied([ROWS[0]], block, shown);
		expect(copy.text).toBe('Name\tPrice\nPen\t1.5\n');
		expect(copy.html).toContain('<table');
		expect(copy.html).toContain('Pen');
	});

	it('copies as each format the menu offers, JSON with null for a missing value', () => {
		const copyText = vi.fn();
		const block = pickedColumns(new Set([NAME, QTY]), TABLE);
		const items = copyAsItems([row(5, { name: 'Pen' })], block, {
			shown,
			copyTable: vi.fn(),
			copyText
		});
		const labels = items.flatMap((i) => ('label' in i ? [i.label] : []));
		expect(labels).toEqual([
			t('common.table'),
			'CSV',
			'TSV',
			'Markdown',
			t('table.copyMarkdownAsWritten'),
			'JSON',
			'HTML'
		]);
		const json = items.find((i) => 'label' in i && i.label === 'JSON');
		if (json && 'onclick' in json) json.onclick();
		expect(copyText).toHaveBeenCalledWith(
			'[\n  {\n    "name": "Pen",\n    "qty": null\n  }\n]'
		);
	});
});
