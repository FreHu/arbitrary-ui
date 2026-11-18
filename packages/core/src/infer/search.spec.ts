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

		it('matches on raw text once the raw pass is in, and on shown text ("Jan 15", "Yes") once that is', () => {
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
			expect(index.matcher('yes brno').update()).toHaveLength(167);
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
		const m = index.matcher('praha yes');
		let n = 0;
		while (!index.done) {
			index.step(() => ++n % 3 === 0);
			m.update();
		}
		expect(keys(m.update())).toEqual(
			keys(filterRows(rows.slice(), columns, 'praha yes', O))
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
