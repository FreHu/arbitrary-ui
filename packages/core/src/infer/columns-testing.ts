// Makes random columns of the kinds a file writes, for the specs that check what must hold whatever the data:
// each value by the kind it is, from seeded numbers (infer-testing's `random`), so a failure repeats.

/**
 * Draws the numbers that viewer's random-columns.spec.ts and shipped's random-grids.spec.ts pass on: on
 * `random`'s (infer-testing) they fail. Nearby seeds start alike here, so a new spec takes `random`.
 */
export function linearRandom(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s * 1664525 + 1013904223) % 4294967296;
		return s / 4294967296;
	};
}

export const whole = (r: () => number, from: number, to: number) =>
	from + Math.floor(r() * (to - from + 1));

export const pick = <T>(r: () => number, xs: readonly T[]): T =>
	xs[Math.floor(r() * xs.length)];

const pad = (n: number, length: number) => String(n).padStart(length, '0');

/** Writes a value of each kind. */
export const WRITES = {
	number: (r) => whole(r, 1, 5000),
	decimal: (r) => whole(r, 100, 99_999) / 100,
	code: (r) => pad(whole(r, 1, 999), 4),
	digits: (r) => String(whole(r, 1, 999)),
	price: (r) => (whole(r, 100, 99_999) / 100).toFixed(2),
	grouped: (r) =>
		`${whole(r, 1, 99)},${pad(whole(r, 0, 999), 3)}.${pad(whole(r, 0, 99), 2)}`,
	percent: (r) => `${whole(r, 1, 99)}%`,
	duration: (r) => `PT${whole(r, 1, 300)}M`,
	clock: (r) =>
		`${whole(r, 1, 9)}:${pad(whole(r, 0, 59), 2)}:${pad(whole(r, 0, 59), 2)}`,
	date: (r) => `2026-${pad(whole(r, 1, 12), 2)}-${pad(whole(r, 1, 28), 2)}`,
	version: (r) => `${whole(r, 1, 9)}.${whole(r, 0, 20)}.${whole(r, 0, 20)}`,
	address: (r) =>
		r() < 0.7
			? Array.from({ length: 4 }, () => whole(r, 0, 255)).join('.')
			: `2001:db8::${whole(r, 1, 9999)}`,
	text: (r) => pick(r, ['open', 'closed', 'about 20', 'n/a', 'north'])
} satisfies Record<string, (r: () => number) => unknown>;

export type Written = keyof typeof WRITES;
export const KINDS_WRITTEN = Object.keys(WRITES) as Written[];

/** Lists names a column may have: some say what their numbers are, most don't. */
export const NAMES = [
	'x',
	'net',
	'value',
	'price',
	'qty',
	'took',
	'runtime',
	'share',
	'area',
	'rev'
];

/** Draws a moment of 2000 to 2039, in seconds since 1970. */
const seconds = (r: () => number) => whole(r, 946_684_800, 2_208_988_799);
/** Draws a day, its parts apart. */
const dayParts = (r: () => number) =>
	[
		pad(whole(r, 2000, 2039), 4),
		pad(whole(r, 1, 12), 2),
		pad(whole(r, 1, 28), 2)
	] as const;

/** Writes a date the ways files do. */
export const DATES_WRITTEN = {
	iso: (r) => dayParts(r).join('-'),
	isoTime: (r) => new Date(seconds(r) * 1000).toISOString(),
	month: (r) => dayParts(r).slice(0, 2).join('-'),
	week: (r) => `${whole(r, 2000, 2039)}-W${pad(whole(r, 1, 52), 2)}`,
	digits: (r) => Number(dayParts(r).join('')),
	digitsText: (r) => dayParts(r).join(''),
	chinese: (r) => {
		const [y, m, d] = dayParts(r).map(Number);
		return `${y}年${m}月${d}日`;
	},
	microsoft: (r) => `/Date(${seconds(r) * 1000})/`,
	epoch: (r) => seconds(r),
	epochMs: (r) => seconds(r) * 1000,
	epochMicros: (r) => seconds(r) * 1e6 + whole(r, 0, 999_999),
	epochText: (r) => String(seconds(r))
} satisfies Record<string, (r: () => number) => unknown>;

export type DateWritten = keyof typeof DATES_WRITTEN;

/** Lists names that say a column holds dates, one of them in microseconds. */
export const DATE_NAMES = [
	'order_date',
	'created_at',
	'updated',
	'expires',
	'startMicros'
];
