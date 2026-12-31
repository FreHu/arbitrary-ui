// What each function in functions.ts does. A function gets its values worked out; one made for one
// value never sees a list (the compiler hands it each item). An empty first value gives an empty
// result, as SQL's functions do, except where the function is about emptiness (`firstOf`, `count`).
import { dateFormat } from '../../i18n/intl';
import { DAY_MS } from '../values/time-units';
import { exactSum } from '../exact-sum';
import { fold } from '../fold';
import { isEmpty, isPlainObject } from '../guards';
import { fillTemplate } from '../values/message-template';
import {
	asDay,
	asMoment,
	asMoney,
	asGiven,
	asNumber,
	besideLength,
	compare,
	DateReading,
	Day,
	Duration,
	FormulaFault,
	handedOn,
	kindOf,
	Moment,
	Money,
	pickedFrom,
	Reading,
	workedOut,
	sameCurrency,
	textIn,
	textOf,
	type Needs,
	typed,
	wrongKinds
} from './values';

/** Gives what the clock and calendar mean for one run: today, now, and the zone a moment's day is in. */
export interface Clock {
	today: Day;
	now: Moment;
	timeZone?: string;
	/** Told as a day is read off the zone's clock. */
	onzone?: () => void;
}

/** Reads a value as what its cell's type is: digits in a text column are text, though `*` counts with them. */
function typeOf(v: unknown): unknown {
	if (typeof v === 'string') return asDay(v) ?? asMoment(v) ?? v;
	if (v instanceof DateReading) return v;
	return v instanceof Reading && !v.adds ? v.text : typed(v);
}

/** Writes a value for `string` and `join`: a number brought to its column's unit as its cell has it. */
const writtenText = (v: unknown) =>
	textOf(v instanceof Reading && v.inUnit ? v : handedOn(v));

/** Works a function out; `asWritten` as `compare` takes it. */
type Impl = (args: unknown[], clock: Clock, asWritten?: boolean) => unknown;

const wrong = (op: string, needs: Needs, v: unknown) =>
	needs === 'number'
		? wrongKinds({ op, needs, left: kindOf(v) }, v)
		: new FormulaFault('wrong_kinds', { op, needs, left: kindOf(v) }, v);

/** Wraps a function of one text: empty in, empty out; anything but text refused. */
const onText =
	(name: string, f: (s: string, rest: unknown[]) => unknown): Impl =>
	([v, ...rest]) => {
		if (v === null || v === undefined) return null;
		const text = textIn(v);
		if (text === undefined) throw wrong(name, 'text', v);
		return f(text, rest);
	};

const textArg = (name: string, v: unknown): string => {
	const text = textIn(v);
	if (text !== undefined) return text;
	throw wrong(name, 'text', v);
};

/** Wraps a function of one number, which money keeps its currency through. */
const onNumber =
	(name: string, f: (n: number, rest: unknown[]) => number): Impl =>
	([v, ...rest]) => {
		if (isEmpty(v)) return null;
		const t = typed(v);
		if (t instanceof Money) return new Money(f(t.amount, rest), t.currency);
		if (typeof t === 'number') return f(t, rest);
		throw wrong(name, 'number', v);
	};

/** Rounds half away from zero to `places` decimals, on the decimal digits rather than the double. */
function roundTo(n: number, places: number): number {
	const sign = n < 0 ? -1 : 1;
	const scaled = Math.round(Number(`${Math.abs(n)}e${places}`));
	return sign * Number(`${scaled}e-${places}`);
}

/** Wraps a function of a list: empty in, empty out; anything but a list refused. */
const onList =
	(f: (items: unknown[], rest: unknown[]) => unknown): Impl =>
	([v, ...rest]) => {
		if (v === null || v === undefined) return null;
		if (!Array.isArray(v))
			throw new FormulaFault('not_a_list', { found: kindOf(v) }, v);
		return f(v, rest);
	};

