import { describe, expect, it } from 'vitest';
import { overlaps, placeLabels } from './point-labels';

const bounds = {
	left: 0,
	top: 0,
	right: 400,
	bottom: 300
};

describe('names beside dots', () => {
	it('go right of a dot with room', () => {
		expect(
			placeLabels(
				[
					{
						x: 100,
						y: 100,
						width: 50
					}
				],
				bounds
			)
		).toEqual([
			{
				i: 0,
				x: 106,
				y: 104,
				anchor: 'start'
			}
		]);
	});

	it('go left near the right edge, and to whichever side keeps clear of the other dots and names', () => {
		const [edge] = placeLabels(
			[
				{
					x: 390,
					y: 100,
					width: 50
				}
			],
			bounds
		);
		expect(edge.anchor).toBe('end');
		// Two dots side by side: a name right of the first would cover the second.
		const pair = placeLabels(
			[
				{
					x: 100,
					y: 100,
					width: 60
				},
				{
					x: 104,
					y: 100,
					width: 60
				}
			],
			bounds
		);
		// Neither name covers the other dot: the first goes left, the second right.
		expect(pair.map((p) => p.anchor)).toEqual(['end', 'start']);
	});

	it('keep clear of what is in the way: a quarter’s name', () => {
		const [placed] = placeLabels(
			[
				{
					x: 100,
					y: 100,
					width: 50
				}
			],
			bounds,
			{
				blocked: [
					{
						left: 100,
						top: 90,
						right: 200,
						bottom: 110
					}
				]
			}
		);
		expect(placed.anchor).toBe('end');
	});

	it('leave a dot unnamed where every spot is taken', () => {
		// Five dots on one spot: four sides, and no fifth.
		const crowd = Array.from({ length: 5 }, () => ({
			x: 200,
			y: 150,
			width: 40
		}));
		expect(placeLabels(crowd, bounds, { radius: 0 }).length).toBeLessThan(5);
	});
});

describe('overlaps: whether two boxes cover common ground', () => {
	const a = { left: 0, top: 0, right: 10, bottom: 10 };

	it('finds boxes that cross', () => {
		expect(overlaps(a, { left: 5, top: 5, right: 15, bottom: 15 })).toBe(true);
	});

	it('lets boxes that only touch be', () => {
		expect(overlaps(a, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(
			false
		);
		expect(overlaps(a, { left: 0, top: 10, right: 10, bottom: 20 })).toBe(
			false
		);
	});

	it('finds a box inside another', () => {
		expect(overlaps(a, { left: 2, top: 2, right: 4, bottom: 4 })).toBe(true);
	});
});
