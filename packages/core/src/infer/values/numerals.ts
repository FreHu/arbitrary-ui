/**
 * Reads an amount written as text: `1,234.50`, `1 234,56`, `1.120`, `-12.5`, `$9.50`, `9,5 %`, `(500.00)`, in any
 * numbering system's digits. The one place that knows how amounts are spelled: a CSV's cells, a column's type, totals,
 * formulas and the stated locale all ask here, so a spelling learned once is known to all.
 *
 * A text says by itself what its comma and dot are, or could be two numbers (`1,120`). Which of the two it is, the
 * column's other cells say, then the table's (Separators).
 */
import { isAddress, isDottedVersion } from './ip';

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

/** Matches the direction marks some locales put before a minus. */
const BIDI_MARKS = /[\u200e\u200f\u061c]/g;
const OTHER_DIGIT = /\P{ASCII}/gu;

/** Rewrites text with ASCII digits and an ASCII minus, direction marks dropped, separators kept. */
export const asciiDigits = (cell: string) =>
	cell
		.replace(BIDI_MARKS, '')
		.replace(OTHER_DIGIT, (c) => DIGITS.get(c) ?? (c === '−' ? '-' : c));

/** Matches what is written otherwise than in ASCII, and stands for a digit, a minus, a space or an apostrophe. */
const HAS_KIN = /[\u200e\u200f\u061c\u2212\u00a0\u202f\u2009’]|[^\P{Nd}0-9]/u;
/** Rewrites text as asciiDigits does, any space as ` ` and either apostrophe as `'`. */
const withKin = (text: string) =>
	asciiDigits(text)
		.replace(/[\u00a0\u202f\u2009]/g, ' ')
		.replaceAll('’', "'");

/** Matches digits that name something: a code with a zero first, or more of them than a number holds. */
export const CODE = /^-?0\d+$|^-?\d{16,}$/;

/**
 * Lists the codes of currencies read beside an amount, or at a key's end: `9.50 EUR`, `priceUsd`. Not every ISO code:
 * ALL, TOP, PEN and MAD are words, and `totalAll` isn't in Albanian lek.
 */
export const CURRENCY_CODES =
	'USD EUR GBP CZK CHF JPY CNY PLN HUF SEK NOK DKK ISK CAD AUD NZD INR BRL MXN ARS CLP COP RUB TRY UAH RON BGN ZAR EGP NGN KES ILS AED SAR QAR KRW SGD HKD TWD THB IDR MYR VND PHP'.split(
		' '
	);
/** Names the currency of each sign only one country writes. */
export const SIGN_OF: Readonly<Record<string, string>> = {
	'€': 'EUR',
	Kč: 'CZK',
	zł: 'PLN',
	Ft: 'HUF',
	lei: 'RON',
	Fr: 'CHF',
	лв: 'BGN',
	руб: 'RUB',
	грн: 'UAH',
	'₽': 'RUB',
	'₴': 'UAH',
	'₹': 'INR',
	'₺': 'TRY',
	'₪': 'ILS',
	'฿': 'THB',
	'₫': 'VND',
	'₱': 'PHP',
	'₦': 'NGN',
	US$: 'USD',
	CA$: 'CAD',
	C$: 'CAD',
	A$: 'AUD',
	AU$: 'AUD',
	NZ$: 'NZD',
	HK$: 'HKD',
	S$: 'SGD',
	R$: 'BRL',
	MX$: 'MXN'
};

/**
 * Lists the signs several countries write, each with one of its currencies, which formats it: `$` is no US dollar by
 * itself. Such a sign stands as the currency of its amounts, unless a field or an option names it.
 */
export const SHARED_SIGNS: Readonly<Record<string, string>> = {
	$: 'USD',
	'£': 'GBP',
	'¥': 'JPY',
	'₩': 'KRW',
	kr: 'SEK'
};

/** Matches a currency beside an amount: its sign, its code, or how its country writes it. Not bitcoin's sign. */
const CURRENCY = `(?!₿)\\p{Sc}|[A-Z]{1,3}\\$|(?:${CURRENCY_CODES.join('|')})|(?:${Object.keys(
	{ ...SIGN_OF, ...SHARED_SIGNS }
)
	.filter((s) => /^\p{L}+$/u.test(s))
	.join('|')})\\.?`;
