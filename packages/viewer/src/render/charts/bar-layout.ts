// Lays out a bar chart's geometry from plain numbers: scale, slots, boxes and their parts, line points.
import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
import {
	periodsBetween,
	type DateBucket
} from '@arbitrary-ui/core/infer/shapes/buckets';
import { niceStep } from '@arbitrary-ui/core/infer/table';
import { labelStride, percentScale } from './chart.svelte';
import { ROW, ROW_GAP } from './chart-rows.svelte';

/** Sets the room between a bar's parts, its rounded end, between bars side by side. */
export const PART_GAP = 2;
export const RADIUS = 4;
export const SIDE_GAP = 1;
/** Sets the columns' height, the line above them for the top value, the line under them for labels. */
export const PLOT = 192;
export const TOP = 16;
export const BOTTOM = 18;
/** Sets the height of a line of axis title. */
export const TITLE_LINE = 16;
/** Sets how thick each of several bars across is. */
export const SIDE = 10;

/** Sets the least width of a column with the gap after it, where missing periods take room too. */
export const MIN_SLOT = 6;

/**
 * Counts, for each bar, the places from the first one to it when every period between has a place. A bar without
 * a date comes right after the one before it. Undefined where no period is missing.
 */
export function periodPlaces(
	bars: Stack['bars'],
	period: DateBucket
): number[] | undefined {
	const first = bars[0]?.span?.from;
	if (first === undefined) return undefined;
	const places: number[] = [];
	for (const { span } of bars)
		places.push(
			span
				? periodsBetween(first, span.from, period)
				: (places.at(-1) ?? -1) + 1
		);
	return places.at(-1)! >= bars.length ? places : undefined;
}

export interface BarLayoutInput {
	/** Holds the groups to draw, already cut to the most that are drawn. */
	bars: Stack['bars'];
	/** Holds the place of each column among all, the empty ones counted too (periodPlaces); unset, side by side. */
	places?: number[];
	/** Holds the values of each line drawn over the bars, in the bars' order. */
	lines: { values: number[] }[];
	vertical: boolean;
	/** Counts the bars side by side in each group. */
	of: number;
	/** Sets the value axis' ends, in place of ones fitted to the values; an end a value goes past moves to cover it (`widened`). */
	range?: Range;
	valueTitle: string;
	categoryTitle: string;
	/** Holds the chart's width in pixels. */
	width: number;
	/** Holds where the track starts and how wide it is, for bars across. */
	trackX: number;
	trackW: number;
	/** Measures how wide axis text is, in pixels. */
	measure: (text: string) => number;
	/** Formats a value for the axis. */
	format: (n: number) => string;
}

export interface Range {
	min: number;
	max: number;
}

/** Holds a value past the stated range, which the axis was widened to fit. */
export interface Outside {
	value: number;
	/** Holds the group it is in, and its series, or the line it is a point of; neither for a stack's end. */
	group: number;
	series?: number;
	line?: number;
}

