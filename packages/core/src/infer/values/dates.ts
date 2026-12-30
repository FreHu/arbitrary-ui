// Reads dates and time: which keys name a moment, epochs in the unit a key states, ISO dates and
// date-times with or without a zone, Microsoft's `/Date(ms)/`, calendar dates as digits or in
// Chinese, months and weeks, time zones, and dates as shown in a cell, relative or absolute.
import { ISO_DATE, msDateMoment } from './date-text';
import type { FieldOptions } from '../aui';
import type { DateFormat, Formatted, FormatOptions } from '../values';
import { isDurationUnit, SPAN_ANY, UNIT_MS } from './durations';
import { MONEY_ANY } from './money';
import { asWritten } from './number-format';
import { isoOfParts } from './numeric-dates';
import { parsePeriod, periodEnd, type Period } from './periods';
import { DAY_MS } from './time-units';
import { wallTime } from './wall-time';
import { dateFormat, relativeFormat } from '../../i18n/intl';
import { t } from '../../i18n/language.svelte';

/** Lists words anywhere in a key that make an epoch-sized number a point in time: `startMillisUtc`. */
const MOMENT_ANY = new Set([
	'epoch',
	'utc',
	'gmt',
	'timestamp',
	'date',
	'expires',
	'deadline'
]);
/**
 * Lists words a moment's key has, and other numbers' keys too: Ensembl's gene `start`/`end` are base
 * positions, `rowsUpdated` a count. A date only with a time word beside them (`startTime`,
 * `end_ts`, `updatedAt`), or, for created/updated/modified, alone (OpenAI's `created`).
 */
const WEAK_MOMENT = new Set([
	'start',
	'end',
	'begin',
	'created',
	'updated',
	'modified'
]);
const ALONE_MOMENT = new Set(['created', 'updated', 'modified']);
const TIME_WORDS = new Set([
	// `lastModified` (a File's, in ms), `lastUpdated`: the last time, not a count.
	'last',
	'time',
	'at',
	'on',
	'ts',
	'date',
	'timestamp',
	'epoch',
	'utc',
	'gmt',
	'ms',
	'millis',
	'seconds',
	'secs'
]);

/** Decides whether a number's key says it is a moment (an epoch); see WEAK_MOMENT for the weak words. */
export function namesMoment(keyWords: readonly string[]): boolean {
	const words = joinMomentWords(keyWords);
	const last = words.at(-1) ?? '';
	if (words.length === 1 && ALONE_MOMENT.has(last)) return true;
	if (DATE_LAST.has(last) || words.some((w) => MOMENT_ANY.has(w))) return true;
	if (
		words.some((w) => WEAK_MOMENT.has(w))
		&& words.some((w) => TIME_WORDS.has(w))
	)
		return true;
	// A scale word that only times have (`startMicros`, `timeUnixNano`) states a moment itself,
	// unless a money word claims the amount (`cost_micros`).
	return (
		epochScale(words) !== undefined
		&& words.some(
			(w) => TIME_WORDS.has(w) || WEAK_MOMENT.has(w) || w === 'unix'
		)
		&& !words.some((w) => MONEY_ANY.has(w))
	);
}
const DATE_LAST = new Set([
	'at',
	'time',
	'timestamp',
	'ts',
	'date',
	'expires',
	'expiry',
	'since',
	'until',
	'on',
	// JSON Web Token claims, in epoch seconds.
	'exp',
	'iat',
	'nbf'
]);
/**
 * Lists the moment words a key may write as two (JMeter's `timeStamp`, `dead_line`). Short ones are
 * left out: two words that join into `at` or `on` are letters, not a split word.
 */
const JOINABLE = new Set(
	[...MOMENT_ANY, ...WEAK_MOMENT, ...TIME_WORDS, ...DATE_LAST].filter(
		(w) => w.length > 4
	)
);

/** Joins two neighboring words that make one moment word: `time`, `stamp` into `timestamp`. */
function joinMomentWords(words: readonly string[]): readonly string[] {
	// Asked once per cell: most keys join nothing, so they build no new list.
	const first = words.findIndex(
		(w, i) => i + 1 < words.length && JOINABLE.has(w + words[i + 1])
	);
	if (first < 0) return words;
	const out = words.slice(0, first);
	for (let i = first; i < words.length; i++) {
		const pair = words[i] + (words[i + 1] ?? '');
		if (i + 1 < words.length && JOINABLE.has(pair)) {
			out.push(pair);
			i++;
		} else out.push(words[i]);
	}
	return out;
}

