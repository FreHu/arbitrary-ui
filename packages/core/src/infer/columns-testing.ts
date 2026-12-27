// Makes random columns of the kinds a file writes, for the specs that check what must hold whatever the data:
// each value by the kind it is, from seeded numbers, so a failure repeats.

/** Draws seeded random numbers from 0 to 1. */
export function random(seed: number): () => number {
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
