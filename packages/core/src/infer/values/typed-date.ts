// Reads a day the reader typed, in the order their locale writes dates: `25/11/2026` in British English,
// `11/25/2026` in American. Between dots the day is first (`25.11.2026`), but where a locale that puts the year
// first may mean its own order: `3. 5.` is March 5 in Korean. The browser's own date field follows the browser's
// language instead, which a page can't change.
import { dateFormat } from '../../i18n/intl';
import { isoOfParts } from './numeric-dates';
import { asciiDigits } from './numerals';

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

/** Matches an ISO day, with a time and zone after it or not: `2026-03-03T10:00Z`. */
const ISO_DAY =
	/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/i;
/** Matches a time of day, which a date copied from a cell may carry: `10:00`, `10:00:05.5`. */
const TIME = /\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?/g;
/** Matches two numbers with a dot between them at the start: a day and its month (`7. 2. 2024`). */
const DOTTED = /^\d{1,2}\s*\.\s*\d/;
/** Lists the order of a date with dots. */
const DAY_FIRST: Part[] = ['day', 'month', 'year'];
/** Matches a run of digits, or of letters with their marks (`मार्च`); the rest separates. */
const TOKEN = /\d+|[\p{L}\p{M}]+/gu;

/** Holds what a locale writes in a date besides numbers, folded to lower case. */
interface DateWords {
	/** Lists each month's names, January first: long and short, as in a date and alone. */
	months: Set<string>[];
	/** Holds the words a date carries that name nothing: `р.` after a Ukrainian year, `AM`, `年`. */
	filler: Set<string>;
}

/** Remembers each locale's date words: Intl is asked once. */
const words = new Map<string, DateWords>();

function tokens(text: string): string[] {
	return text.match(TOKEN) ?? [];
}

/** Lists the words `locale` writes a date with, from Intl's own formats of each month. */
function dateWords(locale: string | undefined): DateWords {
	const key = locale ?? '';
	let found = words.get(key);
	if (found) return found;
	const filler = new Set<string>();
	const fold = (s: string) => s.toLocaleLowerCase(locale || undefined);
	/** Formats `at` as `o` says, keeps the month's names, adds every other word to `filler`. */
	const read = (
		o: Intl.DateTimeFormatOptions,
		at: Date,
		names: Set<string>
	) => {
		const parts = dateFormat(locale, { ...o, timeZone: 'UTC' }).formatToParts(
			at
		);
		let before = '';
		for (const p of parts) {
			const said = tokens(fold(p.value)).filter((w) => !/\d/.test(w));
			// A month written with its number (`3月`) names it by the number: the rest is filler.
			if (p.type === 'month' && !/\d/.test(p.value)) {
				names.add(said.join(' '));
				// Hebrew joins its "in" to the month: `3 במרץ 2026`.
				if (/\p{L}$/u.test(before))
					names.add([tokens(before).at(-1), said.join(' ')].join(''));
			} else for (const w of said) filler.add(w);
			before = fold(p.value);
		}
	};
	const months = Array.from({ length: 12 }, (_, m) => {
		const names = new Set<string>();
		for (const o of MONTH_FORMATS)
			read(o, new Date(Date.UTC(2026, m, 15)), names);
		return names;
	});
	// AM and PM, which a time copied with the date carries.
	for (const hour of [1, 13])
		read(TIME_FORMAT, new Date(Date.UTC(2026, 0, 15, hour)), new Set());
	found = { months, filler };
	words.set(key, found);
	return found;
}

/** Lists the formats whose month names and other words a typed date may use. */
const MONTH_FORMATS: Intl.DateTimeFormatOptions[] = [
	{ dateStyle: 'medium' },
	{ dateStyle: 'long' },
	{ year: 'numeric', month: 'short', day: 'numeric' },
	{ year: 'numeric', month: 'long', day: 'numeric' },
	{ month: 'short' },
	{ month: 'long' }
];
const TIME_FORMAT: Intl.DateTimeFormatOptions = {
	hour: 'numeric',
	minute: '2-digit',
	hour12: true
};

/**
 * Finds the month `word` names (1–12) in `w`: a name, or the start of exactly one month's names
 * (`Sept`, `bře`), three letters or more.
 */
function monthOf(word: string, w: DateWords): number | undefined {
	const exact = w.months.findIndex((names) => names.has(word));
	if (exact >= 0) return exact + 1;
	if (word.length < 3) return undefined;
	const starts = w.months.flatMap((names, i) =>
		[...names].some((n) => n.startsWith(word)) ? [i + 1] : []
	);
	return starts.length === 1 ? starts[0] : undefined;
}

/**
 * Reads `text` as a day, `yyyy-mm-dd`, or undefined when it isn't one.
 * - Numbers alone take the locale's order, with any punctuation or spaces between them. With dots, the day is
 *   first where a whole year is last (`7.2.2024`), and otherwise in a locale that doesn't put the year first:
 *   `3.5` is March 5 in Korean and Swedish, as they write month before day.
 * - A month as a word, in the locale's language or English (`3 Mar 2026`, `3. března 2026`,
 *   `2026年3月3日`), leaves the day and the year apart by their length or the locale's order.
 * - Without a year, `thisYear`; two digits for a year are this century.
 * - A year written first (`2026-11-25`, `2026.11.25`) reads year, month, day whatever the locale.
 * - A time after the day (`2026-03-03T10:00Z`, `3. 3. 2026 10:00`) is left out: the day is as written, and
 *   readTypedTime reads the time.
 */