/** Matches a date-time without Z or an offset: Python's utcnow().isoformat(), a MySQL DATETIME. */
const NAIVE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
/** Matches a calendar date as digits: `20240105`, or `20240105143000` with its time. */
const DIGIT_DATE = /^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2}))?$/;
/** Matches the date Chinese documents write: `2024年3月5日`, `14:30` or `14:30:00` after it. */
const CHINESE_DATE =
	/^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/** Lists the micro words, with the micro sign (U+00B5) and the Greek mu (U+03BC) it is often typed as. */
const EPOCH_MICROS_LAST = new Set([
	'micro',
	'micros',
	'microseconds',
	'usec',
	'µs',
	'μs'
]);
const EPOCH_NANOS_LAST = new Set(['nano', 'nanos', 'nanoseconds', 'nsec']);
/** Lists the words before `us` or `ns` that make them a unit: `time_us`, not `releaseUS` (the market). */
const EPOCH_UNIT_AFTER = new Set([
	'time',
	'ts',
	'timestamp',
	'epoch',
	'start',
	'end',
	'at'
]);

/** Returns the scale per millisecond: 1000 for a key in microseconds, a million in nanoseconds. */
function epochScale(words: readonly string[]): number | undefined {
	const last = words.at(-1) ?? '';
	const unit = EPOCH_UNIT_AFTER.has(words.at(-2) ?? '');
	if (EPOCH_MICROS_LAST.has(last) || (last === 'us' && unit)) return 1e3;
	if (EPOCH_NANOS_LAST.has(last) || (last === 'ns' && unit)) return 1e6;
	return undefined;
}

/**
 * Holds a date as read from a cell. One that states no zone is its wall clock read as UTC (isoDate),
 * and one with no time of day its midnight in UTC: both are shown as written, wherever they are read.
 */
export interface ReadDate {
	ms: number;
	/** Tells whether the cell carries a time of day. */
	time: boolean;
	/** Tells whether it names a moment, shown on the clock of the reader's zone. */
	zoned: boolean;
}

const momentAt = (ms: number): ReadDate => ({ ms, time: true, zoned: true });

/** Reads a number as a date; `raw` holds its digits as written, where they could be a calendar date. */
type NumberReader = (n: number, raw?: string) => ReadDate | undefined;

/**
 * Builds the reader of numbers under a date option: in the unit sourceUnit or the key states
 * (`startMicros`, `time_ns`), else a calendar date as digits (`20231114`), or seconds or milliseconds in the
 * epoch window. It reads nothing else: a microsecond epoch isn't the year 55,800.
 */
function optionNumberReader(
	words: readonly string[],
	fieldOptions: FieldOptions
): NumberReader {
	const unit = fieldOptions.sourceUnit;
	const scale = epochScale(words);
	return (n, raw) => {
		if (isDurationUnit(unit)) return momentAt(n * UNIT_MS[unit]);
		if (scale) return momentAt(n / scale);
		return (
			(raw === undefined
				? undefined
				: readDateLike(raw, DIGIT_DATE, fieldOptions)) ?? epochMoment(n)
		);
	};
}

/**
 * Builds the reader of numbers whose key names a moment: a calendar date as digits, else epoch seconds
 * or milliseconds, or the unit its key states. Undefined under a key that names none, or measures a
 * span.
 */
function namedNumberReader(
	words: readonly string[],
	fieldOptions: FieldOptions | undefined
): NumberReader | undefined {
	if (!namesMoment(words) || words.some((w) => SPAN_ANY.has(w)))
		return undefined;
	// A unit stated beside the data, by an option or the file's format, overrules the key: a trace's
	// `ts` in microseconds is a date only in the epoch window as milliseconds, else a span.
	const stated = fieldOptions?.sourceUnit;
	if (stated !== undefined) {
		if (!isDurationUnit(stated)) return undefined;
		return (n) => {
			const ms = n * UNIT_MS[stated];
			return ms >= 1e11 && ms < 4e12 ? momentAt(ms) : undefined;
		};
	}
	const scale = epochScale(words);
	return (n, raw) =>
		// A calendar date as digits, before the epoch window can read it as seconds.
		(raw === undefined
			? undefined
			: readDateLike(raw, DIGIT_DATE, fieldOptions))
		?? epochMoment(scale ? n / scale : n);
}

