// Draws a diagram's line through the points its layout routed it by.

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