const BEFORE = new RegExp(`^'?\\(?[-+]? ?(${CURRENCY})? ?[-+]?$`, 'u');
const AFTER = new RegExp(`^ ?(?:[%％]|(${CURRENCY}))? ?-?\\)?$`, 'u');

/** Says what stands before or after an amount's digits. */
interface Around {
	minus: boolean;
	/** Counts the signs, parentheses one of them: an amount has one at most. */
	signs: number;
	open: boolean;
	plus: boolean;
	percent: boolean;
	currency: string | undefined;
	apostrophe: boolean;
}

/** Makes what reads the text on one side of the digits, remembering each: a column repeats a few. */
function aroundBy(pattern: RegExp): (text: string) => Around | undefined {
	const known = new Map<string, Around | undefined>();
	return (text) => {
		if (!text) return NOTHING_AROUND;
		if (known.has(text)) return known.get(text);
		const m = pattern.exec(text);
		const made = m ? aroundIn(text, m[1]) : undefined;
		if (known.size > 1000) known.clear();
		known.set(text, made);
		return made;
	};
}
const aroundIn = (text: string, currency?: string): Around => ({
	minus: /[-(]/.test(text),
	signs: text.match(/[-+(]/g)?.length ?? 0,
	open: /[()]/.test(text),
	plus: text.includes('+'),
	percent: /[%％]/.test(text),
	currency,
	apostrophe: text.startsWith("'")
});
const [leadOf, tailOf] = [aroundBy(BEFORE), aroundBy(AFTER)];
const NOTHING_AROUND = aroundIn('');

/** Holds the longest text looked at: a number has 300 decimals at most, as more could read as 0. */
const LONGEST = 330;
/** Holds the digits a whole number has at most, as JSON numbers stay exact. */
const MOST_DIGITS = 15;

/** Holds what `scan` found last, reused: a column of a million cells makes no object a cell. */
const found = {
	n: 0,
	twoWays: undefined as number | undefined,
	group: '',
	decimal: '',
	twos: false,
	/** Holds its digits, a dot before the decimals. */
	digits: '',
	/** Says it has more than digits and a hyphen before them. */
	spelled: false,
	before: NOTHING_AROUND,
	after: NOTHING_AROUND
};

/**
 * Parts a text into its digits, with the marks between them, and what stands around: eight characters at most, and
 * before them no small letter but those of `kr`, `zł` and `Ft`, so most text is ruled out soon.
 */
const PARTS = /^([^\da-jl-qsu-y]{0,8}?)([.,]?\d(?:.*\d)?)(\D{0,8})$/;
/** Matches digits in groups of three, or as India groups them (the last three, then twos), and any without groups. */
const DIGITS_WRITTEN =
	/^(?:[1-9]\d{0,2}(?:([., '٬])\d{3})(?:\1\d{3})*|[1-9]\d?(?:([.,٬])\d\d)(?:\2\d\d)*\2\d{3}|0|[1-9]\d*)?(?:([.,٫])(\d+))?$/;

let last = '';
let reads = false;
/** Reads a text into `found`; false for one that is no amount. A cell is asked about several times in a row: once is enough. */
function scan(text: string): boolean {
	if (text !== last) {
		reads = scanned(text);
		last = text;
	}
	return reads;
}

function scanned(given: string): boolean {
	if (given.length > LONGEST) return false;
	const text = HAS_KIN.test(given) ? withKin(given) : given;
	const parts = PARTS.exec(text);
	if (!parts) return false;
	const [, lead, amount, tail] = parts;
	const before = leadOf(lead);
	const after = before && tailOf(tail);
	if (!after) return false;
	const m = DIGITS_WRITTEN.exec(amount);
	if (!m) return false;
	const [, threes, twos, mark = '', decimals = ''] = m;
	const group = threes ?? twos ?? '';
	let whole = mark ? amount.slice(0, -decimals.length - 1) : amount;
	if (group) whole = whole.replaceAll(group, '');
	if (
		whole.length > MOST_DIGITS
		|| (mark && mark === group)
		|| (group === '.' && isAddress(amount))
	)
		return false;
	const { currency = after.currency } = before;
	const minus = before.minus || after.minus;
	const wrapped = before.open || after.minus;
	if (
		before.open !== after.open
		|| before.signs + after.signs > 1
		|| (before.currency && (after.currency || after.percent))
		// A phone number with its country's code; `(1)` may be a note's number, and `17-` a cut word.
		|| (before.plus && !mark && whole.length > 7 && !currency)
		|| (wrapped && !group && !mark && !currency)
		|| (before.apostrophe && !mark)
	)
		return false;
	found.digits = mark ? `${whole || '0'}.${decimals}` : whole;
	found.n = Number(found.digits);
	// One comma or dot with three digits after it: `1,120`.
	found.twoWays =
		!mark && !twos && whole.length < 7 && (group === ',' || group === '.')
			? found.n / 1000
			: undefined;
	found.group = group;
	found.decimal = mark;
	found.twos = !!twos;
	found.spelled =
		!['', '-'].includes(lead) || !!tail || !given.startsWith(lead);
	found.before = before;
	found.after = after;
	if (minus) negate();
	return true;
}

function negate() {
	found.n = -found.n;
	if (found.twoWays !== undefined) found.twoWays = -found.twoWays;
}

/** Gives both numbers of a text that could be two (`1,120`), as digits, and the mark they turn on; undefined for any other. */
export const bothReadings = (text: string) =>
	scan(text) && found.twoWays !== undefined
		? {
				whole: String(found.n),
				decimal: text.replace(found.group, '.'),
				mark: found.group
			}
		: undefined;

/** Gives the currency beside what `scan` found. */
const currencyFound = () => found.before.currency ?? found.after.currency;

/** Tells whether what `scan` found has a sign a number doesn't keep. */
const isMarked = ({ before, after } = found) =>
	before.plus || before.open || before.apostrophe || after.minus;

/** Tells whether what `scan` found is digits alone, a minus before them or not. */
const isBare = () => !currencyFound() && !found.after.percent && !isMarked();

/** Says how a column's amounts are written: what its marks are, as far as is known, or strictly one way. */
export type Marks = Separators | NumberMarks;

/** Describes an amount written as text with more than plain digits, its number settled. */
export interface WrittenAmount {
	n: number;
	/** Names what it is: a number written in groups or with a sign of its own, a percentage, an amount with its currency. */
	kind: 'grouped' | 'percent' | 'money';
	/** Holds the currency as written: `$`, `EUR`, `Kč`. */
	currency?: string;
	/** Says it has a sign a number doesn't keep, a plus or parentheses: it shows as written. */
	signed?: true;
}

/**
 * Reads a text that writes an amount with more than plain digits: `$9.50`, `5%`, `1,234.50`, `+3`. Undefined for any
 * other, for one that could be two numbers where `marks` don't say which, and for one another way than they strictly
 * say. Digits only spaces part may be a phone number (`777 123 456`): they are none.
 */
export function writtenAmount(
	text: string,
	marks?: Marks
): WrittenAmount | undefined {
	if (!scan(text)) return undefined;
	const { spelled, group, decimal } = found;
	if (!spelled && !(group && (decimal || group !== ' '))) return undefined;
	const n = settledBy(marks);
	if (n === undefined) return undefined;
	const currency = currencyFound();
	const other = found.after.percent ? 'percent' : 'grouped';
	return {
		n,
		kind: currency ? 'money' : other,
		...(currency && { currency }),
		...(isMarked() && !found.before.apostrophe && { signed: true })
	};
}

/** Gives the digits of an amount written as text, read as `n`, with a dot before its decimals: `1234.50`. */
export function digitsOf(text: string, n: number): string {
	if (!scan(text)) return String(n);
	const { digits, twoWays } = found;
	const read =
		n === twoWays ? `${digits.slice(0, -3)}.${digits.slice(-3)}` : digits;
	return n < 0 || Object.is(n, -0) ? `-${read}` : read;
}

/** Gives the number `scan` found, of two the one `marks` say; undefined where they don't, or say another way. */
function settledBy(marks: Marks | undefined): number | undefined {
	const { n, twoWays, group, decimal, twos } = found;
	const strict = marks && 'groups' in marks ? marks : undefined;
	if (!strict) {
		if (twoWays === undefined) return n;
		const { comma, dot } = (marks ?? {}) as Separators;
		const role = group === ',' ? comma : dot;
		return role && (role === 'group' ? n : twoWays);
	}
	if (twoWays !== undefined && group === strict.decimal) return twoWays;
	if (group && !strict.groups.includes(group)) return undefined;
	if (decimal && decimal !== strict.decimal) return undefined;
	return twos && !strict.twos ? undefined : n;
}

/** Gives the currency a text writes beside its amount, as written: `$`, `EUR`; undefined for any other text. */
export const currencyWritten = (text: string): string | undefined =>
	scan(text) ? currencyFound() : undefined;

const MAY_WRITE = /^(?:[Pp]|[^\da-jl-qsu-y]{0,8}\p{Nd})/u;
/** Tells whether a text may write an amount or a length, by how it starts: a digit soon, or the P of an ISO duration. */
export const mayWriteAmount = (text: string): boolean => MAY_WRITE.test(text);

/** Says what a comma and a dot are in a table's numbers, as far as its columns show; unset where they don't, or disagree. */
export interface Separators {
	comma?: 'group' | 'decimal';
	dot?: 'group' | 'decimal';
}

/** Says how a text's file writes: whether commas part its cells, and what words stand for no value. */
export interface CellsWritten {
	missing?: ReadonlySet<string>;
	/** Says commas part the cells: `"1,5"` in one more likely lists things. */
	commas?: boolean;
	/** Says people wrote the table, as in markdown. */
	people?: boolean;
}

/** Tells whether what `scan` found is one comma before decimals: a list, where commas part the cells (CellsWritten). */
const mayList = () => found.decimal === ',' && !found.group && isBare();

const NOTHING: ReadonlySet<string> = new Set();

/** Counts, over a column's cells, what `scan` finds: what its marks can only be, and what else settles them. */
interface Evidence {
	filled: number;
	amounts: number;
	/** Counts those that are lists of two numbers unless the table's decimals have commas (mayList). */
	lists: number;
	commaGroups: boolean;
	commaDecimal: boolean;
	dotGroups: boolean;
	dotDecimal: boolean;
	/** Counts the cells such as `6,420`, and those such as `1.420`. */
	commaTwoWays: number;
	dotTwoWays: number;
	/** Counts the whole numbers under a thousand; `irregular`: a cell is neither that nor `6,420`. */
	small: number;
	irregular: boolean;
	/** Says that some with its thousands apart is ten thousand or more. */
	big: boolean;
	/** Says every amount has as many digits. */
	sameLength: boolean;
}

function evidenceOf(
	cells: readonly string[],
	{ missing = NOTHING, commas = false }: CellsWritten
): Evidence {
	const e: Evidence = {
		filled: 0,
		amounts: 0,
		lists: 0,
		commaGroups: false,
		commaDecimal: false,
		dotGroups: false,
		dotDecimal: false,
		commaTwoWays: 0,
		dotTwoWays: 0,
		small: 0,
		irregular: false,
		big: false,
		sameLength: true
	};
	let digits = 0;
	let others = 0;
	for (const cell of cells) {
		if (missing.has(cell)) continue;
		e.filled++;
		if (!scan(cell)) {
			// Most of its cells can't be amounts any more.
			if (++others * 2 >= cells.length) return e;
			continue;
		}
		if (commas && mayList()) {
			e.lists++;
			e.irregular = true;
			continue;
		}
		e.amounts++;
		const { n, twoWays, group, decimal } = found;
		const { length } = found.digits.replace('.', '');
		digits ||= length;
		e.sameLength &&= digits === length;
		if (twoWays !== undefined) {
			if (group === ',') e.commaTwoWays++;
			else e.dotTwoWays++;
			e.big ||= Math.abs(n) >= 10_000;
			e.irregular ||= group === '.';
			continue;
		}
		e.commaGroups ||= group === ',';
		e.dotGroups ||= group === '.';
		e.commaDecimal ||= decimal === ',';
		e.dotDecimal ||= decimal === '.';
		if (!group && !decimal && Math.abs(n) < 1000) e.small++;
		else e.irregular = true;
	}
	return e;
}

/** Tells whether most of a column's cells are amounts. */
const mostAmounts = (e: Evidence) => e.amounts * 2 > e.filled;

/**
 * Gives what cells that read one way say of their marks; nothing where they contradict each other. In `one` column a
 * decimal comma says that a dot groups; in a table that takes a column showing it.
 */
function shownBy(
	e: Pick<
		Evidence,
		'commaGroups' | 'commaDecimal' | 'dotGroups' | 'dotDecimal'
	>,
	one = false
): Separators {
	const comma = e.commaGroups || e.dotDecimal;
	const dot = e.dotGroups || e.commaDecimal;
	if (comma === dot) return {};
	return comma
		? { comma: 'group', ...(e.dotDecimal && { dot: 'decimal' }) }
		: { comma: 'decimal', ...((one || e.dotGroups) && { dot: 'group' }) };
}

/**
 * Finds what a comma and a dot are in the numbers of a table, from the columns that read one way:
 * `1,234.50`, `12,5`, `1.234.567`. A plain `12.5` says that a comma groups; that a dot groups takes a column showing it.
 *
 * Where nothing else says, a column whose every number of a thousand and up has a comma, with smaller
 * whole numbers beside them, has thousands: a decimal would sooner or later have another number of
 * digits. One with a comma in every cell could be measured to three decimals (`1,479`), so it counts only
 * where `people` wrote the table, and it reaches ten thousand.
 */
export function separatorsIn(
	columns: Iterable<readonly string[]>,
	written: CellsWritten = {}
): Separators {
	let thousands = false;
	const all = {
		commaGroups: false,
		commaDecimal: false,
		dotGroups: false,
		dotDecimal: false
	};
	for (const cells of columns) {
		const e = evidenceOf(cells, written);
		if (!mostAmounts(e)) continue;
		thousands ||=
			!e.irregular
			&& e.commaTwoWays > 1
			&& (e.small > 0 || (!!written.people && e.big));
		all.commaGroups ||= e.commaGroups;
		all.dotGroups ||= e.dotGroups;
		all.commaDecimal ||= e.commaDecimal;
		all.dotDecimal ||= e.dotDecimal;
	}
	const said = shownBy(all);
	const contradicts =
		(all.commaGroups || all.dotDecimal) && (all.dotGroups || all.commaDecimal);
	return !said.comma && !contradicts && thousands ? { comma: 'group' } : said;
}

/**
 * Says what the marks of a column's cells are: as those that read one way show, then as the `table`'s other columns do.
 * A column that contradicts itself settles nothing, and no other column settles it.
 */
function marksBy(
	e: Evidence,
	table: () => Separators,
	{ commas }: CellsWritten
): Separators {
	let says = shownBy(e, true);
	if (!e.commaTwoWays && !e.dotTwoWays && !e.lists) return says;
	const contradicts =
		!says.comma && (e.commaGroups || e.commaDecimal || e.dotGroups);
	if (!says.comma && !contradicts) says = table();
	// Measured to three decimals, they would mostly have as many digits: `1,234` beside `56,789`.
	if (!says.comma && !contradicts && commas && !e.sameLength && !e.lists)
		says = { ...says, comma: 'group' };
	return says;
}

/** Matches digits in groups of three apart by spaces or dots, nine at least, as phone numbers are written. */
const PHONE = /^\d{3}(?:[\s.]\d{3}){2,}$/;

/** Names what of a column doesn't read: the first such cell, and how many there are. */
export interface UnreadCells {
	index: number;
	text: string;
	count: number;
}

/** Holds a column's cells read: numbers, texts as they were, blanks and words for no value missing. */
export interface CellNumbers {
	values: (number | string | undefined)[];
	/** Says what the marks are of amounts left as text, such as `$1,120`: they don't say it themselves. */
	marks?: Separators;
	/** Says which cells could be two numbers, where nothing settles it. */
	unread?: UnreadCells;
}

/**
 * Reads a column's cells as the numbers they are, each by itself: one that is no number stays text, and so does one
 * with more to it than digits (`$9.50`, `5%`, `+3`), whose value the column's type knows. A cell that could be two
 * numbers goes by the column's others, then by the `table`'s columns.
 *
 * Plain digits don't say whether they count or name something, so the others do: undefined where most cells are no
 * amounts, or some are codes (`007`), versions or addresses, or all are phone numbers. `semicolons` part the cells:
 * programs write them where the comma is their decimal separator, so `1.420` is not surely 1.42 there.
 */
export function cellNumbers(
	cells: readonly unknown[],
	table: () => Separators,
	written: CellsWritten & { semicolons?: boolean } = {}
): CellNumbers | undefined {
	const { missing = NOTHING, commas = false, semicolons = false } = written;
	const filled = cells.filter((c): c is string => typeof c === 'string');
	const e = evidenceOf(filled, written);
	if (
		!mostAmounts(e)
		&& !((e.amounts + e.lists) * 2 > e.filled && table().comma === 'decimal')
	)
		return undefined;
	if (e.amounts < e.filled) {
		const rest = filled.filter((c) => !missing.has(c) && !scan(c));
		if (rest.some((c) => isAddress(c) || isDottedVersion(c))) return undefined;
		if (rest.some((c) => CODE.test(c))) return undefined;
	}
	if (filled.every((c) => PHONE.test(c) || missing.has(c))) return undefined;
	const says = marksBy(e, table, written);
	const values = new Array<number | string | undefined>(cells.length);
	let unread: UnreadCells | undefined;
	let read = false;
	let marked = false;
	for (let i = 0; i < cells.length; i++) {
		const cell = cells[i];
		if (typeof cell !== 'string' || missing.has(cell)) continue;
		values[i] = cell;
		if (!scan(cell)) continue;
		const bare = isBare();
		if (!bare && found.twoWays === undefined) continue;
		if (commas && mayList() && says.comma !== 'decimal') continue;
		if (found.twoWays === undefined) values[i] = found.n;
		else {
			// Digits with a dot are how programs write a number, but where semicolons part the cells.
			const role =
				found.group === ','
					? says.comma
					: (says.dot ?? (bare && !semicolons ? 'decimal' : undefined));
			if (!role) {
				unread ??= { index: i, text: cell, count: 0 };
				unread.count++;
				continue;
			}
			if (!bare) {
				marked = true;
				continue;
			}
			values[i] = role === 'group' ? found.n : found.twoWays;
		}
		read = true;
	}
	if (!read && !unread && !marked) return undefined;
	return { values, ...(unread && { unread }), ...(marked && { marks: says }) };
}

/** Says how the digits of a number are written: the character before the decimals, and those that group thousands. */
export interface NumberMarks {
	decimal: string;
	groups: readonly string[];
	/** Says it may group as India does. */
	twos?: boolean;
}

/**
 * Reads a number written strictly by `marks` as its digits, a dot before the decimals: `1.234,50` as `1234.50`.
 * Undefined for one written another way. `percent`: reads the number of a percentage instead.
 */
export function digitsBy(
	text: string,
	marks: NumberMarks,
	percent = false
): string | undefined {
	if (!scan(text) || isMarked()) return undefined;
	if (currencyFound() || found.after.percent !== percent) return undefined;
	const n = settledBy(marks);
	if (n === undefined) return undefined;
	// No locale leaves out the zero of `,5`.
	if (/^\D*[.,٫]/.test(text)) return undefined;
	return digitsOf(text, n);
}

/** Tells whether a text is an amount, written in whatever way. */
export const isAmountText = (text: string): boolean =>
	scan(text) || EXPONENT.test(text);

/** Matches a number with an exponent, which may be a code too: no cell is read as one. */
const EXPONENT = /^[-+]?\d+(?:[.,]\d+)?[eE][-+]?\d+$/;

/**
 * Ends a percentage that was read, in a column where another wasn't: `9,5 %` is kept as `9.5 %` with this space,
 * and `3.5%` beside it stays what the file has. Both would be `…%` otherwise, and count alike.
 */
export const READ_PERCENT = '\u202f%';

/**
 * Tells whether a text left in a column with cells that aren't read (FieldOptions.unread) is one of them: an amount
 * or a code written another way than its file is stated to, or, where nothing is stated, one that could be two numbers.
 */
export function isUnread(
	text: string,
	o: { unread?: true | 'two-ways'; marks?: Marks } | undefined
): boolean {
	const unread = o?.unread;
	if (!unread) return false;
	if (unread === 'two-ways')
		return scan(text) && settledBy(o.marks) === undefined;
	if (text.endsWith(READ_PERCENT)) return false;
	if (/^-?\d+$/.test(text)) return CODE.test(text);
	if (o.marks && currencyWritten(text)) return settledBy(o.marks) === undefined;
	return isAmountText(text);
}

/**
 * Reads a cell alone as the amount it is, with or without a currency: `1,225` is a thousand where commas part the
 * cells, `1,5` one and a half where they don't. A percentage is none.
 */
export function amountOfCell(
	text: string,
	commas: boolean
): number | undefined {
	if (!scan(text) || found.after.percent) return undefined;
	if (commas && mayList()) return undefined;
	const { n, twoWays, group } = found;
	return twoWays === undefined || (commas && group === ',') ? n : twoWays;
}
