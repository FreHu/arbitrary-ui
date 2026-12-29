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
const NEEDS_ASCII = /[\u200e\u200f\u061c]|(?![0-9])\p{Nd}/u;

/** Rewrites text with ASCII digits and an ASCII minus, direction marks dropped, separators kept. */
export const asciiDigits = (cell: string) =>
	cell
		.replace(BIDI_MARKS, '')
		.replace(OTHER_DIGIT, (c) => DIGITS.get(c) ?? (c === '−' ? '-' : c));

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
/** Matches a currency beside an amount: its sign, its code, or how its country writes it. Not bitcoin's sign. */
const CURRENCY = `(?!₿)\\p{Sc}|[A-Z]{1,3}\\$|(?:${CURRENCY_CODES.join('|')})|Kč|zł|kr\\.?|Ft|лв\\.?|руб\\.?|грн\\.?|Fr\\.?`;
const S = '[ \\u00a0\\u202f\\u2009]?';
const BEFORE = new RegExp(
	`^(')?(\\()?([-+−])?${S}(${CURRENCY})?${S}([-+−])?$`,
	'u'
);
const AFTER = new RegExp(
	`^${S}(?:([%％])|(${CURRENCY}))?${S}([-−])?(\\))?$`,
	'u'
);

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

/** Remembers what each text around digits says: a column repeats a few. */
const known = new Map<string, Around | undefined>();

function around(text: string, side: 'before' | 'after'): Around | undefined {
	const key = side === 'before' ? `${text}0` : text;
	if (known.has(key)) return known.get(key);
	const m = (side === 'before' ? BEFORE : AFTER).exec(text);
	let made: Around | undefined;
	if (m) {
		const [, a, b, c, d, e] = m;
		made =
			side === 'before'
				? {
						minus: !!b || [c, e].some((s) => s === '-' || s === '−'),
						signs: [b, c, e].filter(Boolean).length,
						open: !!b,
						plus: c === '+' || e === '+',
						percent: false,
						currency: d,
						apostrophe: !!a
					}
				: {
						minus: !!c,
						signs: c ? 1 : 0,
						open: !!d,
						plus: false,
						percent: !!a,
						currency: b,
						apostrophe: false
					};
	}
	if (known.size > 2000) known.clear();
	known.set(key, made);
	return made;
}

/** Holds the most characters an amount has around its digits. */
const MOST_AROUND = 8;
/** Lists the small letters currencies are written with: `kr`, `zł`, `Ft`. */
const SMALL_LETTERS = [...'krzt'].map((c) => c.charCodeAt(0));
/** Holds the longest text looked at: a number has 300 decimals at most, as more could read as 0. */
const LONGEST = 330;
/** Holds the digits a whole number has at most, as JSON numbers stay exact. */
const MOST_DIGITS = 15;

/** Describes an amount written as text. */
export interface AmountText {
	/** Holds the number; of a text that could be two, the one whose mark groups thousands. */
	n: number;
	/** Holds the other number of a text that could be two: `1,120` as 1.12. Its one mark is `group`. */
	twoWays?: number;
	/** Holds the character that groups digits, any space as ` `, either apostrophe as `'`. */
	group?: string;
	/** Holds the character before the decimals. */
	decimal?: string;
	/** Says the digits are grouped as India does, the last three, then twos. */
	twos?: true;
	percent?: true;
	/** Holds the currency as written beside the number: `$`, `EUR`, `Kč`. */
	currency?: string;
	/** Says it has a plus, parentheses, a minus after it or an apostrophe before it, which a number doesn't keep. */
	marked?: true;
}

/** Holds what `scan` found last, reused: a column of a million cells makes no object a cell. */
const found = {
	n: 0,
	twoWays: undefined as number | undefined,
	group: 0,
	decimal: 0,
	twos: false,
	/** Counts its digits. */
	digits: 0,
	before: undefined as Around | undefined,
	after: undefined as Around | undefined
};

const [COMMA, DOT, SPACE, APOSTROPHE] = [44, 46, 32, 39];
const [ARABIC_DECIMAL, ARABIC_GROUP] = [0x66b, 0x66c];

