/**
 * Reads back numbers written the way a locale writes them: `1 234,56` (Czech), `1.234.567,8`
 * (German), `1’234.5` (Swiss), `1,23,456` (Indian), `١٬٢٣٤٫٥` (Arabic), with any numbering system's
 * digits. What locales write is CLDR's, as the browser's Intl.NumberFormat formats it; the spec
 * reads back what every locale it knows writes.
 */
import { escapeRegExp, NUMBER } from '../guards';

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

/** Matches four numbers up to 255 apart by dots: an IPv4 address, though each could be a group of digits. */
const ADDRESS =
	/^(?:(?:25[0-5]|2[0-4]\d|1\d\d|\d{1,2})\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|\d{1,2})$/;

/** Tells whether a text is an IPv4 address (`192.168.100.101`), which is never a number. */
export const isAddress = (text: string): boolean => ADDRESS.test(text);

/** Tells whether some locale writes a number so, whichever it is. */
export function readsAsNumberSomehow(cell: string): boolean {
	if (!STARTS_AS_NUMBER.test(cell) || isAddress(cell)) return false;
	const text = asciiDigits(cell);
	return CONVENTIONS.some((c) => c.re.test(text));
}

/** Matches a currency beside an amount: its sign, its code, or how its country writes it. */
const ANY_CURRENCY =
	/^(?:\p{Sc}|(?:USD|EUR|GBP|CZK|CHF|JPY|PLN|HUF|SEK|NOK|DKK|CAD|AUD|RON|BGN|UAH|TRY|INR|CNY)\b)\s?|\s?(?:\p{Sc}|\b(?:USD|EUR|GBP|CZK|CHF|JPY|PLN|HUF|SEK|NOK|DKK|CAD|AUD|RON|BGN|UAH|TRY|INR|CNY)|Kč|zł|kr\.?|Ft|лв\.?|руб\.?|грн\.?|Fr\.?)$/u;
/** Matches a sign on either side of a number. */
const SIGN = /^[-+−]\s?|\s?[-−]$/;
/** Matches a phone number with its country's code. */
const CALLING = /^\+\d{1,3}(?:[ .-]?\d{2,4}){2,}$/;

/**
 * Tells whether a text is plainly an amount, written in whatever way: `1.234,50`, `1.000,00-`, `(500,00)`,
 * `+100,00`, `9,50 €`, `,5`, `1,2E+03`, `9,5 %`. What a locale reads of them is narrower: the rest is named.
 */
export function looksLikeAmount(text: string): boolean {
	if (!/\d/.test(text) || CALLING.test(text)) return false;
	const inside = /^\((.+)\)$/.exec(text)?.[1] ?? text;
	const bare = inside
		.replace(PERCENT, '')
		.replace(SIGN, '')
		.replace(ANY_CURRENCY, '')
		.replace(SIGN, '');
	return (
		readsAsNumberSomehow(bare)
		|| /^[.,]\d+$/.test(bare)
		|| /^\d+(?:[.,]\d+)?[eE][-+]?\d+$/.test(bare)
	);
}

/** Matches digits that name something: a code with a zero first, or more of them than a number holds. */
export const CODE = /^-?0\d+$|^-?\d{16,}$/;

/**
 * Ends a percentage that was read, in a column where another wasn't: `9,5 %` is kept as `9.5 %` with this space,
 * and `3.5%` beside it stays what the file has. Both would be `…%` otherwise, and count alike.
 */
export const READ_PERCENT = '\u202f%';

/**
 * Tells whether a text left in a column with cells that aren't read (FieldOptions.unread) is one of them: an
 * amount written another way than its file is stated to, one that could be two, or a code among amounts.
 */
export const isUnreadNumber = (text: string): boolean => {
	if (text.endsWith(READ_PERCENT)) return false;
	return /^-?\d+$/.test(text) ? CODE.test(text) : looksLikeAmount(text);
};

const read = (cell: string, c: Convention) =>
	Number(cell.split(c.group).join('').replace(c.decimal, '.'));

/** Says what a comma and a dot are in a table's numbers, as far as its columns show; unset where they don't, or disagree. */
export interface Separators {
	comma?: 'group' | 'decimal';
	dot?: 'group' | 'decimal';
}

const allows = (c: Convention, { comma, dot }: Separators) =>
	!(comma === 'group' && c.decimal === ',')
	&& !(comma === 'decimal' && c.group === ',')
	&& !(dot === 'group' && c.decimal === '.')
	&& !(dot === 'decimal' && c.group === '.');

/** Matches a currency's sign beside an amount; not bitcoin's, whose amounts have more than two decimals. */
const CURRENCY = /^(-?)(?!₿)\p{Sc}\s?|\s?(?!₿)\p{Sc}$/u;
const DOT_TWO_WAYS = /^-?[1-9]\d{0,2}\.\d{3}$/;
const PERCENT = /\s?%$/;
const COMMA_TWO_WAYS = /^-?[1-9]\d{0,2},\d{3}$/;

/** Gives both numbers that text such as `28,893` could be; undefined for text that reads one way, or as no number. */
export const bothReadings = (text: string) =>
	COMMA_TWO_WAYS.test(text)
		? { whole: text.replace(',', ''), decimal: text.replace(',', '.') }
		: undefined;

/** Matches an amount of ten thousand and up with its thousands apart; `€1,479` could be a price per liter. */
const THOUSANDS = /^-?[1-9]\d{1,2}[.,]\d{3}$/;

