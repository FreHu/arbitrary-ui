import { describe, expect, it } from 'vitest';
import { axisTable, gridAxes } from './axes';

const grid = (h: number, w: number) =>
	Array.from({ length: h }, (_, i) =>
		Array.from({ length: w }, (_, j) => i * j)
	);

describe('grid axes', () => {
	it('sibling scales matching the height and width label the rows and columns', () => {
		const doc = {
			steps: [0, 50, 100],
			rates: [-1, -0.5, 0, 0.5],
			counts: grid(3, 4)
		};
		expect(gridAxes(doc.counts, 'counts', doc)).toEqual({
			rows: { key: 'steps', values: [0, 50, 100] },
			columns: { key: 'rates', values: [-1, -0.5, 0, 0.5] }
		});
	});
	it('needs both axes, each a rising or falling scale and the only one of its length', () => {
		const counts = grid(3, 4);
		expect(gridAxes(counts, 'counts', { steps: [0, 1, 2], counts })).toBe(
			undefined
		);
		expect(
			gridAxes(counts, 'counts', {
				steps: [0, 2, 1],
				rates: [1, 2, 3, 4],
				counts
			})
		).toBe(undefined);
		expect(
			gridAxes(counts, 'counts', {
				steps: [0, 1, 2],
				more: [5, 6, 7],
				rates: [1, 2, 3, 4],
				counts
			})
		).toBe(undefined);
	});
	it('as a table, the row axis leads and each column is headed by its axis value', () => {
		const t = axisTable(
			[
				[1, 2],
				[3, 4],
				[5, 6]
			],
			{
				rows: { key: 'steps', values: [0, 50, 100] },
				columns: { key: 'rates', values: [-0.5, 0.5] }
			},
			String
		);
		expect(t.columns).toEqual(['steps', '0', '1']);
		expect(t.rows[1]).toEqual({
			key: 1,
			cells: {
				steps: 50,
				0: 3,
				1: 4
			}
		});
		expect(t.labels).toEqual({ 0: '-0.5', 1: '0.5' });
	});
	it('a square grid is left alone, its axes could go either way', () => {
		const counts = grid(3, 3);
		expect(
			gridAxes(counts, 'counts', {
				a: [1, 2, 3],
				b: [4, 5, 6],
				counts
			})
		).toBe(undefined);
	});
	it('accepts ordered unique string labels on an axis, rejecting duplicates or blanks', () => {
		const doc = {
			days: ['Mon', 'Tue', 'Wed'],
			hours: [0, 1, 2, 3],
			errors: grid(3, 4)
		};
		const axes = gridAxes(doc.errors, 'errors', doc);
		expect(axes).toEqual({
			rows: { key: 'days', values: ['Mon', 'Tue', 'Wed'] },
			columns: { key: 'hours', values: [0, 1, 2, 3] }
		});
		expect(
			gridAxes(doc.errors, 'errors', {
				days: ['Mon', 'Mon', 'Wed'],
				hours: doc.hours,
				errors: doc.errors
			})
		).toBe(undefined);
		expect(
			gridAxes(doc.errors, 'errors', {
				days: ['Mon', '', 'Wed'],
				hours: doc.hours,
				errors: doc.errors
			})
		).toBe(undefined);
		const t = axisTable(doc.errors, axes!, String);
		expect(t.rows[0].cells.days).toBe('Mon');
	});
});