/** Gives the character a mark between digits stands for, 0 for none. */
function markOf(code: number): number {
	switch (code) {
		case COMMA:
		case DOT:
		case SPACE:
		case APOSTROPHE:
		case ARABIC_DECIMAL:
		case ARABIC_GROUP:
			return code;
		case 0xa0:
		case 0x202f:
		case 0x2009:
			return SPACE;
		case 0x2019:
			return APOSTROPHE;
		default:
			return 0;
	}
}

const isDigit = (code: number) => code >= 48 && code <= 57;
const isDecimalMark = (code: number) =>
	code === COMMA || code === DOT || code === ARABIC_DECIMAL;
const POWERS = Array.from({ length: MOST_DIGITS + 1 }, (_, i) => 10 ** i);

/** Reads `text` into `found`; false for a text that is no amount. */
function scan(text: string): boolean {
	const { length } = text;
	if (!length || length > LONGEST) return false;
	let first = 0;
	let code = text.charCodeAt(0);
	let other = false;
	while (!isDigit(code)) {
		other ||= code > 127;
		// A small letter no currency has, as most text soon does: `Item 12`.
		if (code > 96 && code < 123 && !SMALL_LETTERS.includes(code)) return false;
		if (++first === length || first > MOST_AROUND) {
			if (!other || !NEEDS_ASCII.test(text)) return false;
			return scan(asciiDigits(text));
		}
		code = text.charCodeAt(first);
	}
	let end = length;
	while (!isDigit((code = text.charCodeAt(end - 1)))) {
		other ||= code > 127;
		if (length - --end > MOST_AROUND) return false;
	}
	if (other && NEEDS_ASCII.test(text)) return scan(asciiDigits(text));
	// A mark before the digits is the decimals': `.5`.
	if (first > 0) {
		code = text.charCodeAt(first - 1);
		if (code === COMMA || code === DOT) first--;
	}
	const start = first;
	let group = 0;
	let decimal = 0;
	let marks = 0;
	/** Counts the digits since the last mark, those before the first one, and all. */
	let run = 0;
	let lead = 0;
	let digits = 0;
	let value = 0;
	let threes = true;
	let twos = true;
	for (let i = start; i < end; i++) {
		code = text.charCodeAt(i);
		if (isDigit(code)) {
			run++;
			digits++;
			value = value * 10 + code - 48;
			continue;
		}
		if (code > 127 && !markOf(code) && NEEDS_ASCII.test(text))
			return scan(asciiDigits(text));
		const mark = markOf(code);
		if (!mark || decimal) return false;
		if (!marks++) {
			group = mark;
			lead = run;
		} else if (mark === group) {
			threes &&= run === 3;
			twos &&= run === 2;
		} else {
			if (run !== 3 || !isDecimalMark(mark)) return false;
			decimal = mark;
		}
		run = 0;
	}
	const zeroFirst = text.charCodeAt(start) === 48;
	const whole = decimal ? digits - run : digits;
	/** Tells whether the marks group the digits before the decimals. */
	let groups = false;
	if (marks) {
		const between = marks - (decimal ? 2 : 1);
		if (!between) twos = false;
		// Groups of three, or India's, which commas make: `3 92 232` is a color.
		groups =
			group !== ARABIC_DECIMAL
			&& lead > 0
			&& !zeroFirst
			&& (decimal > 0 || run === 3)
			&& ((lead <= 3 && threes)
				|| (lead <= 2 && twos && group !== SPACE && group !== APOSTROPHE));
	}
	let twoWays = false;
	if (!marks) {
		if (zeroFirst && digits > 1) return false;
	} else if (decimal) {
		if (!groups) return false;
	} else if (marks === 1 && isDecimalMark(group) && !(zeroFirst && lead > 1)) {
		twoWays = groups;
		if (!groups) {
			decimal = group;
			group = 0;
		}
	} else if (!groups) return false;
	if ((decimal && !group ? lead : whole) > MOST_DIGITS) return false;
	if (group === DOT && marks === 3 && !decimal && isAddress(text)) return false;
	found.n = value;
	if (decimal)
		found.n =
			digits <= MOST_DIGITS
				? value / POWERS[run]
				: Number(digitsBetween(text, start, end, decimal));
	found.twoWays = twoWays ? value / 1000 : undefined;
	found.group = marks ? group : 0;
	found.decimal = decimal;
	found.twos = groups && twos;
	found.digits = digits;
	found.before = undefined;
	found.after = undefined;
	if (!start && end === length) return true;
	if (start === 1 && end === length && text.charCodeAt(0) === 45) {
		negate();
		return true;
	}
	const before = around(text.slice(0, start), 'before');
	const after = before && around(text.slice(end), 'after');
	if (
		!after
		|| before.open !== after.open
		|| before.signs + after.signs > 1
		|| (before.currency && (after.currency || after.percent))
	)
		return false;
	// A phone number with its country's code; `(1)` may be a note's number, and `17-` a cut word.
	if (
		before.plus
		&& !decimal
		&& digits > 7
		&& !before.currency
		&& !after.currency
	)
		return false;
	if (
		(before.open || after.minus)
		&& !marks
		&& !before.currency
		&& !after.currency
	)
		return false;
	if (before.apostrophe && !decimal) return false;
	found.before = before;
	found.after = after;
	if (before.minus || after.minus) negate();
	return true;
}

