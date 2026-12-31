// Lets a reader change a date or a number the way they write one, whatever way it is written in the file:
// the field starts with the day or the number in the reader's own spelling (`12. 7. 2026`, `10,50`),
// and what they type is written back in the cell's (`2026-07-12T08:00:00Z`, `10.50`), through
// written-as.ts. Offered only for a cell whose spelling has a writer; any other is changed as written.
import { dateFormat } from '../../i18n/intl';
import { readTypedDay, readTypedTime } from './typed-date';
import { currencyWritten } from './numerals';
import { DECIMAL_MARKS, type DecimalMark } from './source-locale';
import { timeWrittenAs, type Clock } from './typed-time';
import {
	dayAfter,
	daysBetween,
	dayWrittenAs,
	keptWhole,
	numberWrittenAs,
	type DayOrder
} from './written-as';

/** Describes a value changed as the reader writes it. */
export interface TypedEdit {
	/** Holds what the field starts with: the value in the reader's spelling. */
	text: string;
	/**
	 * Gives the text to write for what was typed, in the cell's own spelling; undefined where what was
	 * typed isn't such a value (`TBD` for a day), which is then written as typed.
	 */
	written(typed: string): string | undefined;
	/** Tells whether what was typed has a part this spelling can't hold, a time of day: written without it, it would be lost. */
	refused?(typed: string): boolean;
}

/**
 * Lets the day of a date be changed: `was` is the cell as written (a number for seconds or
 * milliseconds), `day` the day it shows (`yyyy-mm-dd`). The field holds the day in the order the
 * reader's locale writes one; a time the cell has stays as it is. `order`: whether its column writes the day or
 * the month first, for a cell that could be either. Undefined where the cell's spelling has no writer, or its
 * day and month could be either and no `order` is known.
 *
 * A time typed with the day is one on the `clock` the cell shows, and goes into the cell where its spelling holds it.
 * Without a `clock` a time is refused.
 */
export function typedDay(
	was: string | number,
	day: string,
	locale: string | undefined,
	thisYear: number,
	order?: DayOrder,
	clock?: Clock
): TypedEdit | undefined {
	// Writing the day it has gives the cell back: the writer knows its spelling. A moment shown in another zone
	// may be written on the day before or after.
	const on = [0, -1, 1]
		.slice(0, typeof was === 'string' && /\d:\d\d/.test(was) ? 3 : 1)
		.map((days) => dayAfter(day, days))
		.find((d) => dayWrittenAs(was, d, d, order) === String(was));
	if (on === undefined) return undefined;
	const [y, m, d] = day.split('-').map(Number);
	const text = dateFormat(locale, {
		timeZone: 'UTC',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	}).format(Date.UTC(y, m - 1, d));
	// What the field starts with must read back as the day, or leaving it untouched would change it.
	if (readTypedDay(text, locale, thisYear) !== day) return undefined;
	return {
		text,
		written: (typed) => {
			const to = readTypedDay(typed, locale, thisYear);
			if (to === undefined) return undefined;
			const write = (next: string) => dayWrittenAs(was, on, next, order);
			const time = readTypedTime(typed, locale);
			if (time) return clock && timeWrittenAs(was, to, time, clock, write);
			return clock?.filling?.dayAlone === false
				? undefined
				: write(dayAfter(on, daysBetween(day, to)));
		},
		refused(typed) {
			return (
				readTypedDay(typed, locale, thisYear) !== undefined
				&& this.written(typed) === undefined
			);
		}
	};
}

/** Finds what a locale writes in a number: before its fraction, and between its thousands. */
function separators(locale: string | undefined) {
	const parts = new Intl.NumberFormat(locale).formatToParts(1234567.5);
	const of = (type: 'decimal' | 'group') =>
		parts.find((p) => p.type === type)?.value;
	return { decimal: of('decimal') ?? '.', group: of('group') };
}

/** Writes the apostrophes and spaces that group digits as one kind each. */
const plainGroups = (s: string) => s.replace(/’/g, "'").replace(/\s/g, '');

/**
 * Reads the digits of a number the reader typed, as a program writes them (`-1300.50`): digits, grouped as their locale groups them or by spaces (`1,300.50`), with
 * the locale's decimal separator or a dot before its fraction. What their locale groups by is no fraction's:
 * `1.300` is 1300 in German. Nobody groups after a leading zero: `0.125` is a fraction there too. Undefined for
 * anything else.
 */
export function readTypedDigits(
	typed: string,
	locale: string | undefined
): string | undefined {
	const { decimal, group } = separators(locale);
	let text = plainGroups(typed);
	const between = plainGroups(group ?? '');
	if (between && text.includes(between)) {
		const [whole, ...rest] = text.split(decimal);
		const [first, ...groups] = whole.split(between);
		if (
			/^[-+]?[1-9]\d{0,2}$/.test(first)
			&& groups.every((g) => /^\d{3}$/.test(g))
		)
			text = [first + groups.join(''), ...rest].join(decimal);
	}
	if (decimal === ',') text = text.replace(',', '.');
	return /^[-+]?\d+(\.\d+)?$/.test(text) ? text : undefined;
}

/**
 * Reads a number the reader typed (readTypedDigits); undefined for no number, and for a whole one that a double holds
 * only rounded (`9007199254740993`), which would be another number.
 */
export function readTypedNumber(
	typed: string,
	locale: string | undefined
): number | undefined {
	const digits = readTypedDigits(typed, locale);
	if (digits === undefined) return undefined;
	const n = Number(digits);
	const rounded = !digits.includes('.') && keptWhole(digits) !== n;
	return rounded ? undefined : n;
}

/** Writes a number as the reader would type it: the locale's decimal separator, ungrouped, every digit kept. */
export const numberText = (value: number, locale: string | undefined) =>
	new Intl.NumberFormat(locale, {
		useGrouping: false,
		maximumFractionDigits: 20
	}).format(value);

/**
 * Lets a number be changed: `was` is the cell as written, `value` the number it holds. The field
 * holds it with the reader's decimal separator and as many digits after it as the cell has,
 * ungrouped. `read` reads what is no number by itself, such as one with its unit, as a number or its digits.
 * Undefined where the cell's spelling has no writer. `decimal`: the decimal separator the file is stated to write.
 */
export function typedNumber(
	was: string,
	value: number,
	locale: string | undefined,
	read?: (typed: string) => number | string | undefined,
	decimal?: DecimalMark
): TypedEdit | undefined {
	// Which mark stands before the decimals of `$1,234`, its number tells.
	if (currencyWritten(was, { money: { codes: true } }))
		decimal ??= DECIMAL_MARKS.find(
			(mark) => numberWrittenAs(was, value, mark) === was.trim()
		);
	const same = numberWrittenAs(was, value, decimal);
	if (same === undefined || same !== was.trim()) return undefined;
	const [, mark, after = ''] = /([.,])(\d+)\D*$/.exec(same) ?? [];
	const digits = decimal && mark !== decimal ? 0 : after.length;
	const text = new Intl.NumberFormat(locale, {
		useGrouping: false,
		minimumFractionDigits: digits,
		maximumFractionDigits: 20
	}).format(value);
	if (readTypedNumber(text, locale) !== value) return undefined;
	return {
		text,
		written: (typed) => {
			const digits = readTypedDigits(typed, locale);
			const to = digits === undefined ? read?.(typed) : keptWhole(digits);
			return to === undefined ? undefined : numberWrittenAs(was, to, decimal);
		}
	};
}
