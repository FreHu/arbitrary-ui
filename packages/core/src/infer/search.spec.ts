import { describe, expect, it } from 'vitest';
import { filterRows, SearchIndex } from './search';
import { detectShape, type Row } from './shape';

const table = (data: unknown[]) => {
	const shape = detectShape(data);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	return shape;
};
const keys = (rows: Row[]) => rows.map((r) => r.key);
const O = { locale: 'en-US', timeZone: 'UTC' };

describe('SearchIndex', () => {
	const { rows, columns } = table(
		Array.from({ length: 1000 }, (_, i) => ({
			id: i,
			city: ['Brno', 'Praha'][i % 2],
			placed: new Date(Date.UTC(2026, i % 12, 15)).toISOString(),
			paid: i % 3 === 0
		}))
	);

	describe('built in steps', () => {
		const index = new SearchIndex(rows, columns, O);
		const atStart = index.progress;
		let steps = 0;
		index.step(() => ++steps >= 4); // the raw pass in, the shown one not yet
		const midway = index.progress;

		it('matches on raw text once the raw pass is in, and on shown text ("Jan 15") once that is', () => {
			expect(index.rawDone).toBe(true);
			expect(index.done).toBe(false);
			expect(index.matcher('brno').update()).toHaveLength(500);
			const jan = index.matcher('jan 15');
			expect(jan.update()).toHaveLength(0);
			index.step();
			expect(index.done).toBe(true);
			expect(keys(jan.update())).toEqual(
				keys(rows).filter((k) => Number(k) % 12 === 0)
			);
			expect(index.matcher('mar brno').update()).toHaveLength(84);
		});

		// After the test above finished building it.
		it('reports its progress, the shown pass weighing nine times the raw', () => {
			expect(atStart).toBe(0);
			expect(midway).toBeCloseTo(0.1);
			expect(index.progress).toBe(1);
		});
	});

	it('streams the same rows, in order, as a search built at once', () => {
		const index = new SearchIndex(rows, columns, O);
		const m = index.matcher('praha jan');
		let n = 0;
		while (!index.done) {
			index.step(() => ++n % 3 === 0);
			m.update();
		}
		expect(keys(m.update())).toEqual(
			keys(filterRows(rows.slice(), columns, 'praha jan', O))
		);
	});

	it('finds an amount only whole, a date by its words, text inside it, and true or false not at all', () => {
		const t = table([
			{
				id: 4,
				ref: 'A-4410',
				amount: 1830.91,
				at: '2026-03-04T10:00:00Z',
				paid: true
			},
			{
				id: 14,
				ref: 'B-1',
				amount: 4,
				at: '2024-01-15T10:00:00Z',
				paid: false
			},
			{
				id: 100064,
				ref: 'C-2',
				amount: 12.5,
				at: '2025-07-20T10:00:00Z',
				paid: true
			}
		]);
		const found = (q: string) =>
			keys(filterRows(t.rows, t.columns, q, O)).map(
				(k) => t.rows[Number(k)].cells.id
			);
		// A 4 as a whole value, or inside text (A-4410); not 14, 2024 or 100064.
		expect(found('4')).toEqual([4, 14]);
		// An order number whole; an amount as written or as shown.
		expect(found('100064')).toEqual([100064]);
		expect(found('1830.91')).toEqual([4]);
		expect(found('1,830.91')).toEqual([4]);
		// A date by the words it shows.
		expect(found('mar')).toEqual([4]);
		expect(found('2024')).toEqual([14]);
		// True and false show as an icon: nothing to find.
		expect(found('true')).toEqual([]);
		expect(found('yes')).toEqual([]);
	});

	it('finds a value by what its column’s options make it show: a renamed one by its name', () => {
		const t = table([
			{ id: 1, status: 'paid' },
			{ id: 2, status: 'refunded' }
		]);
		const options = new Map([['status', { values: { paid: 'Settled' } }]]);
		const found = (q: string) =>
			keys(filterRows(t.rows, t.columns, q, O, options));
		expect(found('settled')).toEqual([0]);
		// As written too: the file says paid.
		expect(found('paid')).toEqual([0]);
		expect(keys(filterRows(t.rows.slice(), t.columns, 'settled', O))).toEqual(
			[]
		);
	});

	it('a new query on a built index tests a few thousand rows at a time when told to stop', () => {
		const many = table(
			Array.from({ length: 20_000 }, (_, i) => ({
				id: i,
				city: ['Brno', 'Praha'][i % 2]
			}))
		);
		const index = new SearchIndex(many.rows, many.columns, O);
		index.step();
		const m = index.matcher('brno');
		expect(m.update(() => true)).toHaveLength(2048);
		expect(m.caughtUp).toBe(false);
		while (!m.caughtUp) m.update(() => true);
		expect(m.update()).toHaveLength(10_000);
	});
});