function negate() {
	found.n = -found.n;
	if (found.twoWays !== undefined) found.twoWays = -found.twoWays;
}

/** Writes the digits from `start` to `end` as a program does, `decimal` as a dot and nothing between them. */
function digitsBetween(
	text: string,
	start: number,
	end: number,
	decimal: number
): string {
	let out = '';
	for (let i = start; i < end; i++) {
		const code = text.charCodeAt(i);
		if (isDigit(code)) out += text[i];
		else if (code === decimal) out += '.';
	}
	return out;
}

/** Reads an amount; undefined for a text that is none. One that could be two numbers has both. */
export function readAmount(text: string): AmountText | undefined {
	if (!scan(text)) return undefined;
	const { n, twoWays, group, decimal, twos, before, after } = found;
	const currency = before?.currency ?? after?.currency;
	return {
		n,
		...(twoWays !== undefined && { twoWays }),
		...(group && { group: String.fromCharCode(group) }),
		...(decimal && { decimal: String.fromCharCode(decimal) }),
		...(twos && { twos }),
		...(after?.percent && { percent: true }),
		...(currency && { currency }),
		...(isMarked() && { marked: true })
	};
}

/** Tells whether what `scan` found has a sign a number doesn't keep. */
const isMarked = () =>
	!!found.before
	&& (found.before.plus
		|| found.before.open
		|| found.before.apostrophe
		|| found.after!.minus);

/** Tells whether what `scan` found is digits alone, a minus before them or not. */
const isBare = () =>
	!found.before
	|| (!found.before.currency
		&& !found.after!.currency
		&& !found.after!.percent
		&& !isMarked());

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
	const { before, after, group, decimal } = found;
	const currency = before?.currency ?? after?.currency;
	const percent = !!after?.percent;
	const signed = isMarked();
	if (
		!currency
		&& !percent
		&& !signed
		&& !before
		&& !(group && (decimal || group !== SPACE))
	)
		return undefined;
	const n = settledBy(marks);
	if (n === undefined) return undefined;
	return {
		n,
		kind: writtenKind(currency, percent),
		...(currency && { currency }),
		...(signed && !before?.apostrophe && { signed })
	};
}

/** Gives the digits of an amount written as text, read as `n`, with a dot before its decimals: `1234.50`. */
export function digitsOf(text: string, n: number): string {
	const ascii = asciiDigits(text);
	if (!scan(ascii)) return String(n);
	const mark = found.decimal || (n === found.twoWays ? found.group : 0);
	const digits = digitsBetween(ascii, 0, ascii.length, mark);
	return `${n < 0 ? '-' : ''}${digits.startsWith('.') ? '0' : ''}${digits}`;
}

function writtenKind(currency: string | undefined, percent: boolean) {
	if (currency) return 'money';
	return percent ? 'percent' : 'grouped';
}

