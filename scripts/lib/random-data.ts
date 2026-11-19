// Makes up data that looks real: seeded randomness, so regenerated files don't churn, with the
// uneven distributions real data has.

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** Rounds `n` to `digits` decimals. */
export const round = (n: number, digits: number) =>
	Math.round(n * 10 ** digits) / 10 ** digits;
export const cents = (n: number) => round(n, 2);

/**
 * Makes a seeded random source: call it for a number in [0, 1), or use its helpers. Each helper takes
 * a fixed number of draws, so changing one value's helper doesn't shift every value after it.
 */
export function random(seed: number) {
	const next = () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
	/** Picks one of `items`, each as likely as its weight. */
	const weighted = <T>(items: [T, number][]): T => {
		let x = next() * items.reduce((n, [, w]) => n + w, 0);
		for (const [item, w] of items) if ((x -= w) < 0) return item;
		return items[items.length - 1][0];
	};
	/**
	 * Picks one of `items`, earlier ones more often, as real data runs: a few cities have most of the
	 * orders, few orders are cancelled. Weights fall as 1/n^0.9, so groups, bars and pie slices
	 * differ in size instead of all coming out alike.
	 */
	const pick = <T>(items: T[]): T =>
		weighted(items.map((item, i) => [item, 1 / (i + 1) ** 0.9]));
	return Object.assign(next, {
		/** Draws a whole number from `min` to `max`, both included. */
		int: (min: number, max: number) =>
			min + Math.floor(next() * (max - min + 1)),
		/** Draws a number from `min` up to `max`, evenly spread. */
		between: (min: number, max: number) => min + next() * (max - min),
		/** Returns true with probability `p`. */
		chance: (p: number) => next() < p,
		weighted,
		pick,
		/** Draws someone from FIRST_NAMES and LAST_NAMES, with an email made of their name. */
		person: () => {
			const first = pick(FIRST_NAMES);
			const last = pick(LAST_NAMES);
			const ascii = (s: string) =>
				s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
			return {
				first,
				last,
				name: `${first} ${last}`,
				email: `${ascii(first)}.${ascii(last)}@example.com`
			};
		},
		/** Draws a value in [0, 1) leaning towards 0: many small amounts, a few large ones. */
		small: () => next() ** 2,
		/** Draws a roughly standard normal number, from four uniform draws. */
		normal: () => (next() + next() + next() + next() - 2) * 1.7,
		/** Draws a moment from `start` to `start + span`, in whole `step`s. */
		time: (start: number, span: number, step = 1) =>
			start + Math.floor(next() * (span / step)) * step,
		/** Draws `n` values of a random walk from `start`: each step moves by `drift` ± up to `swing`, as a share. */
		walk: (start: number, n: number, drift: number, swing: number) => {
			let v = start;
			return Array.from({ length: n }, () => {
				v *= 1 + drift + (next() - 0.5) * 2 * swing;
				return v;
			});
		}
	});
}

export type Random = ReturnType<typeof random>;

/** Draws `n` moments of a service's day from `start` (08:00), busier around noon, in order. */
export function logTimes(r: Random, n: number, start: number): number[] {
	return Array.from({ length: n }, () => {
		const around = (r() + r() + r()) / 3;
		return start + Math.floor(around * 12 * HOUR + r() * MINUTE);
	}).sort((a, b) => a - b);
}

export const FIRST_NAMES = [
	'Ann',
	'Bob',
	'Cleo',
	'Dan',
	'Eva',
	'Filip',
	'Greta',
	'Hugo',
	'Iris',
	'Jan'
];
export const LAST_NAMES = [
	'Novak',
	'Smith',
	'Müller',
	'Kowalski',
	'Svoboda',
	'Silva',
	'Berg',
	'Horvat'
];
export const CITIES = [
	'Prague',
	'Brno',
	'Vienna',
	'Berlin',
	'Warsaw',
	'Bratislava',
	'Lisbon',
	'Oslo'
];
