import { describe, expect, it } from 'vitest';
import {
	barLayout,
	barParts,
	PART_GAP,
	PLOT,
	TOP,
	type BarLayoutInput
} from './bar-layout';
import { stackOf } from './stack-testing';

const MONTHS = ['Jul', 'Aug', 'Sep'];

/** Lays out `series` over MONTHS with a plain width of 400 and 7 pixels a character. */
function layout(
	series: Record<string, number[]>,
	over: Partial<BarLayoutInput> = {}
) {
	const stack = stackOf(MONTHS, series);
	return barLayout({
		bars: stack.bars,
		lines: [],
		vertical: true,
		of: 1,
		valueTitle: '',
		categoryTitle: '',
		width: 400,
		trackX: 100,
		trackW: 200,
		measure: (s) => s.length * 7,
		format: String,
		...over
	});
}

describe('barParts', () => {
	it('sizes parts by value with a gap between, leaving zero parts out', () => {
		const parts = barParts([10, 0, 30], 100);
		expect(parts.map((p) => p.j)).toEqual([0, 2]);
		const room = 100 - PART_GAP;
		expect(parts[0].size).toBeCloseTo(room / 4);
		expect(parts[1].offset).toBeCloseTo(room / 4 + PART_GAP);
		expect(parts[1].size).toBeCloseTo((room * 3) / 4);
	});

	it('gives no part a negative size when the length is shorter than the gaps', () => {
		expect(barParts([1, 1, 1], 1).every((p) => p.size === 0)).toBe(true);
	});
});

describe('barLayout, columns', () => {
	it('draws a column in proportion to its value over the plot', () => {
		const { boxes } = layout({ Orders: [250, 500, 1000] });
		expect(boxes[2].h).toBeCloseTo(PLOT);
		expect(boxes[1].h).toBeCloseTo(PLOT / 2);
		expect(boxes[0].y + boxes[0].h).toBeCloseTo(TOP + PLOT);
	});

	it('puts a line point at the middle of its group, on the bars’ scale', () => {
		const l = layout(
			{ Orders: [100, 200, 300] },
			{ lines: [{ values: [300, 400, 100] }] }
		);
		const [a, , c] = l.boxes;
		expect(l.point(0, 300).x).toBeCloseTo(a.x + a.w / 2);
		expect(l.point(0, 300).y).toBeCloseTo(c.y);
		expect(l.point(1, 400).y).toBeCloseTo(TOP);
		expect(
			l.linePoints({ values: [300, 400, 100, 999] }).split(' ')
		).toHaveLength(3);
	});

	it('stacks the parts above zero up from it and those below down from it, each the first nearest zero', () => {
		const l = layout({
			Web: [300, 300, 300],
			Returns: [-100, -100, -100],
			Fees: [-50, -50, -50]
		});
		// Each month: one box up to 300 and one down to −150; the axis reaches both, labeled at both ends.
		expect(l.boxes.filter((b) => b.group === 0)).toHaveLength(2);
		expect(l.lo).toBeLessThan(0);
		expect(l.scaleRoom).toBeGreaterThan(0);
		const zero = TOP + PLOT * (1 - l.at(0) / 100);
		const [up, down] = l.boxes;
		expect(up.y + up.h).toBeCloseTo(zero);
		expect(down.y).toBeCloseTo(zero);
		expect(down.h).toBeCloseTo(up.h / 2);
		// Returns sits next to zero, Fees under it.
		const [returns, fees] = down.parts;
		expect([returns.j, fees.j]).toEqual([1, 2]);
		expect(returns.y).toBeCloseTo(zero);
		expect(fees.y).toBeGreaterThan(returns.y + returns.h);
	});

	it('draws several series side by side within a group', () => {
		const { boxes } = layout(
			{ Web: [100, 200, 300], Phone: [50, 100, 300] },
			{ of: 2 }
		);
		expect(boxes).toHaveLength(6);
		expect(boxes[1].x).toBeGreaterThan(boxes[0].x + boxes[0].w - 0.5);
		expect(boxes[0].h).toBeCloseTo(boxes[1].h * 2);
		expect(boxes[0].parts.map((p) => p.j)).toEqual([0]);
		expect(boxes[1].parts.map((p) => p.j)).toEqual([1]);
	});

	it('draws a negative value below the base', () => {
		const { boxes } = layout(
			{ Web: [100, 200, 300], Refunds: [-50, 0, 0] },
			{ of: 2 }
		);
		expect(boxes[1].y).toBeGreaterThan(boxes[0].y + boxes[0].h - 0.5);
		expect(boxes[1].clip.y).toBeLessThan(boxes[1].y);
	});

	it('stacks a group’s parts bottom up', () => {
		const { boxes } = layout({ Web: [100, 200, 300], Phone: [50, 100, 300] });
		const [first, second] = boxes[0].parts;
		expect(second.y + second.h).toBeLessThanOrEqual(first.y + 0.5);
	});

	it('thins out labels that would run into each other', () => {
		const wide = layout({ Orders: [1, 2, 3] }, { measure: () => 1000 });
		expect(wide.every).toBeGreaterThan(1);
		expect(layout({ Orders: [1, 2, 3] }).every).toBe(1);
	});

	it('reserves room for a value axis title and for the title under the columns', () => {
		const plain = layout({ Orders: [1, 2, 3] });
		const titled = layout(
			{ Orders: [1, 2, 3] },
			{ valueTitle: 'Orders', categoryTitle: 'Month' }
		);
		expect(titled.plotX).toBeGreaterThan(plain.plotX);
		expect(titled.height).toBeGreaterThan(plain.height);
	});
});