/**
 * Finds what a comma and a dot are in the numbers of a table, from the columns that read one way:
 * `1,234.50`, `12,5`, `1.234.567`. Whole amounts of money (`€41,850`) count as thousands, as money has no
 * three decimals. The words in `missing` stand for no value. A plain `12.5` says that a comma groups; that a dot groups takes a column showing it.
 *
 * Where nothing else says, a column whose every number of a thousand and up has a comma, with smaller
 * whole numbers beside them, has thousands: a decimal would sooner or later have another number of
 * digits. One with a comma in every cell could be measured to three decimals (`1,479`), so it counts only
 * where `people` wrote the table, as in markdown, and it reaches ten thousand.
 */
export function separatorsIn(
	columns: Iterable<readonly string[]>,
	missing: ReadonlySet<string> = new Set(),
	{ people = false } = {}
): Separators {
	let thousands = false;
	const seen = { comma: new Set<string>(), dot: new Set<string>() };
	for (const cells of columns) {
		let money = true;
		const amounts: string[] = [];
		let fits = CONVENTIONS;
		/** Remembers that a dot can only be a decimal by now, or that `1.234` was seen: more of the same says nothing new. */
		let dotDecimal = false;
		let dotTwoWays = false;
		/** Counts the cells such as `6,420` and the whole numbers below a thousand; any other cell ends the count. */
		let commas = 0;
		let small = 0;
		let regular = true;
		for (const cell of cells) {
			if (NUMBER.test(cell)) {
				money = false;
				if (Math.abs(Number(cell)) < 1000) small++;
				else regular = false;
				if (!cell.includes('.') || dotDecimal) continue;
				const twoWays = DOT_TWO_WAYS.test(cell);
				if (twoWays && dotTwoWays) continue;
				dotTwoWays ||= twoWays;
			} else if (missing.has(cell)) continue;
			else if (isAddress(cell)) {
				fits = [];
				break;
			} else if (COMMA_TWO_WAYS.test(cell)) commas++;
			else regular = false;
			const bare = cell.replace(CURRENCY, '$1');
			money &&= bare !== cell;
			const n = asciiDigits(bare.replace(PERCENT, ''));
			fits = fits.filter((c) => c.re.test(n));
			if (!fits.length) break;
			dotDecimal = fits.every((c) => c.decimal === '.');
			amounts.push(n);
		}
		if (!fits.length) continue;
		thousands ||=
			regular
			&& commas > 1
			&& (small > 0 || (people && amounts.some((n) => THOUSANDS.test(n))));
		for (const [name, char] of [
			['comma', ','],
			['dot', '.']
		] as const) {
			if (!amounts.some((n) => n.includes(char))) continue;
			const roles = new Set(
				fits.map((c) => (c.group === char ? 'group' : 'decimal'))
			);
			if (roles.size === 1) seen[name].add([...roles][0]);
			else if (money && amounts.some((n) => THOUSANDS.test(n)))
				seen[name].add('group');
		}
	}
	const only = (s: Set<string>) =>
		s.size === 1 ? ([...s][0] as 'group' | 'decimal') : undefined;
	const comma = only(seen.comma);
	const dot = only(seen.dot);
	// Written two ways in one table: neither says how another column is written.
	if (seen.comma.size > 1 || seen.dot.size > 1 || (comma && comma === dot))
		return {};
	if (comma) return { comma, dot };
	if (dot) return { comma: dot === 'group' ? 'decimal' : 'group', dot };
	return thousands ? { comma: 'group' } : {};
}

/** Tells whether `separators` say that `group` groups digits; more than one dot can still be a phone number's (`777.123.456`). */
const groupsIn = (cells: string[], group: string, s: Separators) =>
	group === ','
		? s.comma === 'group'
		: group === '.'
			&& s.dot === 'group'
			&& cells.every((n) => n.indexOf('.') === n.lastIndexOf('.'));

/**
 * Reads a column's cells as numbers, when every cell reads as a number by one convention and every
 * convention that reads them all agrees on the values: `1,234` alone could be a thousand or a
 * decimal, so it stays text. A column of same-length grouped numbers without decimals stays
 * text too: `777 123 456` is a phone number, not an amount. `commaDecimal: false` where a comma
 * in a cell more likely lists things (`"1,5"` in a comma-separated file). `separators`: what the rest of the
 * table says a comma and a dot are (separatorsIn), which settles a column that reads two ways.
 */
export function localNumbers(
	cells: string[],
	{
		commaDecimal = true,
		separators = {}
	}: { commaDecimal?: boolean; separators?: Separators } = {}
): number[] | undefined {
	// Text, dates and IDs, most of what reaches here, leave at their first cell.
	if (!STARTS_AS_NUMBER.test(cells[0] ?? '')) return undefined;
	const first = asciiDigits(cells[0]);
	const fits = CONVENTIONS.filter(
		(c) =>
			(commaDecimal || c.decimal !== ',')
			&& allows(c, separators)
			&& c.re.test(first)
	);
	if (fits.length === 0) return undefined;
	// One address in a column, and it holds addresses.
	if (fits.some((c) => c.group === '.') && cells.some(isAddress))
		return undefined;
	const norm = cells.map(asciiDigits);
	let values: number[] | undefined;
	let grouped = false;
	for (const c of fits) {
		if (!norm.every((n) => c.re.test(n))) continue;
		const v = norm.map((n) => read(n, c));
		if (values && v.some((x, i) => x !== values![i])) return undefined;
		values = v;
		grouped ||=
			norm.some((n) => n.includes(c.group))
			&& !(
				(commaDecimal || c.group !== ',')
				&& groupsIn(norm, c.group, separators)
			);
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