export interface BarPart {
	j: number;
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface BarBox {
	x: number;
	y: number;
	w: number;
	h: number;
	clip: { x: number; y: number; w: number; h: number };
	parts: BarPart[];
}

/**
 * Lays out a bar's parts along its length from where it starts, each sized by its value, gaps between:
 * `[offset, length]` for each part that isn't zero, under its series' index.
 */
export function barParts(values: number[], length: number) {
	const shown = values
		.map((v, j) => ({ v: Math.abs(v), j }))
		.filter((p) => p.v !== 0);
	const sum = shown.reduce((n, p) => n + p.v, 0) || 1;
	const room = Math.max(0, length - PART_GAP * (shown.length - 1));
	let offset = 0;
	return shown.map((p) => {
		const size = (room * p.v) / sum;
		const part = { j: p.j, offset, size };
		offset += size + PART_GAP;
		return part;
	});
}

/**
 * Finds how far a stack of `values` reaches: its positive values stacked up from zero, its negative
 * ones down from it, as d3's stackOffsetDiverging lays them out. `[up, down]`, each 0 without any.
 */
export function reach(values: readonly number[]): [number, number] {
	let up = 0;
	let down = 0;
	for (const v of values) {
		if (v > 0) up += v;
		else down += v;
	}
	return [up, down];
}

/**
 * Widens `range` to cover `values`: only the end a value goes past moves, to the first round step
 * beyond it, so a bar there still has a length. An end never crosses zero to get there.
 */
export function widen(range: Range, values: readonly number[]): Range {
	const step = niceStep((range.max - range.min) / 25);
	/** Drops the float noise a step of 0.1 leaves (0.30000000000000004). */
	const clean = (n: number) => Number(n.toPrecision(12));
	const least = Math.min(...values);
	const most = Math.max(...values);
	let { min, max } = range;
	if (least < min) {
		min = clean((Math.ceil(clean(least / step)) - 1) * step);
		if (least >= 0) min = Math.max(0, min);
	}
	if (most > max) {
		max = clean((Math.floor(clean(most / step)) + 1) * step);
		if (most <= 0) max = Math.min(0, max);
	}
	return { min, max };
}

/** Finds every position a bar chart draws at, from its values and its room. */
export function barLayout(input: BarLayoutInput) {
	const {
		bars: given,
		places,
		lines,
		vertical,
		of,
		range,
		valueTitle,
		categoryTitle,
		width,
		trackX,
		trackW,
		measure,
		format
	} = input;

	/** Holds the bars with nothing drawn for a value that isn't there. */
	const bars = given.map((b) => ({
		...b,
		values: b.values.map((v) => (Number.isNaN(v) ? 0 : v))
	}));

	// A stack's ends; its end below zero only where it has one, so a set range above zero still fits.
	const ends = (values: number[]) => {
		const [up, down] = reach(values);
		return down < 0 ? [up, down] : [up];
	};
	const drawn: Outside[] = [
		...[
			...bars.flatMap((b, group) =>
				of > 1
					? b.values.map((value, series) => ({ value, group, series }))
					: ends(b.values).map((value) => ({ value, group }))
			)
		].filter((d) => !given[d.group].values.every(Number.isNaN)),
		...lines.flatMap((l, line) =>
			l.values
				.slice(0, bars.length)
				.map((value, group) => ({ value, group, line }))
		)
	];
	const values = drawn.map((d) => d.value);
	const stated = range && range.max > range.min ? range : undefined;
	/** Lists what goes past the stated range: what its axis was widened for. */
	const outside = stated
		? drawn.filter((d) => d.value < stated.min || d.value > stated.max)
		: [];
	const fixed = stated && widen(stated, values);
	const { lo, at, span, hi } = fixed
		? percentScale(fixed.min, fixed.max)
		: percentScale(Math.min(0, ...values), Math.max(0, ...values));
	/** Holds where bars start: zero, or the range's end nearest to it. */
	const base = Math.min(hi, Math.max(lo, 0));

	// Reserves room, for columns, for the value axis' title and, when the axis doesn't start at zero
	// (a set range, or values below it), both its ends at the left.
	const titleRoom = vertical && valueTitle ? TITLE_LINE : 0;
	const scaleRoom =
		vertical && (fixed ? lo !== 0 : lo < 0)
			? Math.max(measure(format(lo)), measure(format(hi))) + 6
			: 0;
	const plotX = titleRoom + scaleRoom;
	const plotW = Math.max(1, width - plotX);
	// Gives each column a slot, with labels under them, and each missing period one, left empty, where they
	// all have room.
	const slotOf = (count: number) => (plotW + PART_GAP) / Math.max(1, count);
	const spread =
		vertical && places && slotOf(places.at(-1)! + 1) >= MIN_SLOT
			? places
			: undefined;
	/** Tells that periods are missing, and the columns stand side by side as if none were. */
	const closedUp = vertical && !!places && !spread;
	const placeOf = (i: number) => spread?.[i] ?? i;
	const slot = slotOf(spread ? spread.at(-1)! + 1 : bars.length);
	/** Finds where the slot of column `i` starts. */
	const slotX = (i: number) => plotX + placeOf(i) * slot;
	const columnW = Math.max(1, slot - PART_GAP);
	/** Labels under columns thin out so they don't run into each other: every one that fits, with a gap. */
	const every = vertical
		? labelStride(slot, Math.max(...bars.map((b) => measure(b.label))) + 8)
		: 1;
	/**
	 * Holds the middle of the label of each column that has one: `every` places or more after the last, under its
	 * column, or pulled in where it would run off the chart's edge.
	 */
	const labels = new Map<number, number>();
	let nextLabel = 0;
	let labelEnd = -Infinity;
	bars.forEach((b, i) => {
		if (!vertical || placeOf(i) < nextLabel) return;
		const half = measure(b.label) / 2;
		const at = Math.max(half, Math.min(width - half, slotX(i) + columnW / 2));
		if (at - half < labelEnd) return;
		labels.set(i, at);
		nextLabel = placeOf(i) + every;
		labelEnd = at + half + 4;
	});
	const columnY = (percent: number) => TOP + PLOT * (1 - percent / 100);

	// Reserves room, for bars across, for the groups' title above them and the values' axis under them.
	const head = !vertical && categoryTitle ? TITLE_LINE : 0;
	const band = of > 1 ? of * SIDE + (of - 1) * SIDE_GAP : ROW;
	const bandY = (i: number) => head + i * (band + ROW_GAP);
	const rowsEnd = bandY(bars.length) - ROW_GAP;
	const foot = !vertical && (valueTitle || fixed) ? TITLE_LINE + 2 : 0;
	const height = vertical
		? TOP + PLOT + BOTTOM + (categoryTitle ? TITLE_LINE : 0)
		: rowsEnd + foot;

	/** Finds where `percent` of the track is, for bars across. */
	const x = (percent: number) => trackX + (trackW * percent) / 100;

	/**
	 * Builds bar `k` of group `i`, from the base to `value`, its box and its parts (`values`, stacked
	 * outward from the base, the first nearest it); `series` is the series a lone part stands for.
	 */
	function barBox(
		i: number,
		k: number,
		value: number,
		partValues: number[],
		series?: number
	): BarBox {
		const start = at(Math.min(base, value));
		const length = span(Math.abs(value - base));
		const below = value < base;
		const partOf = (j: number) => series ?? j;
		if (vertical) {
			const w = Math.max(1, (columnW - SIDE_GAP * (of - 1)) / of);
			const bx = slotX(i) + k * (w + SIDE_GAP);
			const h = (PLOT * length) / 100;
			const y = columnY(start) - h;
			return {
				x: bx,
				y,
				w,
				h,
				// The end away from the base is rounded: above it for one above, below for one below.
				clip: { x: bx, y: below ? y - RADIUS : y, w, h: h + RADIUS },
				parts: barParts(partValues, h).map((p) => ({
					j: partOf(p.j),
					x: bx,
					// Above the base the stack grows up from its foot, below it down from its top.
					y: below ? y + p.offset : y + h - p.offset - p.size,
					w,
					h: p.size
				}))
			};
		}
		const bx = x(start);
		const w = (trackW * length) / 100;
		const h = of > 1 ? SIDE : ROW;
		const y = bandY(i) + k * (SIDE + SIDE_GAP);
		return {
			x: bx,
			y,
			w,
			h,
			clip: { x: below ? bx : bx - RADIUS, y, w: w + RADIUS, h },
			parts: barParts(partValues, w).map((p) => ({
				j: partOf(p.j),
				// Right of the base the stack grows right from its start, left of it leftward from its end.
				x: below ? bx + w - p.offset - p.size : bx + p.offset,
				y,
				w: p.size,
				h
			}))
		};
	}

	/**
	 * Builds each group's bars: one a series side by side, or a stack of its parts, the positive ones
	 * above the base and the negative ones below it, each run in series order (`reach`).
	 */
	const boxes = bars.flatMap((b, i) => {
		if (of > 1)
			return b.values.map((v, k) => ({
				key: `${i}-${k}`,
				group: i,
				...barBox(i, k, v, [v], k)
			}));
		const [up, down] = reach(b.values);
		const above = b.values.map((v) => Math.max(0, v));
		const beneath = b.values.map((v) => Math.min(0, v));
		return [
			...(up > 0 || down === 0
				? [{ key: `${i}`, group: i, ...barBox(i, 0, up, above) }]
				: []),
			...(down < 0
				? [{ key: `${i}-down`, group: i, ...barBox(i, 0, down, beneath) }]
				: [])
		];
	});

	/** Finds the middle of group `i` across the bars. */
	const middle = (i: number) =>
		vertical ? slotX(i) + columnW / 2 : bandY(i) + band / 2;
	/** Finds where value `v` falls along the bars. */
	const along = (v: number) => (vertical ? columnY(at(v)) : x(at(v)));
	const point = (i: number, v: number) =>
		vertical ? { x: middle(i), y: along(v) } : { x: along(v), y: middle(i) };
	/** Gives a line's points as an SVG `points` value. */
	const linePoints = (l: { values: number[] }) =>
		l.values
			.slice(0, bars.length)
			.map((v, i) => point(i, v))
			.map((p) => `${p.x},${p.y}`)
			.join(' ');

	return {
		fixed,
		stated,
		outside,
		lo,
		hi,
		at,
		base,
		scaleRoom,
		plotX,
		plotW,
		slot,
		slotX,
		closedUp,
		labels,
		head,
		band,
		bandY,
		rowsEnd,
		foot,
		height,
		x,
		boxes,
		middle,
		point,
		linePoints
	};
}
