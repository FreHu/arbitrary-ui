// Places each dot's name beside it on a chart, where it overlaps no other name and no other dot: a
// quadrant chart names its points, and points cluster.

/** Describes a dot to name: where it is, in pixels, and how wide its name is. */
export interface LabeledDot {
	x: number;
	y: number;
	width: number;
}

/** Describes where a name goes: its text's anchor point and alignment. */
export interface PlacedLabel {
	/** Holds the dot's index among those given. */
	i: number;
	x: number;
	/** Holds the text's baseline. */
	y: number;
	anchor: 'start' | 'middle' | 'end';
}

/** Describes a box on the chart, in pixels. */
export type Box = { left: number; top: number; right: number; bottom: number };

export const overlaps = (a: Box, b: Box) =>
	a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Names as many dots as there is room for: each tries right of its dot, then left, above and below,
 * and takes the first spot inside `bounds` that covers no name placed before it, no dot and nothing
 * in `blocked` (a quadrant chart's quarter names). A dot with no such spot goes unnamed: its name
 * is on hover. Dots are named in the order given, so the caller puts first the ones that matter most.
 */
export function placeLabels(
	dots: LabeledDot[],
	bounds: Box,
	{ height = 12, gap = 6, radius = 4, blocked = [] as Box[] } = {}
): PlacedLabel[] {
	const dotBoxes: Box[] = dots.map((d) => ({
		left: d.x - radius,
		top: d.y - radius,
		right: d.x + radius,
		bottom: d.y + radius
	}));
	const taken: Box[] = [...blocked];
	const placed: PlacedLabel[] = [];
	dots.forEach((d, i) => {
		const spots: [Box, PlacedLabel][] = [
			[
				{
					left: d.x + gap,
					top: d.y - height / 2,
					right: d.x + gap + d.width,
					bottom: d.y + height / 2
				},
				{
					i,
					x: d.x + gap,
					y: d.y + height / 2 - 2,
					anchor: 'start'
				}
			],
			[
				{
					left: d.x - gap - d.width,
					top: d.y - height / 2,
					right: d.x - gap,
					bottom: d.y + height / 2
				},
				{
					i,
					x: d.x - gap,
					y: d.y + height / 2 - 2,
					anchor: 'end'
				}
			],
			[
				{
					left: d.x - d.width / 2,
					top: d.y - gap - height,
					right: d.x + d.width / 2,
					bottom: d.y - gap
				},
				{
					i,
					x: d.x,
					y: d.y - gap - 2,
					anchor: 'middle'
				}
			],
			[
				{
					left: d.x - d.width / 2,
					top: d.y + gap,
					right: d.x + d.width / 2,
					bottom: d.y + gap + height
				},
				{
					i,
					x: d.x,
					y: d.y + gap + height - 2,
					anchor: 'middle'
				}
			]
		];
		const free = spots.find(
			([box]) =>
				box.left >= bounds.left
				&& box.right <= bounds.right
				&& box.top >= bounds.top
				&& box.bottom <= bounds.bottom
				&& !taken.some((t) => overlaps(t, box))
				&& !dotBoxes.some((b, j) => j !== i && overlaps(b, box))
		);
		if (!free) return;
		taken.push(free[0]);
		placed.push(free[1]);
	});
	return placed;
}
