// Mermaid's XY charts (```mermaid with `xychart` or `xychart-beta`), read into series of bars and
// lines over one x axis for the viewer's own charts: by Mermaid's documentation
// (https://mermaid.js.org/syntax/xyChart.html) and its grammar (xychart.jison), which reads an
// unquoted text as its words run together (`title Orders per month` is "Orderspermonth"; here it
// keeps its spaces) and only in ASCII letters, digits and `&+=*#_.-`. A statement it can't read leaves
// the block as its code.
import { sourceLines } from './source-lines';

export interface XySeries {
	kind: 'bar' | 'line';
	/** Empty when the code names none. */
	name: string;
	values: number[];
}

export interface XyChart {
	title: string;
	/** Bars across, categories down the side. */
	horizontal: boolean;
	/** A label per point: the categories, or the numbers of a range `a --> b` spread over the points. */
	x: { title: string; labels: string[] };
	y: { title: string; range?: { min: number; max: number } };
	series: XySeries[];
}

const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
/** A text: quoted, a markdown string (`"`…`"`, shown plain), or unquoted words. */
const TEXT = String.raw`"\`[^\`]*\`"|"[^"]*"|[A-Za-z0-9&+=*#_.-]+(?:\s+[A-Za-z0-9&+=*#_.-]+)*`;
/** A title before an axis' data: numbers there are the range, so its words hold no digits. */
const AXIS_TITLE = String.raw`"\`[^\`]*\`"|"[^"]*"|[A-Za-z&+=*#_.-]+(?:\s+[A-Za-z&+=*#_.-]+)*`;
const RANGE = String.raw`(${NUMBER})\s*-->\s*(${NUMBER})`;

const HEADER = /^xychart(?:-beta)?(?:\s+(vertical|horizontal))?$/i;
const TITLE = new RegExp(String.raw`^title\s+(${TEXT})$`, 'i');
const X_AXIS = new RegExp(
	String.raw`^x-axis(?:\s+(${AXIS_TITLE}))??(?:\s*\[(.*)\]|\s+${RANGE})?$`,
	'i'
);
const Y_AXIS = new RegExp(
	String.raw`^y-axis(?:\s+(${AXIS_TITLE}))??(?:\s+${RANGE})?$`,
	'i'
);
const PLOT = new RegExp(
	String.raw`^(bar|line)(?:\s+(${TEXT}))?\s*\[(.*)\]$`,
	'i'
);
const POINT = new RegExp(String.raw`^(${NUMBER})(?:\s*"[^"]*")?$`);
/** Lines that describe it for screen readers: read and left out. */
const ACC = /^acc(?:Title|Descr)\s*:/;
const ACC_BLOCK = /^accDescr\s*\{/;

/** A text unquoted, or its words one space apart (Mermaid runs them together). */
function text(raw: string | undefined): string {
	if (raw === undefined) return '';
	const quoted = /^"`([^`]*)`"$/.exec(raw) ?? /^"([^"]*)"$/.exec(raw);
	return (quoted ? quoted[1] : raw.replace(/\s+/g, ' ')).trim();
}

/** Split at commas outside quotes; undefined when a piece is empty. */
function items(list: string): string[] | undefined {
	const parts = list.match(/(?:"[^"]*"|[^,"])+/g) ?? [];
	const all = parts.map((p) => p.trim());
	const rejoined = parts.join(',');
	if (rejoined.length !== list.length || all.some((p) => !p)) return undefined;
	return all;
}

/** A source line's statements: `;` ends one too, outside quotes. */
const statements = (line: string) =>
	(line.match(/(?:"[^"]*"|[^;"])+/g) ?? [])
		.map((s) => s.trim())
		.filter(Boolean);

/** Up to 12 significant digits: a range's steps without float noise (0.30000000000000004). */
const tidy = (n: number) => String(Number(n.toPrecision(12)));

/** What the x axis holds: categories or a range, the last `x-axis` written. */
interface XAxis {
	categories?: string[];
	range?: { min: number; max: number };
}

const CATEGORY = new RegExp(`^(?:${TEXT})$`);

/** One statement read into `chart` and `x`; false when it doesn't read. */
function readStatement(statement: string, chart: XyChart, x: XAxis): boolean {
	let m: RegExpExecArray | null;
	if ((m = TITLE.exec(statement))) chart.title = text(m[1]);
	else if ((m = X_AXIS.exec(statement))) {
		chart.x.title = text(m[1]);
		if (m[2] !== undefined) {
			const list = items(m[2]);
			if (!list?.every((c) => CATEGORY.test(c))) return false;
			x.categories = list.map(text);
			x.range = undefined;
		} else if (m[3] !== undefined) {
			x.range = { min: Number(m[3]), max: Number(m[4]) };
			x.categories = undefined;
		}
	} else if ((m = Y_AXIS.exec(statement))) {
		chart.y.title = text(m[1]);
		if (m[2] !== undefined)
			chart.y.range = { min: Number(m[2]), max: Number(m[3]) };
	} else if ((m = PLOT.exec(statement))) {
		const points = items(m[3])?.map((p) => POINT.exec(p));
		if (!points?.every((p) => p)) return false;
		chart.series.push({
			kind: m[1].toLowerCase() as XySeries['kind'],
			name: text(m[2]),
			values: points.map((p) => Number(p![1]))
		});
	} else return false;
	return true;
}

/** The chart `source` holds, or undefined when it isn't one this reads whole. */
export function parseXyChart(source: string): XyChart | undefined {
	const read = sourceLines(source, HEADER);
	if (!read) return undefined;
	const chart: XyChart = {
		title: '',
		horizontal: read.head[1]?.toLowerCase() === 'horizontal',
		x: { title: '', labels: [] },
		y: { title: '' },
		series: []
	};
	const x: XAxis = {};
	let inDescription = false;
	for (const line of read.lines) {
		if (inDescription || ACC_BLOCK.test(line)) {
			inDescription = !line.includes('}');
			continue;
		}
		if (ACC.test(line)) continue;
		if (!statements(line).every((s) => readStatement(s, chart, x)))
			return undefined;
	}
	const labels = xLabels(chart.series, x.categories, x.range);
	if (!labels) return undefined;
	chart.x.labels = labels;
	// Past the categories Mermaid draws nothing.
	for (const s of chart.series) s.values = s.values.slice(0, labels.length);
	return chart;
}

/**
 * A label per point, the same for every series; undefined when the series don't share them:
 * fewer values than categories, or lengths that place a range's points apart.
 */
function xLabels(
	series: XySeries[],
	categories: string[] | undefined,
	range: { min: number; max: number } | undefined
): string[] | undefined {
	if (!series.length) return undefined;
	if (categories)
		return series.every((s) => s.values.length >= categories.length)
			? categories
			: undefined;
	const n = series[0].values.length;
	if (series.some((s) => s.values.length !== n)) return undefined;
	// No x axis: Mermaid numbers the points from 1.
	const { min, max } = range ?? { min: 1, max: n };
	const step = n > 1 ? (max - min) / (n - 1) : 0;
	return Array.from({ length: n }, (_, i) => tidy(min + i * step));
}