export function formatDate(
	d: Date,
	withTime: boolean,
	o: FormatOptions
): string {
	return dateFormat(o.locale, {
		dateStyle: 'medium',
		timeStyle: withTime ? 'short' : undefined,
		timeZone: o.timeZone
	}).format(d);
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
	['second', 60],
	['minute', 60],
	['hour', 24],
	['day', 7],
	['week', 4.345],
	['month', 12],
	['year', Infinity]
];

/** Writes "3 days ago", "in 2 hours", "yesterday": the largest unit that keeps the number at least 1. */
export function relativeTime(d: Date, now: number, locale?: string): string {
	const f = relativeFormat(locale);
	let v = (d.getTime() - now) / 1000;
	for (const [unit, size] of RELATIVE_STEPS) {
		// Months and years round toward zero: 3½ years ago is "3 years ago", not "4".
		if (Math.abs(v) < size)
			return f.format(
				unit === 'month' || unit === 'year' ? Math.trunc(v) : Math.round(v),
				unit
			);
		v /= size;
	}
	return f.format(Math.trunc(v), 'year');
}

/**
 * Writes a date in the requested style. The tooltip always holds what the text leaves out (the
 * absolute date, or the raw value). A date-time that states no zone shows its wall clock and never
 * as "3 hours ago": its moment is unknown.
 */
function dateText(
	{ ms, time, zoned }: ReadDate,
	raw: string,
	format: FormatOptions,
	style: DateFormat | undefined
): Formatted {
	// A moment's calendar day depends on the zone; a day alone and a time as written have none.
	const o = zoned ? format : { ...format, timeZone: 'UTC' };
	const naive = time && !zoned;
	let s = style ?? (o.dates === 'relative' ? 'relative' : 'auto');
	if ((naive || o.lasting) && s === 'relative') s = 'auto';
	const shown: Formatted = {
		...styledDate(new Date(ms), time, raw, o, s),
		moment: { ms, time, zone: o.timeZone }
	};
	if (!naive) return shown;
	const unclear = t('value.zoneUnclear');
	return {
		...shown,
		text: s === 'iso' ? shown.text.replace(/Z$/, '') : shown.text,
		title: `${shown.title} · ${unclear}`,
		unclear,
		unclearFix: { option: 'sourceZone' }
	};
}

/** Writes the date in style `s`; dateText adds the moment. */
function styledDate(
	d: Date,
	hasTime: boolean,
	raw: string,
	o: FormatOptions,
	s: DateFormat | 'auto'
): Formatted {
	const absolute = formatDate(d, hasTime, o);
	switch (s) {
		case 'relative':
			return {
				kind: 'date',
				text: relativeTime(d, o.now ?? Date.now(), o.locale),
				title: absolute,
				live: true
			};
		case 'iso':
			return {
				kind: 'date',
				text: hasTime ? d.toISOString() : d.toISOString().slice(0, 10),
				title: absolute
			};
		case 'date':
			return {
				kind: 'date',
				text: formatDate(d, false, o),
				title: raw
			};
		case 'datetime':
			return {
				kind: 'date',
				text: formatDate(d, true, o),
				title: raw
			};
		case 'month':
			return {
				kind: 'date',
				// "Jan 2026", as a month's group is named.
				text: dateFormat(o.locale, {
					month: 'short',
					year: 'numeric',
					timeZone: o.timeZone
				}).format(d),
				title: raw
			};
		case 'time':
			return {
				kind: 'date',
				text: dateFormat(o.locale, {
					timeStyle: 'short',
					timeZone: o.timeZone
				}).format(d),
				title: absolute
			};
		default:
			return {
				kind: 'date',
				text: absolute,
				title: raw
			};
	}
}

