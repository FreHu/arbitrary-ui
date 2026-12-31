// Writes a value the way a cell beside it is written: a day as `20.03.2024` where the cell held
// `15.03.2024`, a number as `1 004,40`, yes as `Y`. What an edit made as shown (a date picked, a number
// typed) needs to put text into a file without changing how its column spells things. Each writer
// goes by the one cell: where its spelling isn't one of these, or could be read two ways, it gives
// nothing, and the edit is made on the text as written instead.

import { DAY_MS } from './time-units';
import { currencyWritten } from './numerals';
import type { DecimalMark } from './source-locale';

const pad = (n: number, like: string) => String(n).padStart(like.length, '0');

/** Reads `yyyy-mm-dd`; undefined for anything else. */
function dayParts(iso: string): [number, number, number] | undefined {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
}

const utcDay = ([y, m, d]: [number, number, number]) => Date.UTC(y, m - 1, d);

/** Matches a day written year first, whatever follows it (a time, a zone). */
const YEAR_FIRST = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/;
/** Matches a day written with its year last: its two first numbers are the day and the month, in either order. */
const YEAR_LAST = /^(\d{1,2})([-/.] ?)(\d{1,2})\2(\d{4})(?!\d)/;

/**
 * Writes the day `to` (`yyyy-mm-dd`) as `was` is written, a cell that reads as the day `wasDay`: the
 * same order, separators and padding, and whatever follows the day (a time) kept. A number of
 * seconds or milliseconds moves by whole days, its time of day kept. `order` says which of the two its column writes
 * first, for one whose day and month are alike (`03.03.2024`): without it, that is undefined, as is a day written
 * another way.
 */
export function dayWrittenAs(
	was: string | number,
	wasDay: string,
	to: string,
	order?: DayOrder
): string | undefined {
	const from = dayParts(wasDay);
	const next = dayParts(to);
	if (!from || !next) return undefined;
	if (typeof was === 'number') return epochMovedTo(was, from, next);
	const [y, m, d] = next;
	const first = YEAR_FIRST.exec(was);
	if (first) {
		const [all, year, sep, month, day] = first;
		if (Number(year) !== from[0]) return undefined;
		if (Number(month) !== from[1] || Number(day) !== from[2]) return undefined;
		return `${pad(y, year)}${sep}${pad(m, month)}${sep}${pad(d, day)}${was.slice(all.length)}`;
	}
	const last = YEAR_LAST.exec(was);
	if (!last) return undefined;
	const [all, a, sep, b, year] = last;
	if (Number(year) !== from[0]) return undefined;
	const dayFirst = Number(a) === from[2] && Number(b) === from[1];
	const monthFirst = Number(a) === from[1] && Number(b) === from[2];
	// Day and month alike (`03.03.`): the cell alone doesn't say which comes first.
	const alike = dayFirst && monthFirst;
	if (alike ? !order : dayFirst === monthFirst) return undefined;
	const [p, q] = (alike ? order === 'dmy' : dayFirst) ? [d, m] : [m, d];
	// One digit beside two (`9/12`) shows the file pads neither.
	const like = a.length < b.length ? a : b;
	return `${pad(p, like)}${sep}${pad(q, like)}${sep}${pad(y, year)}${was.slice(all.length)}`;
}

/** Says whether a date's day or its month is written first. */
export type DayOrder = 'dmy' | 'mdy';

/** Tells the order a cell written `was`, which reads as `day` (`yyyy-mm-dd`), proves; undefined where it could be either. */
export function dayOrderOf(was: string, day: string): DayOrder | undefined {
	const last = YEAR_LAST.exec(was);
	const parts = dayParts(day);
	if (!last || !parts || parts[1] === parts[2]) return undefined;
	return Number(last[1]) === parts[2] ? 'dmy' : 'mdy';
}

/** Gives the day `days` after `day`, both `yyyy-mm-dd`. */
export const dayAfter = (day: string, days: number) =>
	new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

/** Gives how many days `to` is after `from`. */
export const daysBetween = (from: string, to: string) =>
	Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** Moves a moment written as seconds or milliseconds from one day to another, its time of day kept. */
function epochMovedTo(
	was: number,
	from: [number, number, number],
	to: [number, number, number]
): string | undefined {
	if (!Number.isFinite(was)) return undefined;
	const days = Math.round((utcDay(to) - utcDay(from)) / DAY_MS);
	const sameDay = (ms: number) => {
		const d = new Date(ms);
		return (
			d.getUTCFullYear() === from[0]
			&& d.getUTCMonth() + 1 === from[1]
			&& d.getUTCDate() === from[2]
		);
	};
	// A day off at most, for a zone the page shows it in: the unit that lands near the day it read as.
	const near = (ms: number) =>
		sameDay(ms) || sameDay(ms - DAY_MS) || sameDay(ms + DAY_MS);
	if (near(was)) return String(was + days * DAY_MS);
	if (near(was * 1000)) return String(was + days * (DAY_MS / 1000));
	return undefined;
}

