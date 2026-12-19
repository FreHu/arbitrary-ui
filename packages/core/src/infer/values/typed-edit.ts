// Lets a reader change a date or a number the way they write one, whatever way it is written in the file:
// the field starts with the day or the number in the reader's own spelling (`12. 7. 2026`, `10,50`),
// and what they type is written back in the cell's (`2026-07-12T08:00:00Z`, `10.50`), through
// written-as.ts. Offered only for a cell whose spelling has a writer; any other is changed as written.
import { dateFormat } from '../../i18n/intl';
import { readTypedDay } from './typed-date';
import { dayWrittenAs, numberWrittenAs } from './written-as';

/** Describes a value changed as the reader writes it. */
export interface TypedEdit {
	/** Holds what the field starts with: the value in the reader's spelling. */
	text: string;
	/**
	 * Gives the text to write for what was typed, in the cell's own spelling; undefined where what was
	 * typed isn't such a value (`TBD` for a day), which is then written as typed.
	 */
	written(typed: string): string | undefined;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Names the day a moment falls on in a time zone, `yyyy-mm-dd`. */
export function dayIn(moment: Date, timeZone: string | undefined): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	}).formatToParts(moment);
	const of = (type: string) =>
		Number(parts.find((p) => p.type === type)?.value);
	return `${of('year')}-${pad(of('month'))}-${pad(of('day'))}`;
}

/**
 * Lets the day of a date be changed: `was` is the cell as written (a number for seconds or
 * milliseconds), `day` the day it shows (`yyyy-mm-dd`). The field holds the day in the order the
 * reader's locale writes one; a time the cell has stays as it is. Undefined where the cell's spelling
 * has no writer, or its day and month could be either.
 */
export function typedDay(
	was: string | number,
	day: string,
	locale: string | undefined,
	thisYear: number
): TypedEdit | undefined {
	// Writing the day it has gives the cell back: the writer knows its spelling.
	if (dayWrittenAs(was, day, day) !== String(was)) return undefined;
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
			return to === undefined ? undefined : dayWrittenAs(was, day, to);
		}
	};
}

/** Finds the decimal separator of a locale's numbers. */
function decimalSeparator(locale: string | undefined): string {
	return (
		new Intl.NumberFormat(locale)
			.formatToParts(1.5)
			.find((p) => p.type === 'decimal')?.value ?? '.'
	);
}

/**
 * Reads a number the reader typed: digits, with the locale's decimal separator or a dot before its
 * fraction, spaces between digits left out. Undefined for anything else, a grouped `1,234` in a
 * locale that writes fractions with a dot among them: it could be either.
 */
export function readTypedNumber(
	typed: string,
	locale: string | undefined
): number | undefined {
	let text = typed.trim().replace(/\s/g, '');
	if (decimalSeparator(locale) === ',') text = text.replace(',', '.');
	return /^[-+]?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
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
 * ungrouped.
 * Undefined where the cell's spelling has no writer.
 */
export function typedNumber(
	was: string,
	value: number,
	locale: string | undefined
): TypedEdit | undefined {
	const same = numberWrittenAs(was, value);
	if (same === undefined || same !== was.trim()) return undefined;
	const digits = /[.,](\d+)$/.exec(same)?.[1].length ?? 0;
	const text = new Intl.NumberFormat(locale, {
		useGrouping: false,
		minimumFractionDigits: digits,
		maximumFractionDigits: 20
	}).format(value);
	if (readTypedNumber(text, locale) !== value) return undefined;
	return {
		text,
		written: (typed) => {
			const to = readTypedNumber(typed, locale);
			return to === undefined ? undefined : numberWrittenAs(was, to);
		}
	};
}
