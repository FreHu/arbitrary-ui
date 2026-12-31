// Places a Gantt chart (gantt.ts): a row per task under a column of section names, bars on a time axis
// whose dates are written in the chart's axis format (d3's time format, in UTC as the dates are read),
// the days it skips shaded, and the line at today. Pure apart from the text measure it's given.
import { DAY_MS } from '@arbitrary-ui/core/infer/values/time-units';
import {
	utcDay,
	utcFriday,
	utcHour,
	utcMillisecond,
	utcMinute,
	utcMonday,
	utcMonth,
	utcSaturday,
	utcSecond,
	utcSunday,
	utcThursday,
	utcTicks,
	utcTuesday,
	utcWednesday,
	type TimeInterval
} from 'd3-time';
import { utcFormat } from 'd3-time-format';
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import { isExcluded, type Gantt, type GanttTask } from './gantt';

export interface PlacedBar {
	task: GanttTask;
	x: number;
	y: number;
	width: number;
	/** Says where the task's name sits: inside its bar, or beside it (anchored at its start or end). */
	label: {
		x: number;
		y: number;
		anchor: 'start' | 'middle' | 'end';
		inside: boolean;
	};
}

export interface PlacedGantt {
	width: number;
	height: number;
	title?: { x: number; y: number };
	/** Holds the plot: the time axis runs across it, the rows down it. */
	plot: { x: number; y: number; width: number; height: number };
	sections: {
		name: Measured;
		y: number;
		height: number;
		/** Is true for every other section, drawn on a band of its own. */
		banded: boolean;
	}[];
	bars: PlacedBar[];
	ticks: { x: number; label: string }[];
	/** Holds where the axis' labels sit: under the plot, and above it with `topAxis`. */
	axes: number[];
	excluded: { x: number; width: number }[];
	/** Holds each `vert` line, its name above the rows. */
	markers: { x: number; y: number; name: string }[];
	today?: number;
}

export const ROW = 28;
export const BAR = 20;
const PAD = 8;
const AXIS = 22;
const TITLE = 32;
const TICK_GAP = 16;
/** Holds the room above the rows for the names of `vert` lines. */
const MARKER = 20;
/** Leaves an axis step that would make more ticks than this to the automatic one. */
const MAX_TICKS = 200;
/** Leaves out the shading of skipped days past this many days. */
const MAX_SHADED_DAYS = 2000;

const WEEKS = [
	utcSunday,
	utcMonday,
	utcTuesday,
	utcWednesday,
	utcThursday,
	utcFriday,
	utcSaturday
];

/** Returns the interval the code's `tickInterval` steps by, from the day `weekday` names for weeks. */
function intervalOf(g: Gantt): TimeInterval | null | undefined {
	if (!g.tickInterval) return undefined;
	const { every, unit } = g.tickInterval;
	const base = {
		millisecond: utcMillisecond,
		second: utcSecond,
		minute: utcMinute,
		hour: utcHour,
		day: utcDay,
		week: WEEKS[g.weekday],
		month: utcMonth
	}[unit];
	return base.every(every);
}

/**
 * Picks the axis' dates: at the code's step when it sets one, else d3's own steps, as many as fit
 * without their labels running into each other.
 */
function ticksOf(
	g: Gantt,
	from: number,
	to: number,
	width: number,
	widthOf: (s: string) => number
): Date[] {
	const step = intervalOf(g);
	if (step) {
		const ticks = step.range(new Date(from), new Date(to + 1));
		if (ticks.length <= MAX_TICKS) return ticks;
	}
	const format = utcFormat(g.axisFormat);
	let ticks: Date[] = [];
	for (let count = 12; count >= 1; count--) {
		ticks = utcTicks(new Date(from), new Date(to), count);
		const widest = Math.max(0, ...ticks.map((t) => widthOf(format(t))));
		const gap =
			(width * (ticks[1]?.getTime() - ticks[0]?.getTime() || 0)) / (to - from);
		if (ticks.length <= 1 || gap >= widest + TICK_GAP) break;
	}
	return ticks;
}

/**
 * Places `g`'s parts: `measure` wraps a section's name, `widthOf` measures a line of text, `now` is
 * the time to mark as today, counted as `gantt.ts` counts dates.
 */