/** Writes "Mar 2024"; "Week 10, 2024" with its days in the tooltip. */
function periodText(p: Period, raw: string, o: FormatOptions): Formatted {
	if (p.unit === 'month')
		return {
			kind: 'date',
			text: dateFormat(o.locale, {
				month: 'short',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(p.start),
			title: raw
		};
	const days = dateFormat(o.locale, {
		dateStyle: 'medium',
		timeZone: 'UTC'
	}).formatRange(p.start, periodEnd(p));
	return {
		kind: 'date',
		text: t('value.week', { week: String(p.week), year: String(p.year) }),
		title: `${raw} · ${days}`
	};
}

/**
 * Turns epoch seconds or milliseconds from 1973 to 2096 into a date. Below that, seconds and milliseconds overlap,
 * and `20231114`-style dates would read as August 1970.
 */
function epochToDate(n: number): Date | undefined {
	const at = epochMoment(n);
	return at && new Date(at.ms);
}

/** Tells whether a number is epoch seconds or milliseconds of those years. */
const isEpoch = (n: number) => (n >= 1e8 && n < 4e9) || (n >= 1e11 && n < 4e12);

/** Reads a number as epochToDate does. */
const epochMoment = (n: number): ReadDate | undefined =>
	isEpoch(n) ? momentAt(n < 4e9 ? n * 1000 : n) : undefined;

/** Tells whether the day an ISO 8601 text starts with is in the calendar: February 30 isn't. Its month is checked by Date. */
function isRealDay(s: string): boolean {
	const day = Number(s.slice(8, 10));
	if (day <= 28) return true;
	const month = Number(s.slice(5, 7));
	if (month !== 2) return day <= ([4, 6, 9, 11].includes(month) ? 30 : 31);
	const year = Number(s.slice(0, 4));
	return day === 29 && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Turns an ISO 8601 date or date-time into a Date, an invalid one where the calendar lacks its day: Date would roll
 * February 30 into March. A date alone is its start, and a date-time without an offset its wall clock, both in UTC:
 * the same for every reader, and shown in UTC as written.
 */
function isoDate(s: string): Date {
	if (!isRealDay(s)) return new Date(NaN);
	if (s.length === 10) return new Date(`${s}T00:00:00Z`);
	return new Date(NAIVE_TIME.test(s) ? `${s.replace(' ', 'T')}Z` : s);
}

/** Decides whether a value is a zone the browser knows: "UTC", "Europe/Prague". */
export function isTimeZone(v: unknown): v is string {
	if (typeof v !== 'string' || !v) return false;
	try {
		new Intl.DateTimeFormat('en', { timeZone: v });
		return true;
	} catch {
		return false;
	}
}

/** Moves a wall clock read as UTC (isoDate) to the moment it names in `zone`, in ms. */
function inZone(wall: number, zone: string): number {
	const offset = (ms: number) => wallTime(ms, zone) - ms;
	// Near a daylight-saving change the offset at the guess is the one that holds.
	return wall - offset(wall - offset(wall));
}

/** Turns `20240105`, `20240105143000` or `2024年3月5日` into ISO; returns undefined unless a real day. */
function isoOfDateLike(s: string, pattern: RegExp): string | undefined {
	const m = pattern.exec(s);
	return m
		? isoOfParts(
				Number(m[1]),
				Number(m[2]),
				Number(m[3]),
				m[4] ? [m[4], m[5], m[6]] : undefined
			)
		: undefined;
}

/**
 * Reads an ISO 8601 date or date-time. One that states no zone is its wall clock, unless a
 * `sourceZone` option names the zone it was written in.
 */
function readIso(
	s: string,
	fieldOptions: FieldOptions | undefined
): ReadDate | undefined {
	const ms = isoDate(s).getTime();
	if (Number.isNaN(ms)) return undefined;
	if (s.length === 10) return { ms, time: false, zoned: false };
	if (!NAIVE_TIME.test(s)) return momentAt(ms);
	return fieldOptions?.sourceZone
		? momentAt(inZone(ms, fieldOptions.sourceZone))
		: { ms, time: true, zoned: false };
}

/** Reads the calendar date `pattern` finds in `raw`; returns undefined unless a real day. */
function readDateLike(
	raw: string,
	pattern: RegExp,
	fieldOptions: FieldOptions | undefined
): ReadDate | undefined {
	const iso = isoOfDateLike(raw, pattern);
	return iso === undefined ? undefined : readIso(iso, fieldOptions);
}

/**
 * Reads a `/Date(ms)/` string, as a day alone when it falls on midnight UTC: OData v2 has no type for a
 * day, so SAP and SharePoint send one as that midnight. Undefined for anything else.
 */
function readMsDate(s: string): ReadDate | undefined {
	const ms = msDateMoment(s);
	if (ms === undefined) return undefined;
	return ms % DAY_MS === 0 ? { ms, time: false, zoned: false } : momentAt(ms);
}

/** Reads a string that is written as a date: ISO 8601, Microsoft's `/Date(ms)/`, or a Chinese date. */
const readDateString = (
	s: string,
	fieldOptions: FieldOptions | undefined
): ReadDate | undefined =>
	ISO_DATE.test(s)
		? readIso(s, fieldOptions)
		: (readMsDate(s) ?? readDateLike(s, CHINESE_DATE, fieldOptions));

/** Reads a value of a column of dates; undefined for one that is no date. */
export type DateReader = (v: unknown) => ReadDate | undefined;

/**
 * Builds the reader of the dates in a column of dates, whose key has these words: each value as its
 * cell reads it, a month or week as its first day.
 */
export function dateReader(
	words: readonly string[],
	fieldOptions: FieldOptions | undefined
): DateReader {
	return readerOf(words, fieldOptions, epochMoment);
}

/**
 * Builds what tells whether a cell shows a date, and reads it: as dateReader does, but a number only where the
 * key or an option says it is one. Undefined for a column an option shows as something else.
 */
export function shownDateReader(
	words: readonly string[],
	fieldOptions: FieldOptions | undefined
): DateReader | undefined {
	const format = fieldOptions?.format;
	return format && format !== 'date'
		? undefined
		: readerOf(words, fieldOptions, undefined);
}

/** Builds a reader of dates; `other` reads a number nothing says is one. */
function readerOf(
	words: readonly string[],
	fieldOptions: FieldOptions | undefined,
	other: NumberReader | undefined
): DateReader {
	const named =
		fieldOptions?.format === 'date'
			? optionNumberReader(words, fieldOptions)
			: namedNumberReader(words, fieldOptions);
	const readNumber = named ?? other;
	const read: DateReader = (v) => {
		if (typeof v === 'string') {
			const date = readDateString(v, fieldOptions);
			if (date) return date;
			const period = parsePeriod(v);
			if (period)
				return { ms: period.start.getTime(), time: false, zoned: false };
			return DIGITS.test(v) ? named?.(Number(v), v) : undefined;
		}
		if (!readNumber || (typeof v !== 'number' && typeof v !== 'bigint'))
			return undefined;
		const n = Number(v);
		return readNumber(n, mayBeDigitDate(n) ? String(v) : undefined);
	};
	if (!fieldOptions?.years) return read;
	return (v) =>
		read(v)
		?? (isYear(v)
			? { ms: Date.UTC(Number(v), 0, 1), time: false, zoned: false }
			: undefined);
}

/** Tells whether a text may write a date, by its length and first character: a digit, or the slash of `/Date(`. */
export function mayWriteDate(s: string): boolean {
	if (s.length < 7) return false;
	const c = s.charCodeAt(0);
	return (c >= 48 && c <= 57) || c === 47;
}

/** Tells whether a value can be a year: a whole number of four digits, or its text. */
export const isYear = (v: unknown): boolean =>
	typeof v === 'string'
		? /^[12]\d{3}$/.test(v)
		: Number.isInteger(v) && (v as number) >= 1000 && (v as number) < 3000;

/** Matches a moment written as digits in a string, as protobuf JSON writes its int64 fields. */
const DIGITS = /^\d{8,20}(?:\.\d+)?$/;

/** Tells whether a number has as many digits as a calendar date, or one with its time (DIGIT_DATE). */
const mayBeDigitDate = (n: number) =>
	(n >= 1e7 && n < 1e8) || (n >= 1e13 && n < 1e14);

/**
 * Returns a string's moment as an ISO date-time in UTC, where it states no zone and the `sourceZone`
 * option names it; undefined for any other string.
 */
export function inSourceZone(
	s: string,
	fieldOptions: FieldOptions
): string | undefined {
	if (!fieldOptions.sourceZone || !NAIVE_TIME.test(s)) return undefined;
	const at = readIso(s, fieldOptions);
	return at && new Date(at.ms).toISOString();
}

/**
 * Builds what writes a moment worked out from `values` (their median, a quartile) the way they are
 * written: a day among days, a time with no zone among those, else an ISO date-time in UTC. Its cell
 * then shows it on the clock theirs show. `read` is their column's reader.
 */
export function momentWriter(
	values: readonly unknown[],
	read: DateReader
): (ms: number) => string {
	let time = false;
	let zoned = false;
	for (const v of values) {
		const date = read(v);
		if (!date) continue;
		time ||= date.time;
		zoned ||= date.zoned;
		if (zoned) break;
	}
	return (ms) => {
		const iso = new Date(Math.round(ms)).toISOString();
		if (zoned) return iso;
		return time ? iso.slice(0, -1) : iso.slice(0, 10);
	};
}

/**
 * Returns the moment an ISO 8601 date or date-time names, in ms, as shown in its cell (isoDate);
 * undefined for anything else, a month or week included.
 */
export const isoMoment = (s: string): number | undefined =>
	ISO_DATE.test(s) ? validIsoDate(s)?.getTime() : undefined;

/** Returns `isoDate`, or undefined when it names no real moment. */
function validIsoDate(s: string): Date | undefined {
	const d = isoDate(s);
	return isNaN(d.getTime()) ? undefined : d;
}

/**
 * Returns the moment a value names, read as cells read it: an ISO string or epoch seconds/ms.
 * A month or week is its first day.
 */
export function toDate(v: unknown): Date | undefined {
	if (typeof v === 'number') return epochToDate(v);
	if (typeof v !== 'string') return undefined;
	if (ISO_DATE.test(v)) return validIsoDate(v);
	const ms = msDateMoment(v);
	return ms === undefined ? parsePeriod(v)?.start : new Date(ms);
}

/**
 * Writes "GMT+02:00 · 3:05 PM there now" for `timeZone: "Europe/Prague"`: the zone's offset and
 * local time, which its name doesn't say. Undefined when the browser doesn't know the zone.
 */
export function zoneNow(
	words: readonly string[],
	s: string,
	o: FormatOptions
): string | undefined {
	const last = words.at(-1);
	if (last !== 'zone' && last !== 'timezone' && last !== 'tz') return undefined;
	try {
		const at = o.now ?? Date.now();
		const offset = dateFormat(o.locale, {
			timeZone: s,
			timeZoneName: 'longOffset'
		})
			.formatToParts(at)
			.find((p) => p.type === 'timeZoneName')?.value;
		const time = dateFormat(o.locale, {
			timeZone: s,
			timeStyle: 'short'
		}).format(at);
		return t('value.zoneNow', { offset: offset ?? '', time });
	} catch {
		return undefined;
	}
}

/**
 * Shows a number whose key names a moment as a date (namedNumberReader). Undefined for any other
 * number.
 */
export function numberAsMoment(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const date = namedNumberReader(words, fieldOptions)?.(n, raw);
	return date && dateText(date, raw, o, fieldOptions?.dateFormat);
}

/**
 * Reads a string as a date: an ISO month or week, a Chinese date, an ISO date or date-time,
 * Microsoft's `/Date(ms)/`. One that names no real date or time shows as written, with a warning.
 */
export function stringAsDate(
	s: string,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const period = parsePeriod(s);
	if (period) return periodText(period, s, o);
	const date = readDateString(s, fieldOptions);
	if (date) return dateText(date, s, o, fieldOptions?.dateFormat);
	return writesNoSuchDate(s)
		? { kind: 'plain', text: s, warning: t('value.dateImpossible') }
		: undefined;
}

/** Matches the year, month and day a text of either form starts with: `2026-02-30`, `2026年2月30日`. */
const DAY_PARTS = /^([12]\d{3})(?:-(\d{2})-(\d{2})|年(\d{1,2})月(\d{1,2})日)/;

/**
 * Tells whether a text readDateString doesn't read is written as a date all the same: February 30, a day before its
 * month (`2026-13-02`), 25 o'clock. Not one with a number no day or month has, an ID (`1234-56-78`) or a date
 * never set (`0000-00-00`).
 */
function writesNoSuchDate(s: string): boolean {
	if (!mayWriteDate(s) || !(ISO_DATE.test(s) || CHINESE_DATE.test(s)))
		return false;
	const m = DAY_PARTS.exec(s);
	if (!m) return false;
	const [month, day] = [Number(m[2] ?? m[4]), Number(m[3] ?? m[5])];
	return month >= 1 && month <= 31 && day >= 1 && day <= 31;
}

/**
 * Reads a value under a date option; returns undefined when it is neither an ISO date, a `/Date(ms)/`
 * nor a number.
 */
export function dateFromOptions(
	value: unknown,
	n: number | undefined,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions
): Formatted | undefined {
	if (typeof value === 'string') {
		const isIso = ISO_DATE.test(value);
		const date = isIso ? readIso(value, fieldOptions) : readMsDate(value);
		if (date) return dateText(date, raw, o, fieldOptions.dateFormat);
		if (isIso) return undefined;
	}
	// "05/03/2024" is May 3 to Date and March 5 in the UK: not read.
	if (n === undefined || !Number.isFinite(n)) return undefined;
	const date = optionNumberReader(words, fieldOptions)(
		n,
		mayBeDigitDate(n) ? raw : undefined
	);
	return date
		? dateText(date, raw, o, fieldOptions.dateFormat)
		: asWritten(n, t('value.dateUnitUnclear'), o, {
				option: 'sourceUnit',
				values: ['s', 'ms']
			});
}
