// Orders texts as a sorted column does: durations by their length, versions by semver, numbers by their value,
// anything else in the data locale's order. Sorting (table.ts) and a formula's `<` both go by it.
import { NUMERIC_STRING, numberOfText, order } from './guards';
import { parseDuration } from './values/durations';
import { compareSemver, parseSemver, type Semver } from './values/semver';

const collators = new Map<string, Intl.Collator>();

export function collatorFor(locale: string | undefined): Intl.Collator {
	const key = locale ?? '';
	let collator = collators.get(key);
	if (!collator) {
		collator = new Intl.Collator(locale, {
			numeric: true,
			sensitivity: 'base'
		});
		collators.set(key, collator);
	}
	return collator;
}

/** Holds what a text is besides its letters, for comparing it. */
export interface TextKey {
	/** Holds a duration's length: as text "PT45M" would sort after "PT1H30M". */
	ms?: number;
	version?: Semver;
}

export const textKey = (s: string): TextKey => ({
	ms: parseDuration(s, true, { twoPart: 'm:ss' })?.ms,
	version: parseSemver(s)
});

/** Compares two texts' keys; undefined where they aren't two durations or two versions. */
export function compareTextKeys(a: TextKey, b: TextKey): number | undefined {
	if (a.ms !== undefined && b.ms !== undefined) return a.ms - b.ms;
	// Versions by semver: `1.0.0-rc.1` before `1.0.0`, `v1.2.0` among the rest.
	return a.version && b.version
		? compareSemver(a.version, b.version)
		: undefined;
}

/** Tells whether a text may be a duration or a version: a digit, a minus, a P or a v starts one. */
const mayHaveKey = (s: string) => /^[-\dPpv]/.test(s);

/** Reads a text of digits as the number it is, exact past 2^53; undefined for any other text. */
export const digitsOf = (s: string): number | bigint | undefined =>
	NUMERIC_STRING.test(s) ? numberOfText(s) : undefined;

/** Compares two texts as a sorted column would order them. */
export function compareTexts(a: string, b: string): number {
	if (a === b) return 0;
	if (mayHaveKey(a) && mayHaveKey(b)) {
		const x = digitsOf(a);
		const y = digitsOf(b);
		if (x !== undefined && y !== undefined) return order<number | bigint>(x, y);
		const keyed = compareTextKeys(textKey(a), textKey(b));
		if (keyed !== undefined) return keyed;
	}
	return collatorFor(undefined).compare(a, b);
}