export function placeGantt(
	g: Gantt,
	measure: (s: string) => Measured,
	widthOf: (s: string) => number,
	now?: number
): PlacedGantt {
	const starts = [
		...g.tasks.map((t) => t.start),
		...g.markers.map((m) => m.at)
	];
	const ends = g.tasks.flatMap((t) => [t.end, t.drawnEnd, t.start]);
	const from = Math.min(...starts);
	let to = Math.max(...ends, ...g.markers.map((m) => m.at));
	if (to <= from) to = from + DAY_MS;

	const names = g.sections.map((s) => (s ? measure(s) : undefined));
	const column = Math.max(0, ...names.map((n) => (n ? n.width + 2 * PAD : 0)));
	const head = g.title ? TITLE : PAD;
	const top = head + (g.topAxis ? AXIS : 0) + (g.markers.length ? MARKER : 0);
	const plotX = column + PAD;
	const plotWidth = Math.min(960, Math.max(480, ((to - from) / DAY_MS) * 32));
	const x = (at: number) => plotX + ((at - from) / (to - from)) * plotWidth;

	// Rows: one per task, in the code's order, a section at least as tall as its name.
	const sections: PlacedGantt['sections'] = [];
	const rowY: number[] = [];
	let y = top;
	g.sections.forEach((_, i) => {
		const tasks = g.tasks.filter((t) => t.section === i);
		const name = names[i] ?? { lines: [], width: 0, height: 0 };
		const height = Math.max(tasks.length * ROW, name.height + PAD);
		const pad = (height - tasks.length * ROW) / 2;
		g.tasks.forEach((t, k) => {
			if (t.section === i) rowY[k] = y + pad + tasks.indexOf(t) * ROW;
		});
		sections.push({ name, y, height, banded: i % 2 === 1 });
		y += height;
	});
	const plot = { x: plotX, y: top, width: plotWidth, height: y - top };

	let right = plotX + plotWidth;
	const bars: PlacedBar[] = g.tasks.map((task, k) => {
		const by = rowY[k] + (ROW - BAR) / 2;
		const mid = by + BAR / 2;
		const name = widthOf(task.name);
		if (task.milestone) {
			// Mermaid puts a milestone halfway between its start and its end: at its start for `0d`.
			const cx = x((task.start + task.drawnEnd) / 2);
			const label = {
				x: cx + BAR / 2 + 4,
				y: mid,
				anchor: 'start' as const,
				inside: false
			};
			right = Math.max(right, label.x + name);
			return { task, x: cx - BAR / 2, y: by, width: BAR, label };
		}
		const bx = x(task.start);
		const width = Math.max(1, x(task.drawnEnd) - bx);
		let label: PlacedBar['label'];
		if (name + 2 * PAD <= width)
			label = { x: bx + width / 2, y: mid, anchor: 'middle', inside: true };
		else if (
			bx + width + PAD + name > plotX + plotWidth
			&& bx - PAD - name >= plotX
		)
			label = { x: bx - PAD / 2, y: mid, anchor: 'end', inside: false };
		else {
			label = {
				x: bx + width + PAD / 2,
				y: mid,
				anchor: 'start',
				inside: false
			};
			right = Math.max(right, label.x + name);
		}
		return { task, x: bx, y: by, width, label };
	});

	const format = utcFormat(g.axisFormat);
	const ticks = ticksOf(g, from, to, plotWidth, widthOf).map((t) => ({
		x: x(t.getTime()),
		label: format(t)
	}));
	const axes = [y + AXIS / 2 + 2];
	if (g.topAxis) axes.push(head + AXIS / 2);

	const excluded: PlacedGantt['excluded'] = [];
	const ex = g.exclusions;
	if (ex && (to - from) / DAY_MS <= MAX_SHADED_DAYS)
		for (let day = Math.floor(from / DAY_MS) * DAY_MS; day < to; day += DAY_MS)
			if (isExcluded(ex, day)) {
				const x1 = x(Math.max(day, from));
				const x2 = x(Math.min(day + DAY_MS, to));
				const last = excluded.at(-1);
				if (last && Math.abs(last.x + last.width - x1) < 0.5)
					last.width = x2 - last.x;
				else excluded.push({ x: x1, width: x2 - x1 });
			}

	const today =
		now !== undefined && g.todayMarker && now >= from && now <= to
			? x(now)
			: undefined;
	const width = Math.ceil(right + PAD);
	return {
		width,
		height: y + AXIS + PAD,
		title: g.title ? { x: width / 2, y: TITLE / 2 } : undefined,
		plot,
		sections,
		bars,
		ticks,
		axes,
		excluded,
		markers: g.markers.map((m) => ({
			x: x(m.at),
			y: top - MARKER / 2,
			name: m.name
		})),
		today
	};
}
