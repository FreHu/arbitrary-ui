// The values a formula works with beyond what the data holds as is: a calendar day, a moment, a
// duration and an amount of money. Data writes them as text and objects, so a value is read as one
// where an operation needs it: `'2026-03-04'` is a day for `-` and `<`, and text for `upper()`.
import { isPlainObject, NUMERIC_STRING } from '../guards';
import { compareDigits, compareTexts, isDigits } from '../text-order';
import { parseDuration } from '../values/durations';
import { compareAddresses } from '../values/ip';
import { bothReadings } from '../values/numerals';
import { stringify } from '../json';
import { isoMoment } from '../values/dates';
import { moneyOf } from '../values/money';
import { certain } from '../values/multiplier';
import { ownDecimals } from '../values/number-format';

export const DAY_MS = 86_400_000;

/** Holds a calendar day, which names no moment until a time zone is chosen: days since 1970-01-01. */
export class Day {
	readonly n: number;
	constructor(n: number) {
		this.n = n;
	}
	get iso(): string {
		return new Date(this.n * DAY_MS).toISOString().slice(0, 10);
	}
	/** Gives the year, month (1 to 12) and day of the month. */
	get parts(): [number, number, number] {
		const d = new Date(this.n * DAY_MS);
		return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
	}
	static of(y: number, m: number, d: number): Day {
		// Date.UTC reads a year below 100 as one of the 1900s: .NET writes a date never set as year 1.
		return new Day(new Date(0).setUTCFullYear(y, m - 1, d) / DAY_MS);
	}
}

/**
 * Holds a moment in time, in ms since 1970. One written with no time zone is its wall clock, read as UTC
 * (`wall`): its day is the one written, in whatever zone the reader is.
 */
export class Moment {
	readonly ms: number;
	readonly wall: boolean;
	constructor(ms: number, wall = false) {
		this.ms = ms;
		this.wall = wall;
	}
	/** Gives the moment as ISO text, with no zone where none was written. */
	get iso(): string {
		const iso = new Date(this.ms).toISOString();
		return this.wall ? iso.slice(0, -1).replace(/\.000$/, '') : iso;
	}
	/** Gives the moment `ms` later. */
	plus(ms: number): Moment {
		return new Moment(this.ms + ms, this.wall);
	}
}

/** Matches the zone at the end of an ISO moment: `Z`, or an offset. */
const ZONED = /(?:Z|[+-]\d{2}:?\d{2})$/;

/** Holds a length of time in ms, as the product's duration cells hold it. */
export class Duration {
	readonly ms: number;
	/** Says it was written in months or years, which have no fixed length: `ms` is an estimate. */
	readonly calendar: boolean;
	/** Holds the ms one number of its file stands for, 1000 between two times in Unix seconds: a bare number beside it counts so. */
	readonly per: number | undefined;
	constructor(ms: number, calendar = false, per?: number) {
		this.ms = ms;
		this.calendar = calendar;
		this.per = per;
	}
}

/**
 * Holds an amount of money in one currency, as the file counts it: 1999 for the 19.99 of `total_cents`. How much one
 * of its numbers stands for is the formula's to know (meaning.ts).
 */
export class Money {
	readonly amount: number;
	readonly currency: string;
	readonly #places: number | undefined;
	/** `places`: the most decimals its number means, where a division left more; else its own. */
	constructor(amount: number, currency: string, places?: number) {
		this.amount = amount;
		this.currency = currency;
		this.#places = places;
	}
	// A getter, not a field: data has no such part of an amount.
	get places() {
		return this.#places ?? ownDecimals(this.amount);
	}
}

/** Names what a cell written as something else is for whatever counts. */
type Amount = number | Duration | Money | Day | Moment;

/**
 * Holds a cell whose text and whose amount differ in kind: a text the cell shows as an amount (`PT45M`,
 * `"9.50"` under `price`), or a number an option forces to text. It is the amount for whatever counts, and the
 * text for whatever takes text; `adds` says which of the two `+` goes by.
 */