describe('barLayout, range', () => {
	const orders = [250, 500, 800];

	it('draws on the range it is given when every value fits', () => {
		const l = layout({ Orders: orders }, { range: { min: 0, max: 1000 } });
		expect(l.hi).toBe(1000);
		expect(l.boxes[1].h).toBeCloseTo(PLOT / 2);
		expect(l.fixed).toBeTruthy();
	});

	it('keeps the range a bar goes past, cutting the bar at its top and saying so', () => {
		const l = layout(
			{ Orders: [300, 1450, 900] },
			{ range: { min: 0, max: 1200 } }
		);
		expect(l.hi).toBe(1200);
		expect(l.boxes[0].h).toBeCloseTo(PLOT / 4);
		expect(l.boxes[1]).toMatchObject({
			h: PLOT,
			y: TOP,
			cut: 'above',
			value: 1450
		});
		expect(l.boxes[2].cut).toBeUndefined();
		expect(l.outside).toEqual([{ value: 1450, cut: 'above', group: 1 }]);
	});

	it('keeps the range a bar falls below, the bar cut to nothing at the range’s start', () => {
		const l = layout(
			{ Orders: [600, 800, 1000] },
			{ range: { min: 700, max: 1000 } }
		);
		expect(l.lo).toBe(700);
		expect(l.boxes[0]).toMatchObject({ h: 0, cut: 'below', value: 600 });
		expect(l.boxes[2].h).toBeCloseTo(PLOT);
		expect(l.outside).toEqual([{ value: 600, cut: 'below', group: 0 }]);
	});

	it('cuts a line’s point past the range at its edge', () => {
		const l = layout(
			{ Orders: [300, 600, 900] },
			{ range: { min: 0, max: 1000 }, lines: [{ values: [400, 1200, 800] }] }
		);
		expect(l.hi).toBe(1000);
		expect(l.linePoints({ values: [400, 1200, 800] }).split(' ')[1]).toBe(
			`${l.middle(1)},${TOP}`
		);
		expect(l.outside).toEqual([
			{ value: 1200, cut: 'above', group: 1, line: 0 }
		]);
	});

	it('cuts bars across at the range’s end too', () => {
		const l = layout(
			{ Orders: [350, 40, 520] },
			{ vertical: false, range: { min: 100, max: 600 } }
		);
		expect(l.boxes[1]).toMatchObject({ w: 0, cut: 'below' });
		expect(l.boxes[2].cut).toBeUndefined();
		expect(l.outside).toEqual([{ value: 40, cut: 'below', group: 1 }]);
	});

	it('cuts nothing where every value fits', () => {
		expect(
			layout({ Orders: orders }, { range: { min: 0, max: 1000 } }).outside
		).toEqual([]);
	});

	it('ignores an empty or backwards range', () => {
		expect(
			layout({ Orders: orders }, { range: { min: 5, max: 5 } }).fixed
		).toBeUndefined();
		expect(
			layout({ Orders: orders }, { range: { min: 9, max: 1 } }).fixed
		).toBeUndefined();
	});

	it('starts the bars at the range’s lower end above zero and reserves room for both ends', () => {
		const l = layout(
			{ Orders: [600, 800, 1000] },
			{ range: { min: 500, max: 1000 } }
		);
		expect(l.base).toBe(500);
		expect(l.boxes[2].h).toBeCloseTo(PLOT);
		expect(l.boxes[1].h).toBeCloseTo(l.boxes[0].h * 3);
		// The wider end, "1000", at 7 pixels a character, plus the gap.
		expect(l.scaleRoom).toBe(4 * 7 + 6);
		expect(l.plotX).toBe(l.scaleRoom);
	});
});

describe('barLayout, bars across', () => {
	it('places bars on the track by their share of the scale', () => {
		const l = layout(
			{ Orders: [250, 500, 1000] },
			{ vertical: false, trackX: 100, trackW: 200 }
		);
		expect(l.boxes[2].x).toBe(100);
		expect(l.boxes[2].w).toBeCloseTo(200);
		expect(l.boxes[1].w).toBeCloseTo(100);
		expect(l.x(50)).toBe(200);
	});

	it('places each group’s bars one under the other, and a line point at the group’s middle', () => {
		const l = layout(
			{ Web: [100, 200, 300], Phone: [50, 100, 300] },
			{ vertical: false, of: 2, lines: [{ values: [300, 100, 200] }] }
		);
		const [a, b] = l.boxes;
		expect(b.y).toBeGreaterThan(a.y + a.h - 0.5);
		expect(l.point(0, 300).y).toBeCloseTo(l.bandY(0) + l.band / 2);
		expect(l.point(0, 300).x).toBeCloseTo(l.x(100));
	});

	it('reserves a line under the rows for the scale when a range or axis title is set', () => {
		const base = { vertical: false };
		expect(layout({ Orders: [1, 2, 3] }, base).foot).toBe(0);
		expect(
			layout({ Orders: [1, 2, 3] }, { ...base, valueTitle: 'Orders' }).foot
		).toBeGreaterThan(0);
		expect(
			layout({ Orders: [1, 2, 3] }, { ...base, categoryTitle: 'Month' }).head
		).toBeGreaterThan(0);
	});
});