/** Adds the filled values of a list: numbers exactly, money of one currency, durations. */
function total(items: unknown[]): unknown {
	const filled = items.filter((v) => !isEmpty(v));
	// Amounts written as text beside their currency, all of them money.
	const money = filled.map(asMoney);
	const values = money.every(Boolean) ? money : filled.map(typed);
	if (!values.length) return 0;
	if (values.every((v) => typeof v === 'number')) {
		const sum = exactSum(values);
		return typeof sum === 'bigint' ? asNumber(sum) : sum;
	}
	if (values.every((v) => v instanceof Money)) {
		for (const m of values) sameCurrency(values[0], m);
		return workedOut(
			Number(exactSum(values.map((m) => m.amount))),
			values[0].currency,
			...values
		);
	}
	if (values.every((v) => v instanceof Duration)) {
		if (values.some((d) => d.calendar))
			throw new FormulaFault('calendar_length');
		return new Duration(values.reduce((a, d) => a + d.ms, 0));
	}
	const odd = values.find((v) => typeof v !== 'number');
	throw wrongKinds(
		{ op: 'sum', needs: 'number', left: kindOf(odd), inside: 'list' },
		odd
	);
}

function average(items: unknown[]): unknown {
	const filled = items.filter((v) => !isEmpty(v));
	if (!filled.length) return null;
	const sum = total(filled);
	const n = filled.length;
	if (sum instanceof Money) return workedOut(sum.amount / n, sum.currency, sum);
	if (sum instanceof Duration) return new Duration(sum.ms / n);
	return (sum as number) / n;
}

/** Picks the lowest or highest of the filled values, of one kind. */
function extreme(
	values: unknown[],
	sign: 1 | -1,
	op: string,
	asWritten?: boolean
): unknown {
	let best: unknown = null;
	for (const v of besideLength(values)) {
		if (isEmpty(v)) continue;
		if (best === null || sign * compare(v, best, op, asWritten) < 0) best = v;
	}
	if (best === null) return null;
	best = pickedFrom(best, values);
	if (best instanceof DateReading) return best.handedOn();
	return asWritten ? (textIn(best) ?? typed(best)) : typed(best);
}

const minMax =
	(sign: 1 | -1, op: string): Impl =>
	(args, _, asWritten) =>
		extreme(
			args.length === 1 && Array.isArray(args[0]) ? args[0] : args,
			sign,
			op,
			asWritten
		);

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Gives the day a moment falls on in a time zone, the system's when none is given; one written with no
 * zone falls on the day written.
 */
export function dayIn(m: Moment, zone?: string): Day {
	const timeZone = m.wall ? 'UTC' : zone;
	const key = timeZone ?? '';
	let f = formatters.get(key);
	if (!f) {
		f = dateFormat('en-CA', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		});
		formatters.set(key, f);
	}
	const [year, month, day] = f.format(new Date(m.ms)).split('-').map(Number);
	return Day.of(year, month, day);
}

/** Reads a value as a day: a day, or the day a moment falls on in the clock's zone. */
function dayOf(name: string, v: unknown, clock: Clock): Day {
	const d = asDay(v);
	if (d) return d;
	const m = asMoment(v);
	if (m) {
		if (!m.wall) clock.onzone?.();
		return dayIn(m, clock.timeZone);
	}
	throw wrong(name, 'day', v);
}

/** Wraps a function of a day; a moment is taken as its day in the clock's zone. */
const onDay =
	(name: string, f: (d: Day, rest: unknown[]) => unknown): Impl =>
	([v, ...rest], clock) =>
		isEmpty(v) ? null : f(dayOf(name, v, clock), rest);

/** Wraps a function of an amount of money; anything else is an error naming `name`. */
const onMoney =
	(name: string, f: (m: Money) => unknown): Impl =>
	([v]) => {
		if (isEmpty(v)) return null;
		const m = asMoney(v);
		if (!m) throw wrong(name, 'money', v);
		return f(m);
	};

/** Moves a day by whole calendar months, keeping its day of the month where that month has it. */
function addMonths(d: Day, months: number): Day {
	const [y, m, day] = d.parts;
	const index = y * 12 + (m - 1) + months;
	const year = Math.floor(index / 12);
	const month = index - year * 12 + 1;
	const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
	return Day.of(year, month, Math.min(day, last));
}

/** Gives the day of the week, Monday 1 to Sunday 7. 1970-01-01, day 0, was a Thursday. */
const isoWeekday = (d: Day) => ((((d.n + 3) % 7) + 7) % 7) + 1;

const count = (name: string, v: unknown): number => {
	const n = asNumber(v);
	if (n === undefined || !Number.isInteger(n)) throw wrong(name, 'whole', v);
	return n;
};

/** Gives a pattern's compiled form, kept: the same pattern runs once per item. */
const patterns = new Map<string, RegExp>();
function pattern(p: string): RegExp {
	let re = patterns.get(p);
	if (!re) {
		re = new RegExp(p, 'u');
		patterns.set(p, re);
	}
	return re;
}