/** Matches a number with digits grouped by a space, a narrow or no-break space, an apostrophe, a comma or a dot. */
const GROUPED =
	/^([-+]?)(\d{1,3}(?:([ \u00a0\u202f'’,.])(?:\d\d\3)*\d{3})(?:\3\d{3})*)(?:([.,])(\d+))?$/;
const UNGROUPED = /^([-+]?)(\d+)(?:([.,])(\d+))?$/;

/** Parts an amount into what stands before its digits, the digits, and what stands after. */
const AROUND = /^(\D*)(\d(?:.*\d)?)(\D*)$/;

/**
 * Writes the number `to` as `was` is written, with the currency beside it: its decimal separator, at least as many digits after
 * it, and what groups its thousands. A number a double doesn't hold comes as its digits (`-1300.50`). Undefined where `was` isn't a number written so, or its one
 * separator could group digits or be the decimal separator (`1,234`, `1.234`). `decimal` is the decimal separator the
 * file is stated to write, which settles that.
 */
export function numberWrittenAs(
	was: string,
	to: number | string,
	decimal?: DecimalMark
): string | undefined {
	if (typeof to === 'number' && !Number.isFinite(to)) return undefined;
	const money = currencyWritten(was.trim(), { money: { codes: true } });
	const [, lead, text, tail] = (money && AROUND.exec(was.trim())) || [
		...['', '', was.trim(), '']
	];
	let plain = UNGROUPED.exec(text);
	// `1.234` where a comma stands before decimals: its dot groups.
	if (decimal && plain?.[3] && plain[3] !== decimal) plain = null;
	const grouped = plain ? undefined : GROUPED.exec(text);
	if (!plain && !grouped) return undefined;
	const group = grouped?.[3] ?? '';
	const mark = (plain ? plain[3] : grouped![4]) ?? '';
	const decimals = ((plain ? plain[4] : grouped![5]) ?? '').length;
	// `1,234` or `1.234` alone: a thousand and something, or one and a fraction.
	if (!decimal) {
		if (plain && mark && decimals === 3 && plain[2].length <= 3)
			return undefined;
		if (grouped && !mark && (group === ',' || group === '.')) return undefined;
	} else if (group === decimal || (mark && mark !== decimal)) return undefined;
	if (group && group === mark) return undefined;
	// Never fewer digits than the number has: what was typed isn't rounded away.
	const own = String(to).replace(/^[-+]/, '');
	if (own.includes('e')) return undefined;
	const [whole, given = ''] = own.split('.');
	const fraction = given.padEnd(decimals, '0');
	// India groups the last three digits, then twos: `1,25,000`.
	const places = /\D\d\d\D/.test(grouped?.[2] ?? '')
		? /\B(?=(\d\d)*\d{3}$)/g
		: /\B(?=(\d{3})+$)/g;
	const digits = group ? whole.replace(places, group) : whole;
	const written = `${digits}${fraction ? (mark || decimal || '.') + fraction : ''}`;
	if (!money) return Number(to) < 0 ? `-${written}` : written;
	const [before, after] = [lead, tail].map((s) => s.replace(/[-+−()]/g, ''));
	const amount = `${before}${written}${after}`;
	if (!(Number(to) < 0)) return lead.includes('+') ? `+${amount}` : amount;
	if (lead.includes('(')) return `(${amount})`;
	if (/[-−]/.test(tail)) return `${amount}-`;
	// `$-3` keeps its minus where it is.
	return /[^-+−\s].*[-−]$/.test(lead)
		? `${before}-${written}${after}`
		: `-${amount}`;
}

/** Gives the number `digits` (`-1300.50`) are, or the digits themselves where a double doesn't give them back. */
export function keptWhole(digits: string): number | string {
	const plain = digits
		.replace(/^\+/, '')
		.replace(/^(-?)0+(?=\d)/, '$1')
		.replace(/(\.\d*?)0+$/, '$1')
		.replace(/\.$/, '');
	const n = Number(plain);
	return String(n) === plain || n === 0 ? n : plain;
}

/** Lists the words for true and false, each pair as written in small letters. */
const PAIRS: readonly (readonly [string, string])[] = [
	['true', 'false'],
	['yes', 'no'],
	['y', 'n'],
	['t', 'f'],
	['on', 'off'],
	['1', '0']
];

/**
 * Writes true or false as `was` is written: the other word of its pair, in its capitals (`Yes` gives
 * `No`, `Y` gives `N`). Undefined where `was` is no such word. `words` are the pairs of the file's own language.
 */
export function booleanWrittenAs(
	was: string,
	to: boolean,
	words: readonly (readonly [string, string])[] = []
): string | undefined {
	const text = was.trim();
	const small = text.toLowerCase();
	const pair = [...words, ...PAIRS].find((p) => p.includes(small));
	if (!pair) return undefined;
	const word = pair[to ? 0 : 1];
	if (text === small) return word;
	if (text === text.toUpperCase()) return word.toUpperCase();
	return word[0].toUpperCase() + word.slice(1);
}
