// Places a timeline as Mermaid draws one: a column per period, left to right along a line, the
// period above it and its events stacked under it, each section a band behind its periods. No
// layout library: the order is the timeline's.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import type { Timeline } from './timeline';

export interface PlacedBox {
	x: number;
	y: number;
	width: number;
	height: number;
	text: Measured;
}

export interface PlacedPeriod extends PlacedBox {
	/** Holds its color: a slot of the chart palette, its section's or, with no sections, its own. */
	slot: number;
	events: PlacedBox[];
	/** Holds where its dashed line down through its events ends. */
	bottom: number;
}

export interface PlacedBand {
	x: number;
	y: number;
	width: number;
	height: number;
	slot: number;
	/** Holds its name's lines, drawn at its top. */
	text: Measured;
	textY: number;
}

export interface PlacedTimeline {
	title?: { x: number; y: number; text: Measured };
	bands: PlacedBand[];
	periods: PlacedPeriod[];
	/** Holds the line the periods stand on: its height, and where it starts and ends. */
	axis: { y: number; x1: number; x2: number };
	width: number;
	height: number;
}

/** Sets a column's width at the least, as Mermaid's boxes are wide. */
const COLUMN = 150;
const PAD_X = 10;
const PAD_Y = 8;
const MARGIN = 10;
/** Sets the room between two columns in a section, and between two sections. */
const GAP = 12;
const SECTION_GAP = 20;
/** Sets the room inside a band around its columns. */
const BAND_PAD = 8;
/** Sets the room from the periods to the line, and from the line to the first event. */
const TO_AXIS = 20;
const EVENT_GAP = 8;

/** Measures a text, wrapped before a word that would run past `wrapAt` pixels. */
export type Measure = (text: string, wrapAt: number) => Measured;

/** Places `timeline`'s title, bands, periods and events, and returns the room they take. */
export function placeTimeline(
	timeline: Timeline,
	measure: Measure
): PlacedTimeline {
	const wrap = COLUMN - 2 * PAD_X;
	const sectioned = timeline.sections.some((s) => s.name !== undefined);
	const groups = timeline.sections.filter((s) => s.periods.length);

	// Columns across: a band's padding around each named section's, a wider gap between sections.
	const columns = groups.map((g) =>
		g.periods.map((p) => {
			const label = measure(p.label, wrap);
			const events = p.events.map((e) => measure(e, wrap));
			const width = Math.max(
				COLUMN,
				label.width + 2 * PAD_X,
				...events.map((e) => e.width + 2 * PAD_X)
			);
			return { label, events, width };
		})
	);
	const xs: number[][] = [];
	let x = MARGIN;
	groups.forEach((g, i) => {
		if (i) x += SECTION_GAP;
		const banded = g.name !== undefined;
		if (banded) x += BAND_PAD;
		xs.push(
			columns[i].map((c, k) => {
				if (k) x += GAP;
				const at = x;
				x += c.width;
				return at;
			})
		);
		if (banded) x += BAND_PAD;
	});
	const width = x + MARGIN;

	// Rows down: the title, the sections' names, the periods, the line, then the events.
	let y = MARGIN;
	let title: PlacedTimeline['title'];
	if (timeline.title) {
		const text = measure(timeline.title, Math.max(width - 2 * MARGIN, wrap));
		title = { x: width / 2, y: y + text.height / 2, text };
		y += text.height + 12;
	}
	const bandTop = y;
	const names = groups.map((g, i) => {
		if (g.name === undefined) return undefined;
		const first = xs[i][0];
		const last = xs[i].at(-1)! + columns[i].at(-1)!.width;
		return measure(g.name, last - first);
	});
	const nameHeight = Math.max(0, ...names.map((n) => n?.height ?? 0));
	if (sectioned) y += nameHeight + 2 * PAD_Y;
	const periodHeight =
		Math.max(...columns.flat().map((c) => c.label.height)) + 2 * PAD_Y;
	const periodY = y;
	const axisY = periodY + periodHeight + TO_AXIS;

	let slot = 0;
	const periods: PlacedPeriod[] = [];
	const groupBottoms: number[] = [];
	groups.forEach((g, i) => {
		const groupSlot = timeline.sections.indexOf(g);
		let bottom = axisY;
		columns[i].forEach((c, k) => {
			let ey = axisY + TO_AXIS;
			const events = c.events.map((text) => {
				const box = {
					x: xs[i][k],
					y: ey,
					width: c.width,
					height: text.height + 2 * PAD_Y,
					text
				};
				ey += box.height + EVENT_GAP;
				return box;
			});
			const last = events.at(-1);
			const end = last ? last.y + last.height : axisY;
			bottom = Math.max(bottom, end);
			periods.push({
				x: xs[i][k],
				y: periodY,
				width: c.width,
				height: periodHeight,
				text: c.label,
				slot: (sectioned ? groupSlot : slot++) % MAX_SERIES,
				events,
				bottom: end
			});
		});
		groupBottoms.push(bottom);
	});
	const contentBottom = Math.max(...groupBottoms);

	const bands: PlacedBand[] = [];
	groups.forEach((g, i) => {
		const text = names[i];
		if (!text) return;
		const first = xs[i][0] - BAND_PAD;
		const last = xs[i].at(-1)! + columns[i].at(-1)!.width + BAND_PAD;
		bands.push({
			x: first,
			y: bandTop,
			width: last - first,
			height: contentBottom + BAND_PAD - bandTop,
			slot: timeline.sections.indexOf(g) % MAX_SERIES,
			text,
			textY: bandTop + PAD_Y + nameHeight / 2
		});
	});

	return {
		title,
		bands,
		periods,
		axis: { y: axisY, x1: MARGIN, x2: width - MARGIN },
		width,
		height: contentBottom + (bands.length ? BAND_PAD : 0) + MARGIN
	};
}
