// Remembers the digits a number was written with in a file, where a double holds fewer: 0.123456789012345678 reads
// as 0.12345678901234568. The number stays a number, so sorting, filters and charts work on it as on any
// other; what shows it, totals it or writes it out asks here for what was written. Kept by the object
// holding the number and its key, as the parsers that make those objects know them. A copy of the
// document (sent to a worker, a reactive snapshot) has new objects and so shows the double, as before.

/** Marks a decimal number's text, which Intl.NumberFormat formats digit for digit. */
export type DecimalText = `${number}`;

/** Holds, per object holding such numbers, each one's key and the digits written. */
const WRITTEN = new WeakMap<object, Map<string, DecimalText>>();

/** Counts the numbers remembered so far: none, and writing JSON out needn't look. */
let remembered = 0;

/** Tells whether any number's written digits are remembered: writing out can skip looking when none is. */
export const anyWritten = () => remembered > 0;

/** Remembers that `holder[key]` was written as `text`. */
export function rememberWritten(
	holder: object,
	key: string | number,
	text: string
) {
	let map = WRITTEN.get(holder);
	if (!map) WRITTEN.set(holder, (map = new Map()));
	map.set(String(key), text as DecimalText);
	remembered++;
}

/** Returns the digits `holder[key]` was written with, where its double holds fewer; else undefined. */
export function writtenAt(
	holder: unknown,
	key: string | number
): DecimalText | undefined {
	if (typeof holder !== 'object' || holder === null) return undefined;
	return WRITTEN.get(holder)?.get(String(key));
}

/** Counts the decimal places a number's text has: `0.25` 2, `2e-18` 18, `1.5e3` 0. */
export function decimalPlacesIn(text: string): number {
	const m = /^-?\d*(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
	return m ? Math.max(0, (m[1]?.length ?? 0) - Number(m[2] ?? 0)) : 0;
}

/** Matches a run of digits long enough, a point or not inside it, to hold more than a double: 16 or more. */
export const LONG_DIGITS = /\d(?:\.?\d){15}/;

/**
 * Writes a decimal's digits in one form whatever its spelling: sign, digits without leading or
 * trailing zeros, and where the point falls. `1.10`, `1.1` and `0.11e1` come out the same.
 */
function canonical(text: string): string {
	const m = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
	if (!m) return text;
	const [, sign, whole = '', fraction = '', exp = '0'] = m;
	const digits = whole + fraction;
	const lead = digits.search(/[1-9]/);
	if (lead < 0) return '0';
	const trimmed = digits.slice(lead).replace(/0+$/, '');
	const point = whole.length - lead + Number(exp);
	return `${sign}${trimmed}e${point}`;
}

/**
 * Tells whether a number written as `text` loses digits as the double `value`: true for
 * 0.123456789012345678, false for 1.10 (1.1 is the same decimal) or for 16 digits a double holds.
 */
export function losesDigits(text: string, value: number): boolean {
	return (
		Number.isFinite(value)
		&& LONG_DIGITS.test(text)
		&& canonical(text) !== canonical(String(value))
	);
}
