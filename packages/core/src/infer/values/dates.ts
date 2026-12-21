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
 * Returns the moment a number under a date option names: in the unit sourceUnit or the key states
 * (`startMicros`, `time_ns`), else seconds or milliseconds in the epoch window. Undefined
 * otherwise: `20231114` isn't 1970, nor a microsecond epoch the year 55,800.
 */
function epochFromOptions(
	n: number,
	words: readonly string[],
	fieldOptions: FieldOptions
): Date | undefined {
	if (isDurationUnit(fieldOptions.sourceUnit))
		return new Date(n * UNIT_MS[fieldOptions.sourceUnit]);
	const scale = epochScale(words);
	return scale ? new Date(n / scale) : epochToDate(n);
}

function formatDate(d: Date, withTime: boolean, o: FormatOptions): string {
	return dateFormat(o.locale, {
		dateStyle: 'medium',
		timeStyle: withTime ? 'short' : undefined,
		timeZone: withTime ? o.timeZone : 'UTC'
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
 * Writes a date in the requested style. `hasTime` says whether the source carried a time of day;
 * the tooltip always holds what the text leaves out (the absolute date, or the raw value).
 * A `naive` date-time, which states no zone, shows its wall clock (read as UTC by isoDate) and
 * never as "3 hours ago": its moment is unknown.
 */
function dateText(
	d: Date,
	hasTime: boolean,
	raw: string,
	o: FormatOptions,
	style: DateFormat | undefined,
	naive = false
): Formatted {
	const s = style ?? (o.dates === 'relative' ? 'relative' : 'auto');
	if (naive) {
		const shown = dateText(
			d,
			hasTime,
			raw,
			{ ...o, timeZone: 'UTC' },
			s === 'relative' ? 'auto' : s
		);
		const unclear = t('value.zoneUnclear');
		return {
			...shown,
			text: s === 'iso' ? shown.text.replace(/Z$/, '') : shown.text,
			title: `${shown.title} · ${unclear}`,
			unclear,
			unclearFix: { option: 'sourceZone' }
		};
	}
	return {
		...styledDate(d, hasTime, raw, o, s),
		moment: {
			ms: d.getTime(),
			time: hasTime,
			zone: hasTime ? o.timeZone : 'UTC'
		}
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
				// A timestamp's calendar day depends on the zone; a bare date string has none.
				text: dateFormat(o.locale, {
					dateStyle: 'medium',
					timeZone: hasTime ? o.timeZone : 'UTC'
				}).format(d),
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
				// "Jan 2026", as a month's group is named. As with `date`, a timestamp's month depends on the
				// zone; a bare date string has none.
				text: dateFormat(o.locale, {
					month: 'short',
					year: 'numeric',
					timeZone: hasTime ? o.timeZone : 'UTC'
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
	if (n >= 1e8 && n < 4e9) return new Date(n * 1000);
	if (n >= 1e11 && n < 4e12) return new Date(n);
	return undefined;
}

/**
 * Turns an ISO 8601 date or date-time into a Date. A date alone is its start, and a date-time without an
 * offset its wall clock, both in UTC: the same for every reader, and shown in UTC as written.
 */
function isoDate(s: string): Date {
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

/** Returns the zone's offset from UTC at that moment, in ms: +2 h for Prague in summer. */
function zoneOffset(zone: string, at: number): number {
	const name =
		dateFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
			.formatToParts(at)
			.find((p) => p.type === 'timeZoneName')?.value ?? '';
	const m = /([+-])(\d{2}):(\d{2})/.exec(name);
	if (!m) return 0;
	return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60_000;
}

/** Moves a wall clock read as UTC (isoDate) to the moment it names in `zone`. */
function inZone(wall: Date, zone: string): Date {
	const t = wall.getTime();
	const guess = t - zoneOffset(zone, t);
	// Near a daylight-saving change the offset at the guess is the one that holds.
	return new Date(t - zoneOffset(zone, guess));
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
 * Returns a date or date-time string's moment, as shown in its cell, with `naive` for a date-time that
 * states no zone: its wall clock, unless a `sourceZone` option names the zone it was written in.
 */
function isoDateIn(
	s: string,
	fieldOptions?: FieldOptions
): { d: Date; naive: boolean } | undefined {
	const d = isoDate(s);
	if (isNaN(d.getTime())) return undefined;
	if (!NAIVE_TIME.test(s)) return { d, naive: false };
	return fieldOptions?.sourceZone
		? { d: inZone(d, fieldOptions.sourceZone), naive: false }
		: { d, naive: true };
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
 * Shows a `/Date(ms)/` string as a date, the day alone when it falls on midnight UTC: OData v2 has no
 * type for a day, so SAP and SharePoint send one as that midnight. Undefined for anything else.
 */
function msDateText(
	s: string,
	o: FormatOptions,
	style: DateFormat | undefined
): Formatted | undefined {
	const ms = msDateMoment(s);
	if (ms === undefined) return undefined;
	const onTheDay = ((ms % DAY_MS) + DAY_MS) % DAY_MS === 0;
	return dateText(
		new Date(ms),
		!onTheDay,
		s,
		onTheDay ? { ...o, timeZone: 'UTC' } : o,
		style
	);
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

/** Turns `raw` into the calendar date `pattern` reads in it, as shown in its cell; returns undefined unless a real day. */
function dateLikeText(
	raw: string,
	pattern: RegExp,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const iso = isoOfDateLike(raw, pattern);
	if (!iso) return undefined;
	const at = isoDateIn(iso, fieldOptions);
	return (
		at
		&& dateText(
			at.d,
			iso.includes('T'),
			raw,
			o,
			fieldOptions?.dateFormat,
			at.naive
		)
	);
}

/**
 * Reads a number whose key names a moment as a date: a calendar date as digits, else epoch seconds or
 * milliseconds, or the unit its key states. Undefined under a key that measures a span.
 */
export function numberAsMoment(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	if (!namesMoment(words) || words.some((w) => SPAN_ANY.has(w)))
		return undefined;
	// A unit stated beside the data, by an option or the file's format, overrules the key: a trace's
	// `ts` in microseconds is a date only in the epoch window as milliseconds, else a span.
	const stated = fieldOptions?.sourceUnit;
	if (stated !== undefined) {
		if (!isDurationUnit(stated)) return undefined;
		const ms = n * UNIT_MS[stated];
		return ms >= 1e11 && ms < 4e12
			? dateText(new Date(ms), true, raw, o, fieldOptions?.dateFormat)
			: undefined;
	}
	// A calendar date as digits, before the epoch window can read it as seconds.
	const digits = dateLikeText(raw, DIGIT_DATE, o, fieldOptions);
	if (digits) return digits;
	const scale = epochScale(words);
	const d = epochToDate(scale ? n / scale : n);
	return d && dateText(d, true, raw, o, fieldOptions?.dateFormat);
}

/**
 * Reads a string as a date: an ISO month or week, a Chinese date, an ISO date or date-time,
 * Microsoft's `/Date(ms)/`.
 */
export function stringAsDate(
	s: string,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const ms = msDateText(s, o, fieldOptions?.dateFormat);
	if (ms) return ms;
	const period = parsePeriod(s);
	if (period) return periodText(period, s, o);
	// The date Chinese documents write, with or without its time.
	const chinese = dateLikeText(s, CHINESE_DATE, o, fieldOptions);
	if (chinese) return chinese;
	const iso = ISO_DATE.test(s) ? isoDateIn(s, fieldOptions) : undefined;
	if (iso)
		return dateText(
			iso.d,
			s.length > 10,
			s,
			o,
			fieldOptions?.dateFormat,
			iso.naive
		);
	return undefined;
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
		const ms = msDateText(value, o, fieldOptions.dateFormat);
		if (ms) return ms;
	}
	if (typeof value === 'string' && ISO_DATE.test(value)) {
		const iso = isoDateIn(value, fieldOptions);
		return (
			iso
			&& dateText(
				iso.d,
				value.length > 10,
				raw,
				o,
				fieldOptions.dateFormat,
				iso.naive
			)
		);
	}
	// "05/03/2024" is May 3 to Date and March 5 in the UK: not read.
	if (n === undefined || !Number.isFinite(n)) return undefined;
	const d = epochFromOptions(n, words, fieldOptions);
	return d
		? dateText(d, true, raw, o, fieldOptions.dateFormat)
		: asWritten(n, t('value.dateUnitUnclear'), o, {
				option: 'sourceUnit',
				values: ['s', 'ms']
			});
}
