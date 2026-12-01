/**
 * Reads back numbers written the way a locale writes them: `1 234,56` (Czech), `1.234.567,8`
 * (German), `1’234.5` (Swiss), `1,23,456` (Indian), `١٬٢٣٤٫٥` (Arabic), with any numbering system's
 * digits. What locales write is CLDR's, as the browser's Intl.NumberFormat formats it; the spec
 * reads back what every locale it knows writes.
 */
import { escapeRegExp } from '../guards';

/** Holds the digits of every numbering system the browser formats, as their values. */
const DIGITS = (() => {
	const m = new Map<string, string>();
	for (const ns of Intl.supportedValuesOf('numberingSystem')) {
		const f = new Intl.NumberFormat(`en-u-nu-${ns}`, { useGrouping: false });
		for (let d = 0; d <= 9; d++) {
			const c = f.format(d);
			if ([...c].length === 1 && !m.has(c)) m.set(c, String(d));
		}
	}
	return m;
})();

const GROUPS = [',', '.', ' ', '\u00a0', '\u202f', "'", '’', '٬'];
const DECIMALS = ['.', ',', '٫'];
/** Matches the direction marks some locales put before a minus. */
const BIDI_MARKS = /[\u200e\u200f\u061c]/g;
const OTHER_DIGIT = /\P{ASCII}/gu;
const STARTS_AS_NUMBER = /^[\u200e\u200f\u061c]*[-−]?\p{Nd}/u;

/** Rewrites text with ASCII digits and an ASCII minus, direction marks dropped, separators kept. */
export const asciiDigits = (cell: string) =>
	cell
		.replace(BIDI_MARKS, '')
		.replace(OTHER_DIGIT, (c) => DIGITS.get(c) ?? (c === '−' ? '-' : c));

interface Convention {
	re: RegExp;
	group: string;
	decimal: string;
}

/**
 * Lists the ways to group digits: groups of three, or India's (the last three, then twos), or none; no leading zero, which an ID
 * or a ZIP code has. At most 15 digits before the decimal, as JSON numbers stay exact.
 */
const CONVENTIONS: Convention[] = DECIMALS.flatMap((decimal) =>
	GROUPS.filter((g) => g !== decimal).map((group) => {
		const g = escapeRegExp(group);
		const whole = `(?:[1-9]\\d{0,2}(?:${g}\\d{3}){1,4}|[1-9]\\d?(?:${g}\\d{2}){1,4}${g}\\d{3}|0|[1-9]\\d{0,14})`;
		return {
			group,
			decimal,
			// At most 300 decimals: more could pass a double's range and read as 0 (as NUMBER).
			re: new RegExp(`^-?${whole}(?:${escapeRegExp(decimal)}\\d{1,300})?$`)
		};
	})
);

const read = (cell: string, c: Convention) =>
	Number(cell.split(c.group).join('').replace(c.decimal, '.'));

/**
 * Reads a column's cells as numbers, when every cell reads as a number by one convention and every
 * convention that reads them all agrees on the values: `1,234` alone could be a thousand or a
 * decimal, so it stays text. A column of same-length grouped numbers without decimals stays
 * text too: `777 123 456` is a phone number, not an amount. `commaDecimal: false` where a comma
 * in a cell more likely lists things (`"1,5"` in a comma-separated file).
 */
export function localNumbers(
	cells: string[],
	{ commaDecimal = true } = {}
): number[] | undefined {
	// Text, dates and IDs, most of what reaches here, leave at their first cell.
	if (!STARTS_AS_NUMBER.test(cells[0] ?? '')) return undefined;
	const first = asciiDigits(cells[0]);
	const fits = CONVENTIONS.filter(
		(c) => (commaDecimal || c.decimal !== ',') && c.re.test(first)
	);
	if (fits.length === 0) return undefined;
	const norm = cells.map(asciiDigits);
	let values: number[] | undefined;
	let grouped = false;
	for (const c of fits) {
		if (!norm.every((n) => c.re.test(n))) continue;
		const v = norm.map((n) => read(n, c));
		if (values && v.some((x, i) => x !== values![i])) return undefined;
		values = v;
		grouped ||= norm.some((n) => n.includes(c.group));
	}
	if (!values) return undefined;
	const lengths = new Set(norm.map((n) => n.replace(/\D/g, '').length));
	if (
		grouped
		&& cells.length > 1
		&& lengths.size === 1
		&& values.every(Number.isInteger)
	)
		return undefined;
	return values;
}
