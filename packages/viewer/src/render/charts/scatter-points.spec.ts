import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { describe, expect, it } from 'vitest';
import { SCATTER_SERIES, samplePoints, scatterPoints } from './scatter-points';

const [X, Y, C] = ['x', 'y', 'c'].map(columnKey);
const row = (i: number, cells: Record<string, unknown>): Row => ({
	key: i,
	cells
});
const label = (r: Row) => String(r.key);

describe('scatterPoints', () => {
	it('a dot per row with a number in both columns', () => {
		const rows = [
			row(0, { x: 1, y: 2 }),
			row(1, { x: 'n/a', y: 3 }),
			row(2, { x: 4, y: null }),
			row(3, { x: 5, y: 6 })
		];
		const { points, series } = scatterPoints(rows, X, Y, {
			amountsOf: () => amountIn,
			labelOf: label,
			other: 'Other'
		});
		expect(points.map((p) => [p.x, p.y, p.label])).toEqual([
			[1, 2, '0'],
			[5, 6, '3']
		]);
		expect(series).toEqual([]);
	});

	it('colors by the commonest values first, the rest share "Other"', () => {
		const colors = 'aaaaabbbbcccdddeeffgh'.split('');
		const rows = colors.map((c, i) =>
			row(i, {
				x: i,
				y: i,
				c
			})
		);
		const { points, series } = scatterPoints(rows, X, Y, {
			amountsOf: () => amountIn,
			labelOf: label,
			colorOf: (r) => String(r.cells[C]),
			other: 'Other'
		});
		expect(series).toHaveLength(SCATTER_SERIES);
		expect(series).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'Other']);
		const slotOf = (c: string) => points[colors.indexOf(c)].series;
		expect(slotOf('a')).toBe(0);
		expect(slotOf('g')).toBe(SCATTER_SERIES - 1);
		expect(slotOf('h')).toBe(SCATTER_SERIES - 1);
	});
});

describe('samplePoints', () => {
	const dots = (n: number) =>
		Array.from({ length: n }, (_, i) => ({ x: i % 100, y: (i * 7) % 100 }));

	it('keeps every dot up to the limit', () => {
		const points = dots(50);
		expect(samplePoints(points, 50)).toBe(points);
	});

	it('draws at most the limit, spread over the whole table', () => {
		const shown = samplePoints(dots(10_000), 1000);
		expect(shown.length).toBeLessThanOrEqual(1000);
		expect(shown.length).toBeGreaterThan(990);
	});

	it('keeps the extremes and an outlier a stride would skip', () => {
		const points = dots(10_000);
		points[4321] = { x: 50, y: 10_000 };
		points[4322] = { x: -500, y: 50 };
		const shown = samplePoints(points, 1000);
		expect(shown).toContain(points[4321]);
		expect(shown).toContain(points[4322]);
		// In the table's order, so a dot keeps its place among the others.
		expect(shown.indexOf(points[4322])).toBe(shown.indexOf(points[4321]) + 1);
	});
});