export function readTypedDay(
	text: string,
	locale: string | undefined,
	thisYear: number
): string | undefined {
	const t = asciiDigits(text).trim();
	const iso = ISO_DAY.exec(t);
	if (iso) return isoOfParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
	const own = dateWords(locale);
	const english = dateWords('en');
	const said = tokens(
		t.replace(TIME, ' ').toLocaleLowerCase(locale || undefined)
	).filter((w) => !own.filler.has(w) && !english.filler.has(w));
	const named = said.filter((w) => !/^\d+$/.test(w));
	const numbers = said.filter((w) => /^\d{1,4}$/.test(w));
	if (numbers.length + named.length !== said.length || named.length > 1)
		return undefined;
	if (named.length === 1) {
		const month = monthOf(named[0], own) ?? monthOf(named[0], english);
		return month === undefined
			? undefined
			: spelledOut(numbers, month, locale, thisYear);
	}
	if (numbers.length === 3 && numbers[0].length === 4)
		return isoOfParts(
			Number(numbers[0]),
			Number(numbers[1]),
			Number(numbers[2])
		);
	if (numbers.length !== 2 && numbers.length !== 3) return undefined;
	const ownOrder = dateOrder(locale);
	const order =
		(ownOrder[0] !== 'year' || numbers[2]?.length === 4)
		&& DOTTED.test(t.replace(TIME, ' ').trim())
			? DAY_FIRST
			: ownOrder;
	const parts =
		numbers.length === 3 ? order : order.filter((p) => p !== 'year');
	const at = (p: Part) => numbers[parts.indexOf(p)];
	const year = yearOf(at('year'), thisYear);
	return year === undefined
		? undefined
		: isoOfParts(year, Number(at('month')), Number(at('day')));
}

/** Holds a time of day the reader typed. */
export interface TypedTime {
	hour: number;
	minute: number;
	/** Holds the seconds, unset where none were typed. */
	second?: number;
	/** Holds the digits after the seconds' point. */
	fraction: string;
	/** Counts the minutes its zone is ahead of UTC, where one was typed (`Z`, `+02:00`). */
	offset?: number;
}

/** Matches a time of day, and a zone right after it. */
const TIME_ZONED =
	/(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:\s*(Z)(?![\p{L}])|\s?([+-])(\d{2})(?::?(\d{2}))?)?/iu;

/** Reads the time of day typed with a day (readTypedDay), `3:30 PM` as 15:30; undefined where none was. */
export function readTypedTime(
	text: string,
	locale: string | undefined
): TypedTime | undefined {
	const t = asciiDigits(text);
	const m = TIME_ZONED.exec(t);
	if (!m) return undefined;
	const [all, h, minute, second, fraction = '', z, sign, zh, zm = '0'] = m;
	const half = halfOf(
		t.slice(0, m.index),
		t.slice(m.index + all.length),
		locale
	);
	const hour =
		half === undefined ? Number(h) : (Number(h) % 12) + (half ? 12 : 0);
	const ahead =
		sign && (Number(zh) * 60 + Number(zm)) * (sign === '-' ? -1 : 1);
	return {
		hour,
		minute: Number(minute),
		second: second === undefined ? undefined : Number(second),
		fraction,
		offset: z ? 0 : ahead || (sign ? 0 : undefined)
	};
}

/** Tells whether the words beside a time say it is after noon, in the locale's language or English; undefined where they don't say. */
function halfOf(before: string, after: string, locale: string | undefined) {
	const plain = (s: string) => s.replace(/[\s.]/g, '').toLowerCase();
	const [b, a] = [plain(before), plain(after)];
	for (const l of [locale, 'en'])
		for (const pm of [false, true]) {
			const word = dateFormat(l, { ...TIME_FORMAT, timeZone: 'UTC' })
				.formatToParts(Date.UTC(2026, 0, 15, pm ? 13 : 1))
				.find((p) => p.type === 'dayPeriod')?.value;
			const said = word && plain(word);
			if (said && (a.startsWith(said) || b.endsWith(said))) return pm;
		}
	return undefined;
}

/**
 * Reads the day and year beside a month written as a word: four digits are the year, else the
 * locale's order tells them apart; a number alone is the day.
 */
function spelledOut(
	numbers: string[],
	month: number,
	locale: string | undefined,
	thisYear: number
): string | undefined {
	let day: string | undefined;
	let year: string | undefined;
	if (numbers.length === 1) day = numbers[0];
	else if (numbers.length === 2) {
		const order = dateOrder(locale);
		const yearFirst = order.indexOf('year') < order.indexOf('day');
		const long = numbers.findIndex((n) => n.length > 2);
		const yearAt = long >= 0 ? long : Number(!yearFirst);
		year = numbers[yearAt];
		day = numbers[1 - yearAt];
	}
	const y = yearOf(year, thisYear);
	return day === undefined || day.length > 2 || y === undefined
		? undefined
		: isoOfParts(y, month, Number(day));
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
