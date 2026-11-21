// Reads Mermaid's quadrant charts (```mermaid with `quadrantChart`) into what the viewer's quadrant
// chart draws: by Mermaid's documentation (https://mermaid.js.org/syntax/quadrantChart.html). A
// line it can't read leaves the block as its code.
import { sourceLines } from './source-lines';

export interface Quadrant {
	title: string;
	/** Holds each axis's two ends as written (`Low Reach`, `High Reach`); the second may be missing. */
	x: string[];
	y: string[];
	/** Holds the quarters' names: top right, top left, bottom left, bottom right; empty where unnamed. */
	quadrants: [string, string, string, string];
	points: { label: string; x: number; y: number }[];
}

/** Matches lines that describe it for screen readers, and the styling the viewer's colours replace. */
const IGNORED = /^(?:accTitle|accDescr|classDef)\b/;
/** Matches an axis: `x-axis Low --> High`, or its low end alone. */
const AXIS = /^([xy])-axis\s+(.*?)(?:\s*-->\s*(.*))?$/;
/** Matches a point: `Campaign A: [0.3, 0.6]`, a `:::class` after its name and styling after it left out. */
const POINT =
	/^(.+?)(?::::[\w-]+)?\s*:\s*\[\s*(-?[0-9]*\.?[0-9]+)\s*,\s*(-?[0-9]*\.?[0-9]+)\s*\]\s*(?:\S.*)?$/;

/** Returns the quadrant chart `source` holds, or undefined when it isn't one this reads whole. */
export function parseQuadrant(source: string): Quadrant | undefined {
	const read = sourceLines(source, /^quadrantChart$/);
	if (!read) return undefined;
	const chart: Quadrant = {
		title: '',
		x: [],
		y: [],
		quadrants: ['', '', '', ''],
		points: []
	};
	for (const line of read.lines) {
		let m: RegExpExecArray | null;
		if (IGNORED.test(line)) continue;
		if ((m = /^title\s+(.*)$/.exec(line))) chart.title = m[1].trim();
		else if ((m = AXIS.exec(line)))
			chart[m[1] as 'x' | 'y'] = [m[2], m[3]]
				.filter((s): s is string => !!s)
				.map((s) => s.trim());
		else if ((m = /^quadrant-([1-4])\s+(.*)$/.exec(line)))
			chart.quadrants[Number(m[1]) - 1] = m[2].trim();
		else if ((m = POINT.exec(line)))
			chart.points.push({
				label: m[1].trim().replace(/^"(.*)"$/, '$1'),
				x: Number(m[2]),
				y: Number(m[3])
			});
		else return undefined;
	}
	return chart;
}
