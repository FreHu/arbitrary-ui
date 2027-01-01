// Draws a diagram's lines: through the points its layout routed one by, or at right angles from a row to a box.

/** Holds a point a line passes through. */
export interface Point {
	x: number;
	y: number;
}

/** Returns an SVG path through `points`, smoothed at each bend unless `curved` is false. */
export function edgePath(points: readonly Point[], curved = true): string {
	if (points.length < 3 || !curved)
		return points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
	let d = `M${points[0].x},${points[0].y}`;
	for (let i = 1; i < points.length - 1; i++) {
		const p = points[i];
		const next = points[i + 1];
		const mx = i === points.length - 2 ? next.x : (p.x + next.x) / 2;
		const my = i === points.length - 2 ? next.y : (p.y + next.y) / 2;
		d += ` Q${p.x},${p.y} ${mx},${my}`;
	}
	return d;
}

/** Sets how round a line's corners are. */
const EDGE_RADIUS = 10;

/**
 * Returns an SVG path from a row's right edge at `from` to a box's header at `to`, its corners rounded: across, down or
 * up halfway, across again. `below`, the box is under its parent: out of the handle, then down into the box's top.
 */
export function elbowPath(
	{ x: x1, y: y1 }: Point,
	{ x: x2, y: y2 }: Point,
	below?: boolean
): string {
	if (below) {
		const xa = x1 + EDGE_RADIUS * 2;
		return (
			`M${x1},${y1} H${xa - EDGE_RADIUS} Q${xa},${y1} ${xa},${y1 + EDGE_RADIUS}`
			+ ` V${y2}`
		);
	}
	const dy = y2 - y1;
	if (Math.abs(dy) < 1) return `M${x1},${y1} H${x2}`;
	const mid = (x1 + x2) / 2;
	const r = Math.min(EDGE_RADIUS, Math.abs(dy) / 2);
	const s = Math.sign(dy);
	return (
		`M${x1},${y1} H${mid - r} Q${mid},${y1} ${mid},${y1 + s * r}`
		+ ` V${y2 - s * r} Q${mid},${y2} ${mid + r},${y2} H${x2}`
	);
}
