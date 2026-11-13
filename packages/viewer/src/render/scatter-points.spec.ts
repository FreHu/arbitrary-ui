import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { describe, expect, it } from 'vitest';
import { SCATTER_SERIES, scatterPoints } from './scatter-points';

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
			labelOf: label,
			other: 'Other'
		});
		expect(points.map((p) => [p.x, p.y, p.label])).toEqual([
			[1, 2, '0'],
			[5, 6, '3']
		]);
		expect(series).toEqual([]);
	});

	it('colours by the commonest values first, the rest share "Other"', () => {
		const colours = 'aaaaabbbbcccdddeeffgh'.split('');
		const rows = colours.map((c, i) =>
			row(i, {
				x: i,
				y: i,
				c
			})
		);
		const { points, series } = scatterPoints(rows, X, Y, {
			labelOf: label,
			colourOf: (r) => String(r.cells[C]),
			other: 'Other'
		});
		expect(series).toHaveLength(SCATTER_SERIES);
		expect(series).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'Other']);
		const slotOf = (c: string) => points[colours.indexOf(c)].series;
		expect(slotOf('a')).toBe(0);
		expect(slotOf('g')).toBe(SCATTER_SERIES - 1);
		expect(slotOf('h')).toBe(SCATTER_SERIES - 1);
	});
});