/** Gives the number `scan` found, of two the one `marks` say; undefined where they don't, or say another way. */
function settledBy(marks: Marks | undefined): number | undefined {
	const { n, twoWays, group, decimal, twos } = found;
	const strict = marks && 'groups' in marks ? marks : undefined;
	if (!strict) {
		if (twoWays === undefined) return n;
		const { comma, dot } = (marks ?? {}) as Separators;
		const role = group === COMMA ? comma : dot;
		return role && (role === 'group' ? n : twoWays);
	}
	const by = group && String.fromCharCode(group);
	if (twoWays !== undefined && by === strict.decimal) return twoWays;
	if (by && !strict.groups.includes(by)) return undefined;
	if (decimal && String.fromCharCode(decimal) !== strict.decimal)
		return undefined;
	return twos && !strict.twos ? undefined : n;
}

/** Gives the currency a text writes beside its amount, as written: `$`, `EUR`; undefined for any other text. */
export const currencyWritten = (text: string): string | undefined =>
	scan(text) ? (found.before?.currency ?? found.after?.currency) : undefined;

/** Tells whether a text may write an amount or a length, by how it starts: a digit soon, or the P of an ISO duration. */
export function mayWriteAmount(text: string): boolean {
	const first = text.charCodeAt(0);
	if (isDigit(first) || first === 80 || first === 112) return true;
	const end = Math.min(text.length, MOST_AROUND + 1);
	let other = first > 127;
	for (let i = 1; i < end; i++) {
		const code = text.charCodeAt(i);
		if (isDigit(code)) return true;
		other ||= code > 127;
	}
	return other && NEEDS_ASCII.test(text);
}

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
const mayList = () => found.decimal === COMMA && !found.group && isBare();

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
	/** Says every amount has a currency, and that some with its thousands apart is ten thousand or more. */
	money: boolean;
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
		money: true,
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
		digits ||= found.digits;
		e.sameLength &&= digits === found.digits;
		if (!found.before?.currency && !found.after?.currency) e.money = false;
		if (twoWays !== undefined) {
			if (group === COMMA) e.commaTwoWays++;
			else e.dotTwoWays++;
			e.big ||= Math.abs(n) >= 10_000;
			e.irregular ||= group === DOT;
			continue;
		}
		e.commaGroups ||= group === COMMA;
		e.dotGroups ||= group === DOT;
		e.commaDecimal ||= decimal === COMMA;
		e.dotDecimal ||= decimal === DOT;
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
 * `1,234.50`, `12,5`, `1.234.567`. Whole amounts of money (`€41,850`) count as thousands, as money has no
 * three decimals. A plain `12.5` says that a comma groups; that a dot groups takes a column showing it.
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
		const money = e.money && e.big;
		all.commaGroups ||= e.commaGroups || (money && e.commaTwoWays > 0);
		all.dotGroups ||= e.dotGroups || (money && e.dotTwoWays > 0);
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

/** Tells whether a text could be two amounts, such as `1,120` or `$1.120`; plain digits with a dot are a program's number. */
export const couldBeTwo = (text: string): boolean =>
	scan(text)
	&& found.twoWays !== undefined
	&& (found.group === COMMA || !isBare());

/** Says what the marks are in the texts of a column that could be two numbers (marksBy), in a file that parts no cells. */
export const marksIn = (
	cells: readonly string[],
	table: () => Separators
): Separators => marksBy(evidenceOf(cells, {}), table, {});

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
		const spelled = e.commaGroups || e.dotDecimal || e.commaDecimal;
		if (!spelled && rest.some((c) => CODE.test(c))) return undefined;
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
				found.group === COMMA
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
	const around = found.after;
	if (found.before?.currency || around?.currency) return undefined;
	if ((around?.percent ?? false) !== percent) return undefined;
	const n = settledBy(marks);
	if (n === undefined) return undefined;
	const mark =
		found.decimal || (found.twoWays !== undefined && n === found.twoWays)
			? marks.decimal
			: '';
	// No locale leaves out the zero of `,5`.
	if (mark && Math.abs(n) < 1 && !/0\D/.test(text)) return undefined;
	const ascii = asciiDigits(text);
	return (
		(n < 0 || Object.is(n, -0) ? '-' : '')
		+ digitsBetween(ascii, 0, ascii.length, mark ? mark.charCodeAt(0) : 0)
	);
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
	if (!scan(text) || found.after?.percent) return undefined;
	if (commas && mayList()) return undefined;
	const { n, twoWays, group } = found;
	return twoWays === undefined || (commas && group === COMMA) ? n : twoWays;
}
