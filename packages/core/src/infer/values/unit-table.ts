// The one table of units with an exact size: what refuses two units in a formula, converts between
// them, reads a written `2s` and scales a cell all take a unit's size from here. A unit that isn't in
// it (kilograms, °C) has no exact factor the product knows, so it converts into nothing.

import { certain } from './multiplier';

/** Names what a unit measures: units of one kind convert into each other. */
export type UnitKind = 'time' | 'percent' | 'bitrate' | 'bytes';

/**
 * Holds each unit's size in its kind's smallest unit, in whole numbers, so a step to a smaller unit
 * multiplies by a whole number. No month or year, whose length varies, and no KB or MB, which may
 * count in 1000 or 1024.
 */
const TABLE = {
	ns: ['time', 1],
	us: ['time', 1e3],
	ms: ['time', 1e6],
	s: ['time', 1e9],
	min: ['time', 6e10],
	h: ['time', 3.6e12],
	d: ['time', 8.64e13],
	w: ['time', 6.048e14],
	bp: ['percent', 1],
	percent: ['percent', 100],
	fraction: ['percent', 10_000],
	bps: ['bitrate', 1],
	kbps: ['bitrate', 1e3],
	Mbps: ['bitrate', 1e6],
	bytes: ['bytes', 1]
} as const satisfies Record<string, readonly [UnitKind, number]>;

type UnitsOf<K extends UnitKind> = {
	[U in keyof typeof TABLE]: (typeof TABLE)[U][0] extends K ? U : never;
}[keyof typeof TABLE];

export type SizedUnit = keyof typeof TABLE;
export type TimeUnit = UnitsOf<'time'>;

const isSized = (unit: string): unit is SizedUnit => Object.hasOwn(TABLE, unit);

/** Names what a unit measures; undefined for one without an exact size. */
export const unitKind = (unit: string): UnitKind | undefined =>
	isSized(unit) ? TABLE[unit][0] : undefined;

/** Gives how many of `to` one `from` is; undefined where no exact factor is known. */
export const unitRatio = (from: string, to: string): number | undefined =>
	isSized(from) && isSized(to) && TABLE[from][0] === TABLE[to][0]
		? TABLE[from][1] / TABLE[to][1]
		: undefined;

/** Turns a number of one unit into another's. */
export type Converter = (n: number) => number;

/**
 * Gives how to turn a number of `from` into one of `to`, without the noise a binary fraction adds:
 * 8.2 h is 29,520,000 ms, not 29,519,999.999999996. Undefined where no exact factor is known.
 */
export function unitConverter(from: string, to: string): Converter | undefined {
	const up = unitRatio(from, to);
	const down = unitRatio(to, from);
	if (up === undefined || down === undefined) return undefined;
	if (up < 1) return (n) => n / down;
	return (n) => (Number.isInteger(n) ? n * up : certain(n * up));
}

/** Gives the milliseconds in a unit of time. */
export const msIn = (unit: TimeUnit): number => TABLE[unit][1] / TABLE.ms[1];

/**
 * Lists what a step between two units a column can count in is: each size over each smaller one. Weeks
 * are only written in a formula (`2w`), so dividing by 7 is no step.
 */
export function unitSteps(kind: UnitKind): readonly number[] {
	const sizes = Object.entries(TABLE).flatMap(([unit, [k, size]]) =>
		k === kind && unit !== 'w' ? [size as number] : []
	);
	return sizes.flatMap((a) => sizes.filter((b) => b < a).map((b) => a / b));
}

/** Tells whether `n` is `step` or one of it, as a binary fraction holds either. */
export const isStep = (n: number, step: number) =>
	[step, 1 / step].some(
		(s) => Math.abs(Math.abs(n) - Math.abs(s)) <= Math.abs(s) * 1e-9
	);

/** Tells whether times or divided by `n` turns one unit of time into another: 60, 1000, 3600. */
export const isTimeStep = (n: number) =>
	unitSteps('time').some((step) => isStep(n, step));
