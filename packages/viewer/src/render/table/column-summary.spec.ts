import { describe, expect, it } from 'vitest';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import type { ColumnKind } from '@arbitrary-ui/core/infer/table';
import { dateReader } from '@arbitrary-ui/core/infer/values/dates';
import { columnSummaryRows } from './column-summary';

const rowsOf = (list: Record<string, unknown>[]): Row[] =>
	list.map((cells, key) => ({ key, cells }));

/** Sums up `rows` with each figure written as `<column>=<figure>`, so a test sees which column wrote it. */
function summary(
	rows: Row[],
	kinds: Record<string, ColumnKind>,
	currencies: (
		c: ColumnKey
	) => { currency: string; rows: Row[] }[] | undefined = () => undefined
) {
	return columnSummaryRows({
		rows,
		columns: Object.keys(kinds).map(columnKey),
		labelOf: (c) => c.toUpperCase(),
		kindOf: (c) => kinds[c],
		readsOf: (c) =>
			kinds[c] === 'date' ? { dates: dateReader(keyWords(c), undefined) } : {},
		text: (c, v) => `${c}=${v}`,
		currencies,
		labelIn: (c, currency) => `${c.toUpperCase()} in ${currency}`
	});
}

describe('columnSummaryRows', () => {
	it('reads dates written as digits as the days they are', () => {
		const [row] = summary(
			rowsOf([{ order_date: '20231231' }, { order_date: '20240102' }]),
			{ order_date: 'date' }
		);
		expect(row.cells).toMatchObject({
			min: 'order_date=2023-12-31',
			median: 'order_date=2024-01-01',
			max: 'order_date=2024-01-02'
		});
	});

	it('counts the values, the empty ones and the different ones, as numbers', () => {
		const [row] = summary(
			rowsOf([
				{ city: 'Brno' },
				{ city: 'Brno' },
				{ city: 'Praha' },
				{ city: '' },
				{ city: null },
				{}
			]),
			{ city: 'other' }
		);
		expect(row).toEqual({
			key: 'city',
			cells: { column: 'CITY', count: 3, empty: 3, distinct: 2 }
		});
	});

	it("writes an amount column's figures as the column writes them, a decimal more than its values have", () => {
		const [row] = summary(rowsOf([{ n: 1 }, { n: 2 }, { n: 2 }]), {
			n: 'measure'
		});
		expect(row.cells).toMatchObject({
			count: 3,
			mean: 'n=1.7',
			min: 'n=1',
			median: 'n=2',
			max: 'n=2'
		});
		for (const f of ['stdev', 'q1', 'q3']) expect(row.cells[f]).toMatch(/^n=/);
	});

	it('reads amounts written with their currency', () => {
		const [row] = summary(
			rowsOf([
				{ price: { amount: 10, currency: 'EUR' } },
				{ price: { amount: 30, currency: 'EUR' } }
			]),
			{ price: 'measure' }
		);
		expect(row.cells).toMatchObject({
			mean: 'price=20',
			min: 'price=10',
			max: 'price=30'
		});
	});

	it('gives dates their earliest, quartiles, median and latest as moments, no mean or deviation', () => {
		const [row] = summary(
			rowsOf([{ at: '2026-01-01T00:00:00Z' }, { at: '2026-01-03T00:00:00Z' }]),
			{ at: 'date' }
		);
		expect(row.cells).toMatchObject({
			min: 'at=2026-01-01T00:00:00.000Z',
			median: 'at=2026-01-02T00:00:00.000Z',
			max: 'at=2026-01-03T00:00:00.000Z'
		});
		expect(row.cells).not.toHaveProperty('mean');
		expect(row.cells).not.toHaveProperty('stdev');
	});

	it('writes the figures of days as days, and of times with no zone with none', () => {
		const median = (...values: string[]) =>
			summary(rowsOf(values.map((at) => ({ at }))), { at: 'date' })[0].cells
				.median;
		expect(median('2026-01-01', '2026-01-03')).toBe('at=2026-01-02');
		expect(median('2026-01-31T23:30:00')).toBe('at=2026-01-31T23:30:00.000');
	});

	it('gives a column of other values its counts alone', () => {
		const [row] = summary(rowsOf([{ n: 1 }, { n: 2 }]), { n: 'other' });
		expect(Object.keys(row.cells)).toEqual([
			'column',
			'count',
			'empty',
			'distinct'
		]);
	});

	it('gives a row per currency for amounts in several, each over its own rows', () => {
		const rows = rowsOf([
			{ amount: 10, currency: 'CZK' },
			{ amount: 20, currency: 'EUR' },
			{ amount: 30, currency: 'CZK' },
			{ amount: 5 }
		]);
		const parts = [
			{ currency: 'CZK', rows: [rows[0], rows[2]] },
			{ currency: 'EUR', rows: [rows[1]] },
			{ currency: '', rows: [rows[3]] }
		];
		const out = summary(rows, { amount: 'measure', currency: 'other' }, (c) =>
			c === 'amount' ? parts : undefined
		);
		expect(out.map((r) => [r.key, r.cells.column, r.cells.mean])).toEqual([
			['amount\u0000CZK', 'AMOUNT in CZK', 'amount=20'],
			['amount\u0000EUR', 'AMOUNT in EUR', 'amount=20'],
			// Rows naming no currency keep the column's own name.
			['amount\u0000', 'AMOUNT', 'amount=5'],
			['currency', 'CURRENCY', undefined]
		]);
	});
});
