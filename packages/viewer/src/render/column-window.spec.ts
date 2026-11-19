import { describe, expect, it } from 'vitest';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import {
	columnStrip,
	columnWindow,
	estimateWidth,
	sameStrip,
	WINDOW_FROM
} from './column-window';

/** Holds ten columns of 100 px after a 50 px lead (index and pinned columns). */
const widths = Array(10).fill(100);

describe('the columns a wide table renders', () => {
	it('at the start: those in view plus the margin, the rest a spacer after', () => {
		// View 0..300, margin 100: columns spanning 50..400 are 0-3.
		expect(columnWindow(widths, 0, 300, 50, 100)).toEqual({
			start: 0,
			end: 4,
			before: 0,
			after: 600
		});
	});
	it('scrolled: a spacer before for the columns passed', () => {
		// View 500..800, margin 100: 400..900 overlaps columns 3-8 (column j spans 50+100j..150+100j).
		expect(columnWindow(widths, 500, 300, 50, 100)).toEqual({
			start: 3,
			end: 9,
			before: 300,
			after: 100
		});
	});
	it('the spacers and rendered columns add up to the whole width', () => {
		for (const scroll of [0, 137, 420, 777, 1000]) {
			const w = columnWindow(widths, scroll, 250, 50, 80);
			const shown = widths.slice(w.start, w.end).reduce((a, b) => a + b, 0);
			expect(w.before + shown + w.after).toBe(1000);
		}
	});
	it('scrolled past the end: nothing left to render', () => {
		const w = columnWindow(widths, 5000, 300, 50, 100);
		expect(w.end - w.start).toBe(0);
		expect(w.before + w.after).toBe(1000);
	});
});

describe('the columns rows render', () => {
	const keys = (n: number) =>
		Array.from({ length: n }, (_, i) => columnKey(`c${i}`));
	const never = () => {
		throw new Error('read for a narrow table');
	};

	it('a narrow table: all of them, pinned ones split off, without reading the view', () => {
		const s = columnStrip(keys(5), 1, 1, never, never);
		expect(s).toMatchObject({
			windowed: false,
			lead: ['c0'],
			shown: ['c1', 'c2', 'c3'],
			trail: ['c4'],
			start: 1,
			trailStart: 4,
			before: 0,
			after: 0
		});
	});

	it('a wide table: the window near the view, spacers for the rest', () => {
		const s = columnStrip(
			keys(WINDOW_FROM + 6),
			1,
			0,
			() => 100,
			() => ({
				scrollLeft: 0,
				width: 300
			})
		);
		expect(s.windowed).toBe(true);
		expect(s.lead).toEqual(['c0']);
		expect(s.shown[0]).toBe('c1');
		expect(s.shown.length).toBeLessThan(WINDOW_FROM);
		expect(s.after).toBeGreaterThan(0);
	});

	it('the same cells count as the same strip, a scroll that moves the window not', () => {
		const wide = (scrollLeft: number) =>
			columnStrip(
				keys(WINDOW_FROM + 20),
				0,
				0,
				() => 100,
				() => ({
					scrollLeft,
					width: 300
				})
			);
		expect(sameStrip(wide(0), wide(0))).toBe(true);
		expect(sameStrip(wide(0), wide(1500))).toBe(false);
		expect(sameStrip(undefined, wide(0))).toBe(false);
	});
});

describe('a column’s width before it is measured', () => {
	it('fits its heading or its longest sampled value, whichever is wider', () => {
		expect(estimateWidth('ID', [1, 22, 333])).toBeLessThan(
			estimateWidth('ID', ['a much longer value here'])
		);
		expect(estimateWidth('A very long column heading', [1])).toBeGreaterThan(
			estimateWidth('Id', [1])
		);
	});
	it('caps a long value: such a cell wraps or clips', () => {
		expect(estimateWidth('Note', ['x'.repeat(500)])).toBe(
			estimateWidth('Note', ['x'.repeat(40)])
		);
	});
});
