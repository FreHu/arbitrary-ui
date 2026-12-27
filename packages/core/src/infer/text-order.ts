// Orders texts as a sorted column does: durations by their length, versions by semver, IP addresses and numbers by their value,
// anything else in the data locale's order. Sorting (table.ts) and a formula's `<` both go by it.
import { NUMERIC_STRING, order } from './guards';
import { parseDuration } from './values/durations';
import { compareAddresses } from './values/ip';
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

/** Tells whether a text is a number written in digits: `-12.50`. */
export const isDigits = (s: string) => NUMERIC_STRING.test(s);

/** Holds how many characters of digits a double keeps for certain. */
const CERTAIN = 15;

/** Compares two numbers written in digits by their value, exact however many digits they have. */
export function compareDigits(a: string, b: string): number {
	if (a.length <= CERTAIN && b.length <= CERTAIN) return Number(a) - Number(b);
	const [x, y] = [a, b].map((s) => s.split('.'));
	const places = Math.max(x[1]?.length ?? 0, y[1]?.length ?? 0);
	const whole = ([int, fraction = '']: string[]) =>
		BigInt(int + fraction.padEnd(places, '0'));
	return order<bigint>(whole(x), whole(y));
}

/**
 * Compares two texts as a sorted column would order them. `asWritten`: in a column of versions or one forced to
 * text, whose `1.9` comes before `1.10`.
 */
export function compareTexts(a: string, b: string, asWritten = false): number {
	if (a === b) return 0;
	const addresses = asWritten ? undefined : compareAddresses(a, b);
	if (addresses !== undefined) return addresses;
	if (mayHaveKey(a) && mayHaveKey(b)) {
		if (!asWritten && isDigits(a) && isDigits(b)) return compareDigits(a, b);
		const keyed = compareTextKeys(textKey(a), textKey(b));
		if (keyed !== undefined) return keyed;
	}
	return collatorFor(undefined).compare(a, b);
}
