// Works out which comparison rules would let differing values pass as the same, and how many of them
// each would let pass: what a comparison's menu offers on a field, worked out from its values.
import { isPlainObject } from './guards';
import type { CompareOption, Tolerance } from './aui';
import { sameUnder, type CompareRule } from './compare';
import { isDateText, msDateMoment } from './values/date-text';

/** Holds two values that differ under the rules in force: before and after, or two files' values. */
export type ValuePair = readonly [unknown, unknown];

/** Holds a rule a field could take, and how many of its differing pairs it would let pass. */
export interface RuleSuggestion {
	/** Holds the rule: `false` leaves the field out, else what to add to its `compare`. */
	rule: false | CompareOption;
	passes: number;
}

/**
 * Lists the rules that would let some of `pairs` pass as the same, laid over `under`, the field's
 * rule in force. A tolerance is sized to `focus`, the pair the reader pointed at, else to the middle
 * difference among the numbers: the smallest round step that covers it, as a difference and as a
 * share of the larger. Leaving the field out comes last and lets every pair pass.
 */
export function compareSuggestions(
	pairs: readonly ValuePair[],
	under: CompareOption = {},
	focus?: ValuePair,
	/** Compares simple values as their text, as a pivot does (see sameUnder). */
	loose = false
): RuleSuggestion[] {
	if (!pairs.length) return [];
	const candidates: CompareOption[] = [];
	const has = (test: (a: unknown, b: unknown) => boolean) =>
		pairs.some(([a, b]) => test(a, b));
	const texts = (a: unknown, b: unknown) =>
		typeof a === 'string' && typeof b === 'string';
	if (!under.ignoreCase && has(texts)) candidates.push({ ignoreCase: true });
	if (!under.trim && has(texts)) candidates.push({ trim: true });
	if (!under.unordered && has((a, b) => Array.isArray(a) && Array.isArray(b)))
		candidates.push({ unordered: true });
	const numbers = (focus && numberPair(focus) ? [focus] : pairs).filter(
		numberPair
	);
	if (numbers.length) {
		const [a, b] = middle(numbers);
		const d = Math.abs(a - b);
		const larger = Math.max(Math.abs(a), Math.abs(b));
		candidates.push({ tolerance: roundUp(d) });
		if (larger) candidates.push({ tolerance: share(d / larger) });
	}
	const out: RuleSuggestion[] = [];
	for (const c of candidates) {
		const rule: CompareRule = { ...under, ...c, compared: true };
		const passes = pairs.filter(([a, b]) =>
			sameUnder(a, b, () => rule, { loose })
		).length;
		if (passes) out.push({ rule: c, passes });
	}
	out.push({ rule: false, passes: pairs.length });
	return out;
}

const numberPair = (p: ValuePair): p is readonly [number, number] =>
	typeof p[0] === 'number'
	&& typeof p[1] === 'number'
	&& Number.isFinite(p[0])
	&& Number.isFinite(p[1]);

/** Picks the pair whose difference is in the middle: one outlier doesn't size the tolerance. */
function middle(
	pairs: (readonly [number, number])[]
): readonly [number, number] {
	const sorted = [...pairs].sort(
		(x, y) => Math.abs(x[0] - x[1]) - Math.abs(y[0] - y[1])
	);
	return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Rounds `x` up to the next 1, 2 or 5 times a power of ten: 0.004 → 0.005, 0.03 → 0.05, 7 → 10. */
export function roundUp(x: number): number {
	if (x <= 0) return 0;
	const power = 10 ** Math.floor(Math.log10(x));
	const step = [1, 2, 5, 10].find((m) => m * power >= x * (1 - 1e-9))!;
	return Number((step * power).toPrecision(1));
}

/** Writes a share as a round percentage that covers it: 0.004 → "0.5%". */
const share = (x: number): Tolerance => `${roundUp(x * 100)}%`;

/** Lists the rules `compare` holds as separate choices, each as {@link compareSuggestions} offers it. */
export function rulesIn(
	compare: false | CompareOption | undefined
): (false | CompareOption)[] {
	if (compare === false) return [false];
	if (!isPlainObject(compare)) return [];
	return Object.entries(compare)
		.filter(([, v]) => v !== undefined && v !== false)
		.map(([k, v]) => ({ [k]: v }));
}

/**
 * Matches a field name that says it changes with every call: a request's or trace's id, the time a
 * response was made (`requestId`, `trace_id`, `timestamp`, `generatedAt`).
 */
const CHANGES_EVERY_CALL =
	/(?:request|trace|correlation|span)_?id$|^(?:timestamp|ts|server_?time|generated_?at|served_?at|responded_?at)$/i;

/** Holds one place a field is compared at, its two values there, and whether they differ. */
export interface ComparedPlace {
	field: string;
	differs: boolean;
	values: ValuePair;
}

/** Tells whether a value is a moment written as text, with its time of day: not a date alone. */
const isMoment = (v: unknown) =>
	typeof v === 'string'
	&& (msDateMoment(v) !== undefined || (isDateText(v) && /\d:\d\d/.test(v)));

/** Matches an opaque token: letters and digits both, no spaces, six or more (a UUID, a hash, an id). */
const TOKEN = /^(?=.*\d)(?=.*[a-z])[\w:.-]{6,}$/i;

/** Tells whether every value is a token, and no two on one side are the same. */
function allTokens(pairs: readonly ValuePair[]): boolean {
	for (const side of [0, 1] as const) {
		const seen = new Set<unknown>();
		for (const p of pairs) {
			const v = p[side];
			if (typeof v !== 'string' || !TOKEN.test(v) || seen.has(v)) return false;
			seen.add(v);
		}
	}
	return true;
}

/**
 * Holds a field worth leaving out of a comparison, and why: it holds a different moment in every item
 * (`times`), a different token in every item (`ids`), or differs and its name says it changes with
 * every call (`everyCall`).
 */
export interface AlwaysDiffering {
	field: string;
	why: 'times' | 'ids' | 'everyCall';
}

/**
 * Finds the fields that differ wherever they are compared and look like what changes by itself, worth
 * leaving out, in the order first met. A field differing in every place, in at least `min` of them,
 * qualifies when its values are moments or tokens: a price that changed in every item is the change
 * to see, a sync time isn't. Else its name may say it changes with every call.
 */
export function alwaysDiffering(
	places: readonly ComparedPlace[],
	min = 3
): AlwaysDiffering[] {
	const byField = Map.groupBy(places, (p) => p.field);
	return [...byField].flatMap(([field, at]): AlwaysDiffering[] => {
		if (!at.every((p) => p.differs)) return [];
		const pairs = at.map((p) => p.values);
		if (at.length >= min) {
			if (pairs.every(([a, b]) => isMoment(a) && isMoment(b)))
				return [{ field, why: 'times' }];
			if (allTokens(pairs)) return [{ field, why: 'ids' }];
		}
		return CHANGES_EVERY_CALL.test(field) ? [{ field, why: 'everyCall' }] : [];
	});
}
