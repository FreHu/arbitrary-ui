// The one table of units with an exact size: what refuses two units in a formula, converts between
// them, reads a written `2s` and scales a cell all take a unit's size from here. A unit that isn't in
// it (MB) has no exact factor the product knows, so it converts into nothing. Temperatures have a table of their own, as
// their scales start apart.

import { certain } from './multiplier';

/** Names what a unit measures: units of one kind convert into each other. */
export type UnitKind =
	| 'time'
	| 'percent'
	| 'bitrate'
	| 'bytes'
	| 'mass'
	| 'length'
	| 'area'
	| 'volume'
	| 'speed'
	| 'frequency'
	| 'temperature';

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
	bytes: ['bytes', 1],
	// In nanograms. An ounce and a pound are exact by definition, as an inch is.
	µg: ['mass', 1e3],
	mg: ['mass', 1e6],
	gram: ['mass', 1e9],
	kilogram: ['mass', 1e12],
	t: ['mass', 1e15],
	ounce: ['mass', 28_349_523_125],
	pound: ['mass', 453_592_370_000],
	// In nanometers. `nm` itself isn't here: at sea it is a mile.
	µm: ['length', 1e3],
	millimeter: ['length', 1e6],
	centimeter: ['length', 1e7],
	dm: ['length', 1e8],
	meter: ['length', 1e9],
	kilometer: ['length', 1e12],
	inch: ['length', 25_400_000],
	foot: ['length', 304_800_000],
	yard: ['length', 914_400_000],
	mile: ['length', 1_609_344_000_000],
	// In tenths of a square millimeter.
	'mm²': ['area', 10],
	'cm²': ['area', 1000],
	'm²': ['area', 1e7],
	hectare: ['area', 1e11],
	'km²': ['area', 1e13],
	acre: ['area', 40_468_564_224],
	milliliter: ['volume', 1],
	'cm³': ['volume', 1],
	cl: ['volume', 10],
	dl: ['volume', 100],
	liter: ['volume', 1000],
	'm³': ['volume', 1e6],
	// In millionths of a kilometer an hour.
	'kilometer-per-hour': ['speed', 1e6],
	'meter-per-second': ['speed', 3.6e6],
	'mile-per-hour': ['speed', 1_609_344],
	Hz: ['frequency', 1],
	kHz: ['frequency', 1e3],
	MHz: ['frequency', 1e6],
	GHz: ['frequency', 1e9]
} as const satisfies Record<string, readonly [UnitKind, number]>;

type UnitsOf<K extends UnitKind> = {
	[U in keyof typeof TABLE]: (typeof TABLE)[U][0] extends K ? U : never;
}[keyof typeof TABLE];

export type SizedUnit = keyof typeof TABLE;
export type TimeUnit = UnitsOf<'time'>;

const isSized = (unit: string): unit is SizedUnit => Object.hasOwn(TABLE, unit);

/** Holds each scale of temperature as degrees Celsius: how many one of its degrees is, and where it starts. */
const SCALES: Record<
	string,
	readonly [times: number, by: number, zero: number]
> = {
	celsius: [1, 1, 0],
	K: [1, 1, 273.15],
	fahrenheit: [5, 9, 32]
};
const isScale = (unit: string) => Object.hasOwn(SCALES, unit);

/** Names what a unit measures; undefined for one that converts into no other. */
export const unitKind = (unit: string): UnitKind | undefined => {
	if (isScale(unit)) return 'temperature';
	return isSized(unit) ? TABLE[unit][0] : undefined;
};

/** Gives how many of `to` one `from` is; undefined where no exact factor is known, as between two scales of temperature. */
export const unitRatio = (from: string, to: string): number | undefined =>
	isSized(from) && isSized(to) && TABLE[from][0] === TABLE[to][0]
		? TABLE[from][1] / TABLE[to][1]
		: undefined;

const sizeOf = (unit: string): number => (isSized(unit) ? TABLE[unit][1] : NaN);

/** Lists the units that aren't metric: where they meet one that is, a figure counts in the metric one. */
const IMPERIAL: ReadonlySet<string> = new Set<SizedUnit>([
	'ounce',
	'pound',
	'inch',
	'foot',
	'yard',
	'mile',
	'acre',
	'mile-per-hour'
]);
/** Lists the scales of temperature, the one figures count in first. */
const BY_CELSIUS = ['celsius', 'K', 'fahrenheit'];

/**
 * Picks the unit figures over several of one kind count in: the smallest, so the others convert by multiplying, and
 * a metric one where there is any: 5 kg and 500 g are 5,500 g, 5 kg and 7 lb are in kilograms.
 */
export function meetingUnit(units: readonly string[]): string {
	const scale = BY_CELSIUS.find((u) => units.includes(u));
	if (scale) return scale;
	const metric = units.filter((u) => !IMPERIAL.has(u));
	return (metric.length ? metric : units).reduce((a, b) =>
		sizeOf(b) < sizeOf(a) ? b : a
	);
}

/** Turns a number of one unit into another's. */
export type Converter = (n: number) => number;

/**
 * Gives how to turn a number of `from` into one of `to`, without the noise a binary fraction adds:
 * 8.2 h is 29,520,000 ms, not 29,519,999.999999996. Undefined where no exact factor is known.
 */
export function unitConverter(from: string, to: string): Converter | undefined {
	if (isScale(from) && isScale(to)) {
		const [times, by, zero] = SCALES[from];
		const [timesTo, byTo, zeroTo] = SCALES[to];
		return (n) =>
			certain((((n - zero) * times) / by) * (byTo / timesTo) + zeroTo);
	}
	const up = unitRatio(from, to);
	const down = unitRatio(to, from);
	if (up === undefined || down === undefined) return undefined;
	if (Number.isInteger(up))
		return (n) => (Number.isInteger(n) ? n * up : certain(n * up));
	if (Number.isInteger(down)) return (n) => n / down;
	// 7 lb are 3.17514659 kg: neither is a whole number of the other.
	const [a, b] = [sizeOf(from), sizeOf(to)];
	return (n) => certain((n * a) / b);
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