export class Reading {
	readonly #text: string;
	readonly #value: Amount | undefined;
	readonly #adds: boolean;
	readonly #percent: boolean;
	readonly #states: boolean;
	readonly #inUnit: boolean;
	constructor(
		text: string,
		/** Unset for digits that don't read as their file writes numbers: a text, refused where a number is needed. */
		value: Amount | undefined,
		{ adds = true, percent = false, states = false, inUnit = false } = {}
	) {
		this.#text = text;
		this.#value = value;
		this.#adds = adds;
		this.#percent = percent;
		this.#states = states;
		this.#inUnit = inUnit;
	}
	// Getters, not fields: a formula reading `took.text` finds none.
	get text() {
		return this.#text;
	}
	get value() {
		return this.#value;
	}
	get adds() {
		return this.#adds;
	}
	/** Says the text writes its currency itself (`$9.50`): it is that money whatever it meets, as a money object is. */
	get states() {
		return this.#states;
	}
	/** Says it is a number brought to its column's unit, 2000 for the 2 of a row in seconds: the text is the 2. */
	get inUnit() {
		return this.#inUnit;
	}
	/** Says the text is a percentage whose number counts hundredths: 20 for `20%`. */
	get percent() {
		return this.#percent;
	}
}

/** Tells whether a cell is a percentage written as text, whose number counts hundredths. */
export const isPercentText = (v: unknown): v is Reading =>
	v instanceof Reading && v.percent;

/**
 * Holds a cell that shows a date written another way than in ISO 8601: `20240105` or `1704412800` under a name
 * that says so, `2024年1月5日`, a month (its first day). It is the date for whatever needs one. A number stays
 * that number wherever one counts, so `(end - start) / 1000` gives what it does without the name; a text stays
 * that text where text is taken.
 */