export const LIBRARY: Record<string, Impl> = {
	lower: onText('lower', (s) => s.toLowerCase()),
	upper: onText('upper', (s) => s.toUpperCase()),
	trim: onText('trim', (s) => s.trim()),
	length: onText('length', (s) => [...s].length),
	contains: onText('contains', (s, [part]) =>
		fold(s).includes(fold(textArg('contains', part)))
	),
	startsWith: onText('startsWith', (s, [start]) =>
		fold(s).startsWith(fold(textArg('startsWith', start)))
	),
	endsWith: onText('endsWith', (s, [end]) =>
		fold(s).endsWith(fold(textArg('endsWith', end)))
	),
	replace: onText('replace', (s, [find, by]) =>
		s.replaceAll(textArg('replace', find), textArg('replace', by))
	),
	split: onText('split', (s, [separator]) =>
		s.split(textArg('split', separator))
	),
	matches: onText('matches', (s, [p]) =>
		pattern(textArg('matches', p)).test(s)
	),
	fill: onText('fill', (s, [item, texts]) => {
		if (!isPlainObject(item)) return s;
		return fillTemplate(s, asGiven(item), texts);
	}),
	string: ([v]) => (v === null || v === undefined ? null : writtenText(v)),
	round: onNumber('round', (n, [places]) =>
		roundTo(n, isEmpty(places) ? 0 : count('round', places))
	),
	floor: onNumber('floor', Math.floor),
	ceil: onNumber('ceil', Math.ceil),
	abs: onNumber('abs', Math.abs),
	sum: onList((items) => total(items)),
	count: onList((items) => items.length),
	avg: onList((items) => average(items)),
	min: minMax(1, 'min'),
	max: minMax(-1, 'max'),
	first: onList((items) =>
		items.length ? handedOn(pickedFrom(items[0], items)) : null
	),
	last: onList((items) =>
		items.length ? handedOn(pickedFrom(items.at(-1), items)) : null
	),
	join: onList((items, [separator]) =>
		items
			.filter((v) => !isEmpty(v))
			.map((v) => writtenText(v))
			.join(isEmpty(separator) ? ', ' : textArg('join', separator))
	),
	any: onList((items) => items.length > 0),
	none: onList((items) => items.length === 0),
	date: ([v], clock) => (isEmpty(v) ? null : dayOf('date', v, clock)),
	today: (_, clock) => {
		clock.onzone?.();
		return clock.today;
	},
	now: (_, clock) => clock.now,
	addDays: ([v, n], clock) => {
		if (isEmpty(v)) return null;
		const m = asMoment(v);
		if (m) return m.plus(count('addDays', n) * DAY_MS);
		return new Day(dayOf('addDays', v, clock).n + count('addDays', n));
	},
	addMonths: onDay('addMonths', (d, [n]) =>
		addMonths(d, count('addMonths', n))
	),
	startOfWeek: onDay('startOfWeek', (d) => new Day(d.n - isoWeekday(d) + 1)),
	startOfMonth: onDay('startOfMonth', (d) => Day.of(d.parts[0], d.parts[1], 1)),
	startOfYear: onDay('startOfYear', (d) => Day.of(d.parts[0], 1, 1)),
	year: onDay('year', (d) => d.parts[0]),
	month: onDay('month', (d) => d.parts[1]),
	day: onDay('day', (d) => d.parts[2]),

	weekday: onDay('weekday', isoWeekday),
	firstOf: (args) =>
		handedOn(
			pickedFrom(args.find((v) => !isEmpty(v)) ?? args.at(-1) ?? null, args)
		),
	// Names the kind, so a field that holds text on some items and a list on others can be branched on.
	kindOf: ([v]) => kindOf(typeOf(v)),
	// Tells a field written empty from one the record lacks, which kindOf calls both `empty`: an XML
	// element with nothing in it (`<skipped/>`) reads as null.
	has: ([v, field]) => {
		if (isEmpty(v)) return null;
		if (typeof field !== 'string') throw wrong('has', 'text', field);
		return (
			typeof v === 'object' && !Array.isArray(v) && Object.hasOwn(v, field)
		);
	},
	amount: onMoney('amount', (m) => m.amount),
	currency: onMoney('currency', (m) => m.currency)
};
