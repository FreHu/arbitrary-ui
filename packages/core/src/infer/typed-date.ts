// Reads a day the reader typed, in the order their locale writes dates: `25.11.2026` in Slovak,
// `11/25/2026` in American English. The browser's own date field follows the browser's language
// instead, which a page can't change.
import { isoOfParts } from './numeric-dates';

type Part = 'day' | 'month' | 'year';

/** Remembers each locale's order of day, month and year: Intl is asked once. */
const orders = new Map<string, Part[]>();

/** Lists the order `locale` writes a date's numbers in: day, month, year for most of Europe. */
export function dateOrder(locale?: string): Part[] {
	const key = locale ?? '';
	let order = orders.get(key);
	if (!order) {
		order = new Intl.DateTimeFormat(locale || undefined, {
			year: 'numeric',
			month: 'numeric',
			day: 'numeric'
		})
			.formatToParts(new Date(Date.UTC(2026, 10, 25)))
			.map((p) => p.type)
			.filter((t): t is Part => t === 'day' || t === 'month' || t === 'year');
		orders.set(key, order);
	}
	return order;
}

const ISO_DAY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/**
 * Reads `text` as a day, `yyyy-mm-dd`, or undefined when it isn't one. Takes the locale's order
 * with any of `. / -` or spaces between the numbers; without a year, `thisYear`; two digits for a
 * year are this century. A year written first (`2026-11-25`, `2026.11.25`) reads year, month,
 * day whatever the locale.
 */
export function readTypedDay(
	text: string,
	locale: string | undefined,
	thisYear: number
): string | undefined {
	const t = text.trim();
	const iso = ISO_DAY.exec(t);
	if (iso) return isoOfParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
	const numbers = t.split(/[\s./-]+/).filter(Boolean);
	if (!numbers.every((n) => /^\d{1,4}$/.test(n))) return undefined;
	if (numbers.length === 3 && numbers[0].length === 4)
		return isoOfParts(
			Number(numbers[0]),
			Number(numbers[1]),
			Number(numbers[2])
		);
	if (numbers.length !== 2 && numbers.length !== 3) return undefined;
	const order = dateOrder(locale);
	const parts =
		numbers.length === 3 ? order : order.filter((p) => p !== 'year');
	const at = (p: Part) => numbers[parts.indexOf(p)];
	const year = yearOf(at('year'), thisYear);
	return year === undefined
		? undefined
		: isoOfParts(year, Number(at('month')), Number(at('day')));
}

/** Reads a typed year: none is `thisYear`, two digits this century, four as written. */
function yearOf(
	text: string | undefined,
	thisYear: number
): number | undefined {
	if (text === undefined) return thisYear;
	if (text.length === 2) return 2000 + Number(text);
	return text.length === 4 ? Number(text) : undefined;
}

/** Writes day `iso` (`yyyy-mm-dd`) as `locale` types it in digits: `25. 11. 2026`, `11/25/2026`. */
export function typedDay(iso: string, locale?: string): string {
	const [y, m, d] = iso.split('-').map(Number);
	return new Intl.DateTimeFormat(locale || undefined, {
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * Writes day `iso` with its month as a word (`2. feb 2026`, `Feb 2, 2026`), so which number was the
 * day and which the month can't be mistaken.
 */
export function spelledDay(iso: string, locale?: string): string {
	return new Intl.DateTimeFormat(locale || undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(`${iso}T00:00:00Z`));
}

/** Moves day `iso` by `days`, across months and years. */
export function addDays(iso: string, days: number): string {
	const [y, m, d] = iso.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