export class DateReading extends Reading {
	readonly #given: string | number | bigint;
	readonly #date: Day | Moment;
	readonly #timed: boolean;
	/** `timed`: it is one of a column of Unix times, of which one less another is a length. */
	constructor(
		given: string | number | bigint,
		date: Day | Moment,
		timed = false
	) {
		const counts = typeof given !== 'string' || NUMERIC_STRING.test(given);
		super(String(given), counts ? Number(given) : date, { adds: false });
		this.#given = given;
		this.#date = date;
		this.#timed = timed;
	}
	/** Holds the cell as the data has it. */
	get given() {
		return this.#given;
	}
	get date() {
		return this.#date;
	}
	/** Holds the ms one of its numbers stands for, where a time less another of them is a length. */
	get per(): number | undefined {
		return this.#timed ? 1 / Number(this.way) : undefined;
	}
	/** Gives the cell as a function hands it on: digits in a text as their number, as it does any other. */
	handedOn(): DateReading {
		return typeof this.#given === 'string' && this.counts
			? new DateReading(Number(this.#given), this.#date)
			: this;
	}
	/**
	 * Names the way a number writes its date: `20240105`, or how many of it make a millisecond. Two written
	 * different ways compare as dates only. Undefined for a text, which shows as a date whatever its column.
	 */
	get way(): string | undefined {
		if (!this.counts) return undefined;
		const n = Number(this.#given);
		const ms =
			this.#date instanceof Moment ? this.#date.ms : this.#date.n * DAY_MS;
		// Close, not equal: a double rounds nanoseconds.
		const unit = [1e-3, 1, 1e3, 1e6].find(
			(u) => Math.abs(n / u - ms) <= Math.abs(ms) * 1e-9
		);
		return unit === undefined ? 'digits' : String(unit);
	}
	/** Tells whether the cell counts as a number. */
	get counts() {
		return typeof this.value === 'number';
	}
}

/**
 * Makes the money an operation worked out. It keeps every digit, but for the noise of the double, and remembers how
 * many of them mean something, by the amounts it came from: CZK 915.17 / 3 shows as CZK 305.06.
 */
export const workedOut = (
	amount: number,
	currency: string,
	...from: readonly Money[]
): Money =>
	new Money(certain(amount), currency, Math.max(...from.map((m) => m.places)));

/** Names why a formula failed for an item, and what it was looking at. */
export type FaultCode =
	| 'different_currencies'
	| 'different_units'
	| 'wrong_kinds'
	| 'join_text'
	| 'not_a_list'
	| 'list_needs_brackets'
	| 'not_a_condition'
	| 'divide_by_zero'
	| 'too_large'
	| 'not_whole_days'
	| 'moment_and_day'
	| 'calendar_length'
	| 'times_percent';

/** Names what an operation of one value needed, for a `wrong_kinds` fault's `needs`. */
export type Needs = 'text' | 'number' | 'whole' | 'day' | 'money';

/** Describes why a formula failed for one item: thrown inside, caught per item. */
export class FormulaFault extends Error {
	readonly code: FaultCode;
	/**
	 * Holds what the message names: an operator, the currencies or units, the kinds met (`left`, and `right`
	 * for two values), for one value what it `needs`, and the parts of the formula that gave the
	 * values, as written (`field`, or `leftField` and `rightField`).
	 */
	readonly detail: Record<string, string>;
	/** Holds the value the fault is about, so the call it came from can name the part that gave it. */
	readonly value?: unknown;
	constructor(
		code: FaultCode,
		detail: Record<string, string> = {},
		value?: unknown
	) {
		super(code);
		this.code = code;
		this.detail = detail;
		this.value = value;
	}
}

/**
 * Makes the fault of an operation given kinds it can't use. One about text that could be two numbers holds
 * it as `twoWays`, with its `side` of an operator, so the message can say what to write.
 */
export function wrongKinds(
	detail: Record<string, string>,
	left: unknown,
	right?: unknown
): FormulaFault {
	const unsure = [left, right].find((v) => unsureText(v) !== undefined);
	const twoWays = unsureText(unsure);
	if (twoWays === undefined)
		return new FormulaFault('wrong_kinds', detail, left);
	const side = unsure === left ? 'left' : 'right';
	return new FormulaFault('wrong_kinds', { ...detail, twoWays, side }, left);
}

/** Tells whether a value is text that could be two numbers: `28,893`. Digits with a dot are a number to a formula. */
export const readsTwoWays = (v: unknown): v is string =>
	typeof v === 'string'
	&& !NUMERIC_STRING.test(v)
	&& bothReadings(v) !== undefined;

/** Gives the text of a value whose number isn't known: one that could be two, or not written as its file writes them. */
export const unsureText = (v: unknown): string | undefined => {
	if (readsTwoWays(v)) return v;
	return v instanceof Reading && v.value === undefined ? v.text : undefined;
};

/** Tells whether a value counts as empty: nothing, null, or empty text. */
export const isBlank = (v: unknown) =>
	v === null || v === undefined || v === '';

const DAY_TEXT = /^\d{4}-\d{2}-\d{2}$/;

/** Reads a value as a day where it is one: a Day, or text `yyyy-mm-dd` naming a real day. */
export function asDay(v: unknown): Day | undefined {
	if (v instanceof Day) return v;
	if (v instanceof DateReading)
		return v.date instanceof Day ? v.date : undefined;
	if (typeof v !== 'string' || !DAY_TEXT.test(v)) return undefined;
	const [y, m, d] = v.split('-').map(Number);
	const day = Day.of(y, m, d);
	const [yy, mm, dd] = day.parts;
	return yy === y && mm === m && dd === d ? day : undefined;
}

/** Reads a value as a moment where it is one: a Moment, or ISO text with a time. */
export function asMoment(v: unknown): Moment | undefined {
	if (v instanceof Moment) return v;
	if (v instanceof DateReading)
		return v.date instanceof Moment ? v.date : undefined;
	if (typeof v !== 'string' || DAY_TEXT.test(v)) return undefined;
	const ms = isoMoment(v);
	return ms === undefined ? undefined : new Moment(ms, !ZONED.test(v));
}

/** Reads a value as the day or the moment it is. */
export const asDate = (v: unknown): Day | Moment | undefined =>
	asDay(v) ?? asMoment(v);

/** Tells whether a value is a date and no number: a number that shows as one is a date only beside such a value. */
const isOnlyDate = (v: unknown) =>
	!(v instanceof DateReading && v.counts) && asDate(v) !== undefined;

/** Reads two values as dates where one of them can be nothing else, and the other shows as one. */
function asDates(a: unknown, b: unknown): [unknown, unknown] | undefined {
	if (!(a instanceof DateReading) && !(b instanceof DateReading))
		return undefined;
	if (!isOnlyDate(a) && !isOnlyDate(b)) return undefined;
	const [x, y] = [asDate(a), asDate(b)];
	return x && y && [x, y];
}

/**
 * Reads two values as the dates they are where one is less the other: as asDates, two numbers that write their dates
 * differently, and two written as digits, as 20240402 less 20240331 is 2 days and no 71. Unix times keep their arithmetic.
 */
export const datesApart = (
	a: unknown,
	b: unknown
): [unknown, unknown] | undefined =>
	a instanceof DateReading
	&& b instanceof DateReading
	&& (a.way === 'digits' || (a.per && b.per))
		? [a.date, b.date]
		: comparedDates(a, b);

/** Reads two values as dates to hold them against each other: as asDates, and two numbers that write their dates differently. */
function comparedDates(a: unknown, b: unknown): [unknown, unknown] | undefined {
	return a instanceof DateReading
		&& b instanceof DateReading
		&& a.counts
		&& b.counts
		&& a.way !== b.way
		? [a.date, b.date]
		: asDates(a, b);
}

/** Reads a value as money where it is: Money, or an amount with its currency as one object. */
export function asMoney(v: unknown): Money | undefined {
	if (v instanceof Money) return v;
	if (v instanceof Reading)
		return v.value instanceof Money ? v.value : undefined;
	if (!isPlainObject(v)) return undefined;
	const m = moneyOf(v);
	return m && new Money(m.amount, m.currency);
}

/** Reads a value as a number where it is one: a number, a safe bigint, or text of digits. */
export function asNumber(v: unknown): number | undefined {
	if (typeof v === 'number') return v;
	if (typeof v === 'bigint') {
		if (
			v > BigInt(Number.MAX_SAFE_INTEGER)
			|| v < -BigInt(Number.MAX_SAFE_INTEGER)
		)
			throw new FormulaFault('too_large');
		return Number(v);
	}
	if (typeof v === 'string' && NUMERIC_STRING.test(v.trim())) return Number(v);
	if (v instanceof DateReading && typeof v.given === 'bigint')
		return asNumber(v.given);
	if (v instanceof Reading) {
		if (v.value instanceof Money) return v.value.amount;
		return typeof v.value === 'number' ? v.value : undefined;
	}
	return undefined;
}

/** Reads a value as the number a unit counts; undefined for a date, money, a text, an empty value. */
export const countOf = (v: unknown): number | undefined =>
	typeof v === 'number' ? v : asNumber(v);

/**
 * Reads a value as what an operation can work with: a date or money from the text or object that
 * writes it, a number from digits; text and anything else as it is.
 */
export function typed(v: unknown): unknown {
	if (typeof v === 'string') return asDay(v) ?? asMoment(v) ?? asNumber(v) ?? v;
	if (typeof v === 'bigint') return asNumber(v);
	// An amount of money written as text without its currency is its number, but beside another amount (asPair).
	// Digits that aren't read stay a Reading: as text, the next look would take them for a number.
	if (v instanceof Reading)
		return v.states ? v.value : (asNumber(v) ?? v.value ?? v);
	if (isPlainObject(v)) return asMoney(v) ?? v;
	return v;
}

/** Reads two values as what an operation can work with, amounts of money written as text as money where both are. */
export function asPair(a: unknown, b: unknown): [unknown, unknown] {
	const dates = asDates(a, b);
	if (dates) return dates;
	if (a instanceof Reading || b instanceof Reading) {
		const x = asMoney(a);
		const y = asMoney(b);
		if (x && y) return [x, y];
	}
	return [typed(a), typed(b)];
}

/** Gives a value back for a function that hands it on or writes it: a length written as text stays that text, a date as written. */
export const handedOn = (v: unknown): unknown => {
	if (v instanceof DateReading) return v.handedOn();
	return v instanceof Reading && v.value instanceof Duration
		? v.text
		: typed(v);
};

/**
 * Gives a value picked from `all`: a number that shows as a date as that date, where another of them writes one
 * another way. Handed on as it is, `20240212` among days would be a number no later day compares with.
 */
export function pickedFrom(v: unknown, all: readonly unknown[]): unknown {
	if (!(v instanceof DateReading) || !v.counts) return v;
	const others = all.some((o) =>
		o instanceof DateReading ? o.way !== v.way : asDate(o) !== undefined
	);
	return others ? v.date : v;
}

/** Gives the text a value is for whatever takes text; undefined for any other. */
export const textIn = (v: unknown): string | undefined => {
	if (typeof v === 'string') return v;
	if (v instanceof DateReading) {
		if (v.per) return v.date.iso;
		return typeof v.given === 'string' ? v.given : undefined;
	}
	return v instanceof Reading && !v.inUnit ? v.text : undefined;
};

/** Tells whether two texts that read two ways, or one and a number, meet: which number is meant isn't known. */
export const meetTwoWays = (a: unknown, b: unknown): boolean =>
	unsureText(a) !== undefined
		? unsureText(b) !== undefined || asNumber(b) !== undefined
		: unsureText(b) !== undefined && asNumber(a) !== undefined;

/** Names what a value is, for a message. */
export function kindOf(v: unknown): string {
	if (isBlank(v)) return 'empty';
	if (v instanceof Day) return 'day';
	if (v instanceof Moment) return 'moment';
	if (v instanceof Duration) return 'duration';
	if (v instanceof Money) return 'money';
	if (Array.isArray(v)) return 'list';
	if (v instanceof DateReading) return kindOf(v.date);
	if (v instanceof Reading) return kindOf(v.value ?? v.text);
	if (isPlainObject(v)) return 'record';
	if (typeof v === 'bigint') return 'number';
	return typeof v === 'string' ? 'text' : typeof v;
}

/** Decides whether two values are the same: numbers by value, dates by the day or moment, IP addresses however they are written, money by both parts. */
export function same(a: unknown, b: unknown): boolean {
	if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
	[a, b] = besideLength([a, b]);
	if (a instanceof DateReading || b instanceof DateReading)
		return sameDates(a, b);
	const s = textIn(a);
	const t = textIn(b);
	if (s !== undefined && t !== undefined) {
		if (s === t) return true;
		if (typeof a === 'string' && typeof b === 'string')
			return sameMoment(a, b) || compareAddresses(a, b) === 0;
		return sameAmount(a, b);
	}
	const [x, y] = asPair(a, b);
	if (x instanceof Day && y instanceof Day) return x.n === y.n;
	if (x instanceof Moment && y instanceof Moment) return x.ms === y.ms;
	if (x instanceof Duration && y instanceof Duration)
		return x.calendar === y.calendar && x.ms === y.ms;
	if (x instanceof Money && y instanceof Money)
		return x.currency === y.currency && x.amount === y.amount;
	if (x instanceof Money && typeof y === 'number') return x.amount === y;
	if (typeof x === 'number' && y instanceof Money) return x === y.amount;
	if (Array.isArray(x) && Array.isArray(y))
		return x.length === y.length && x.every((v, i) => same(v, y[i]));
	// Text that reads as a number compares as text with text, as a number with a number.
	if (typeof a === 'string' || typeof b === 'string') return a === b;
	return x === y;
}

/** Tells whether a cell that shows a date and another value are the same: as the data has them, or one date. */
function sameDates(a: unknown, b: unknown): boolean {
	const plain = (v: unknown) => (v instanceof DateReading ? v.given : v);
	if (same(plain(a), plain(b))) return true;
	const [x, y] = comparedDates(a, b) ?? [];
	return x !== undefined && same(x, y);
}

/** Tells whether two texts write one moment: `Z` and `+02:00` differ, the moment may not. */
function sameMoment(a: string, b: string): boolean {
	const x = asMoment(a);
	const y = x && asMoment(b);
	return !!y && x.ms === y.ms;
}

/** Gives the length a value is, or a text beside one states (`took == 'PT1H'`). */
const lengthOf = (v: unknown): Duration | undefined => {
	const t = typed(v);
	if (t instanceof Duration) return t;
	const span = typeof t === 'string' ? parseDuration(t, true) : undefined;
	return span && new Duration(span.ms, span.calendar !== undefined);
};

/**
 * Orders two amounts written in digits by those digits, as a double may hold neither; undefined for any other
 * pair, and for two texts that are no amounts.
 */
export function digitOrder(a: unknown, b: unknown): number | undefined {
	if (!(a instanceof Reading) && !(b instanceof Reading)) return undefined;
	const s = textIn(a);
	const t = textIn(b);
	return s !== undefined && t !== undefined && isDigits(s) && isDigits(t)
		? compareDigits(s, t)
		: undefined;
}

/** Tells whether two cells, or a cell and a text of the formula, hold one amount. */
function sameAmount(a: unknown, b: unknown): boolean {
	const [x, y] = asPair(a, b);
	if (x instanceof Money && y instanceof Money && x.currency !== y.currency)
		return false;
	const digits = digitOrder(a, b);
	if (digits !== undefined) return digits === 0;
	if (typeof x === 'number' && typeof y === 'number') return x === y;
	if (x instanceof Money && y instanceof Money) return x.amount === y.amount;
	if (!(x instanceof Duration) && !(y instanceof Duration)) return false;
	const [p, q] = [lengthOf(a), lengthOf(b)];
	return !!p && !!q && p.calendar === q.calendar && p.ms === q.ms;
}

/**
 * Gives values with the bare numbers beside a length as lengths too: as the file counts them, where that is known, and
 * a 0 in any case. Other numbers stay, and nothing says how long they are.
 */
export function besideLength<T extends readonly unknown[]>(values: T): T {
	const lengths = values.map((v) => (v instanceof Reading ? v.value : v));
	const length = lengths.find((v) => v instanceof Duration);
	if (!length) return values;
	const { per } = length;
	return values.map((v) => {
		if (typeof v !== 'number' || (v !== 0 && !per)) return v;
		return new Duration(v * (per ?? 1), false, per);
	}) as unknown as T;
}

/** Orders two lengths of time. A month has none beside a fixed length. */
export function compareLengths(a: Duration, b: Duration): number {
	if (a.calendar !== b.calendar) throw new FormulaFault('calendar_length');
	return a.ms - b.ms;
}

/** Orders two texts as a sorted column does; undefined where a value isn't text, or is an amount beside another. */
function textOrder(
	a: unknown,
	b: unknown,
	asWritten: boolean
): number | undefined {
	const s = textIn(a);
	const t = textIn(b);
	if (s === undefined || t === undefined) return undefined;
	if (asWritten || (typeof a === 'string' && typeof b === 'string'))
		return asDay(s) || asMoment(s) ? undefined : compareTexts(s, t, asWritten);
	const [x, y] = asPair(a, b);
	// One of them is a cell's amount: a text it can't be held against orders as text.
	if (x instanceof Duration || y instanceof Duration) {
		const [p, q] = [lengthOf(a), lengthOf(b)];
		if (p && q) return compareLengths(p, q);
		// A number or a date has no order with a length, however the cells are written.
		return typeof typed(p ? b : a) === 'string'
			? compareTexts(s, t)
			: undefined;
	}
	return typeof x === 'string' || typeof y === 'string'
		? compareTexts(s, t)
		: undefined;
}

/**
 * Orders two values of one kind: negative, zero or positive. Refuses kinds that have no common order.
 * `asWritten`: a column of versions, or one forced to text, orders digits as they are written.
 */
export function compare(
	a: unknown,
	b: unknown,
	op: string,
	asWritten = false
): number {
	if (!asWritten && meetTwoWays(a, b))
		throw wrongKinds({ op, left: kindOf(a), right: kindOf(b) }, a, b);
	[a, b] = besideLength([a, b]);
	const dates = comparedDates(a, b);
	if (dates) [a, b] = dates;
	const texts = textOrder(a, b, asWritten);
	if (texts !== undefined) return texts;
	const [x, y] = asPair(a, b);
	if (x instanceof Money && y instanceof Money) sameCurrency(x, y);
	const digits = digitOrder(a, b);
	if (digits !== undefined) return digits;
	if (typeof x === 'number' && typeof y === 'number') return x - y;
	if (x instanceof Day && y instanceof Day) return x.n - y.n;
	if (x instanceof Moment && y instanceof Moment) return x.ms - y.ms;
	if (
		(x instanceof Day && y instanceof Moment)
		|| (x instanceof Moment && y instanceof Day)
	)
		throw new FormulaFault('moment_and_day');
	if (x instanceof Duration && y instanceof Duration)
		return compareLengths(x, y);
	if (x instanceof Money && y instanceof Money) return x.amount - y.amount;
	// An amount against a plain number compares the amounts: `price > 5`.
	if (x instanceof Money && typeof y === 'number') return x.amount - y;
	if (typeof x === 'number' && y instanceof Money) return x - y.amount;
	throw wrongKinds({ op, left: kindOf(a), right: kindOf(b) }, a, b);
}

/** Checks two amounts are in one currency, else fails naming both. */
export function sameCurrency(a: Money, b: Money) {
	if (a.currency !== b.currency)
		throw new FormulaFault('different_currencies', {
			left: a.currency,
			right: b.currency
		});
}

/** Holds, by the cells a formula reads as money and moments, the cells as the data has them. */
const GIVEN = new WeakMap<object, Record<string, unknown>>();

/** Remembers the cells `read` was made from (see asGiven). */
export const rememberGiven = (
	read: Record<string, unknown>,
	cells: Record<string, unknown>
) => void GIVEN.set(read, cells);

/** Gives an item's fields as the data has them, where a formula reads some as money or a moment. */
export const asGiven = (item: Record<string, unknown>) =>
	GIVEN.get(item) ?? item;

/** Writes a value as text, for `string()` and joining: numbers and dates as written in data, not formatted. */
export function textOf(v: unknown): string {
	if (isBlank(v)) return '';
	if (v instanceof Day || v instanceof Moment) return v.iso;
	if (v instanceof DateReading && v.per) return v.date.iso;
	if (v instanceof Duration) return `${v.ms / 1000}s`;
	if (v instanceof Money) return `${v.amount} ${v.currency}`;
	if (Array.isArray(v)) return v.map(textOf).join(', ');
	if (v instanceof Reading) return v.text;
	if (typeof v === 'object') return stringify(v);
	// Past the checks above, only a string, number, boolean or bigint is left.
	const primitive = v as string | number | boolean | bigint;
	return String(primitive);
}

/**
 * Gives a result back as data holds it, for the table: a day as `yyyy-mm-dd`, a moment as ISO text,
 * a duration in ms, money as `{ amount, currency }`, a list item by item.
 */
export function asData(v: unknown): unknown {
	if (v === undefined) return null;
	if (v instanceof Day || v instanceof Moment) return v.iso;
	if (v instanceof Duration) return v.ms;
	if (v instanceof Money) return { amount: v.amount, currency: v.currency };
	// A Unix time goes on as the time it is: nothing says of a formula's column how its numbers count.
	if (v instanceof DateReading) return v.per ? v.date.iso : v.given;
	// As the data has it: the text, or the number an option shows as text.
	if (v instanceof Reading) return v.adds && !v.inUnit ? v.text : v.value;
	if (Array.isArray(v)) return v.map(asData);
	return v;
}
