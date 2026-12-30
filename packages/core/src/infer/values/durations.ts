// Reads durations: written as text (ISO 8601 `PT1H30M`, Go `1h30m`, clocks `01:23:45`) or as a number
// in the unit its key or option states, and formats them.
import type { DurationUnit, FieldOptions, SourceUnit } from '../aui';
import type { Formatted, FormatOptions } from '../values';
import { NUMERIC_STRING } from '../guards';
import { own } from '../record';
import { asWritten } from './number-format';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './time-units';
import { settledNumber } from './numerals';
import { msIn, unitConverter, type TimeUnit } from './unit-table';
import { numberFormat } from '../../i18n/intl';
import { t } from '../../i18n/language.svelte';

export interface TextDuration {
	ms: number;
	/** Holds years or months: no fixed length, so `ms` is an estimate and the parts show as written. */
	calendar?: string;
}

const NUM = '(\\d+(?:[.,]\\d+)?)';
const ISO = new RegExp(
	`^(-)?P(?:${NUM}Y)?(?:${NUM}M)?(?:${NUM}W)?(?:${NUM}D)?(?:T(?:${NUM}H)?(?:${NUM}M)?(?:${NUM}S)?)?$`,
	'i'
);
const ISO_UNITS: [ms: number, unit: string][] = [
	[365.25 * DAY_MS, 'y'],
	// A twelfth of a year, so `P12M` is as long as `P1Y`.
	[30.4375 * DAY_MS, 'mo'],
	[7 * DAY_MS, 'w'],
	[DAY_MS, 'd'],
	[HOUR_MS, 'h'],
	[MINUTE_MS, 'min'],
	[1000, 's']
];

/** Parses `PT1H30M`, `P3D`, `-PT0.5S`, `P1Y2M`; not `P` or `PT` alone. */
export function parseIsoDuration(s: string): TextDuration | undefined {
	const m = ISO.exec(s);
	if (!m || /T$/i.test(s) || m.slice(2).every((p) => p === undefined))
		return undefined;
	let ms = 0;
	const parts: string[] = [];
	ISO_UNITS.forEach(([size, unit], i) => {
		const p = m[i + 2];
		if (p === undefined) return;
		const n = Number(p.replace(',', '.'));
		ms += n * size;
		parts.push(`${p} ${unit}`);
	});
	const sign = m[1] ? -1 : 1;
	return m[2] || m[3]
		? { ms: sign * ms, calendar: (m[1] ? '−' : '') + parts.join(' ') }
		: { ms: sign * ms };
}

/** Writes microseconds both ways people type them: with the micro sign, and with the Greek mu it looks like. */
const MICRO_SIGN = '\u00b5s';
const GREEK_MU = '\u03bcs';

const GO_UNITS: Record<string, number> = {
	h: HOUR_MS,
	m: MINUTE_MS,
	s: 1000,
	ms: 1,
	us: 1e-3,
	[MICRO_SIGN]: 1e-3,
	[GREEK_MU]: 1e-3,
	ns: 1e-6
};
const GO = /^-?(?:\d+(?:\.\d+)?(?:h|ms|m|s|[u\u00b5\u03bc]s|ns))+$/;

/** Parses `1h30m`, `250ms`, `1.5s`: Go's `time.Duration` as text. */
export function parseGoDuration(s: string): TextDuration | undefined {
	if (!GO.test(s)) return undefined;
	let ms = 0;
	for (const [, n, unit] of s.matchAll(
		/(\d+(?:\.\d+)?)(h|ms|m|s|[u\u00b5\u03bc]s|ns)/g
	))
		ms += Number(n) * GO_UNITS[unit];
	return { ms: s.startsWith('-') ? -ms : ms };
}

/** Holds the unit of time each word written after a number names, in lower case. */
const TIME_WORDS: Record<string, TimeUnit> = {
	ns: 'ns',
	[MICRO_SIGN]: 'us',
	[GREEK_MU]: 'us',
	us: 'us',
	ms: 'ms',
	msec: 'ms',
	millisecond: 'ms',
	milliseconds: 'ms',
	s: 's',
	sec: 's',
	secs: 's',
	second: 's',
	seconds: 's',
	min: 'min',
	mins: 'min',
	minute: 'min',
	minutes: 'min',
	h: 'h',
	hr: 'h',
	hrs: 'h',
	hour: 'h',
	hours: 'h',
	d: 'd',
	day: 'd',
	days: 'd',
	week: 'w',
	weeks: 'w'
};

/** Gives the unit of time a word after a number names. `m` is minutes as Go writes them; `M` may be months or millions. */
export const writtenTimeUnit = (word: string): TimeUnit | undefined =>
	word === 'm' ? 'min' : own(TIME_WORDS, word.toLowerCase());

/** Matches a number and the word after it. */
const PART = /(\d(?:[\d\s.,'’]*\d)?)\s*([a-z\u00b5\u03bc]+)\.?\s*/iy;

/**
 * Adds up a length written as numbers with their units (`4 ms`, `1 h 30 min`), in milliseconds; undefined for any
 * other text, or where `numberOf` doesn't read a number.
 */
export function writtenSpan(
	text: string,
	numberOf: (digits: string) => number | undefined
): number | undefined {
	const start = /^[-−]?\s*/.exec(text)![0].length;
	let total = 0;
	let at = start;
	while (at < text.length) {
		PART.lastIndex = at;
		const m = PART.exec(text);
		const unit = m ? writtenTimeUnit(m[2]) : undefined;
		const n = m && unit ? numberOf(m[1]) : undefined;
		if (!unit || n === undefined) return undefined;
		total += unitConverter(unit, 'ms')!(n);
		at = PART.lastIndex;
	}
	if (at === start) return undefined;
	return /^[-−]/.test(text) ? -total : total;
}

/** Reads the number in a file's `1.5 s`, `2,5 s` or `1,234.5 ms`; undefined for `2,495`, which could be two numbers. */
const numberInSpan = (digits: string) =>
	NUMERIC_STRING.test(digits) ? Number(digits) : settledNumber(digits);

/** Parses `4 ms` and `1 hour 30 minutes`: units as people and tools write them, after a space or not. */
function parseWrittenSpan(s: string): TextDuration | undefined {
	const ms = writtenSpan(s, numberInSpan);
	return ms === undefined ? undefined : { ms };
}

const CLOCK = /^(-)?(?:(\d+)\.)?(\d+):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/;

/** Matches `2:15`: minutes and seconds for a track, hours and minutes for a flight or a timesheet. */
export const isTwoPartClock = (s: string) => /^-?\d+:[0-5]\d$/.test(s);

/** Lists what a two-part clock's parts count. */
export const CLOCK_READINGS = ['h:mm', 'm:ss'] as const;
export type ClockReading = (typeof CLOCK_READINGS)[number];

/**
 * Parses `01:23:45`, `1.02:03:04.5` (.NET TimeSpan, with days), and a two-part clock as `twoPart`
 * reads it: `3:45` is a track's 3 min 45 s, a flight's 3 h 45 min. Without it, undefined.
 */
export function parseClock(
	s: string,
	twoPart?: ClockReading
): TextDuration | undefined {
	const m = CLOCK.exec(s);
	if (!m) return undefined;
	const [, minus, days, a, b, c] = m;
	if (c === undefined && (days !== undefined || !twoPart)) return undefined;
	const ms =
		c === undefined
			? (Number(a) * 60 + Number(b)) * (twoPart === 'h:mm' ? MINUTE_MS : 1000)
			: Number(days ?? 0) * DAY_MS
				+ ((Number(a) * 60 + Number(b)) * 60 + Number(c)) * 1000;
	return { ms: minus ? -ms : ms };
}

/**
 * Returns the duration a string names. Clocks need a key that says duration, since `12:30` is also a
 * time of day; ISO's `P…` stands on its own. Go's units need `go` too: a `length` of `12m`
 * is metres. A two-part clock needs `twoPart` (parseClock).
 */
export function parseDuration(
	s: string,
	keyed: boolean,
	{ go = keyed, twoPart }: { go?: boolean; twoPart?: ClockReading } = {}
): TextDuration | undefined {
	return (
		parseIsoDuration(s)
		?? (keyed && go ? (parseGoDuration(s) ?? parseWrittenSpan(s)) : undefined)
		?? (keyed ? parseClock(s, twoPart) : undefined)
	);
}

/** Lists words that make a number's key measure a span, not a moment: `durationMillis`, `uptimeSeconds`. */
export const SPAN_ANY = new Set([
	'duration',
	'elapsed',
	'latency',
	'uptime',
	'ttl',
	'timeout',
	'interval'
]);
/** Lists durations that don't say their unit: 180 is 3 minutes in one API and 0.18 s in another, and a
 * fraction may be hours. Shown as written unless an option names the unit. */
const UNITLESS_DURATION = new Set([...SPAN_ANY, 'delay']);
/** Holds the unit each word a key ends in names: `durationMs`, `retentionInDays`, `elapsedMicros`. */
const TIME_LAST: Record<string, TimeUnit> = {
	ms: 'ms',
	millis: 'ms',
	milliseconds: 'ms',
	seconds: 's',
	secs: 's',
	sec: 's',
	minutes: 'min',
	mins: 'min',
	hours: 'h',
	hrs: 'h',
	hr: 'h',
	days: 'd',
	micros: 'us',
	microseconds: 'us',
	usec: 'us',
	[MICRO_SIGN]: 'us',
	[GREEK_MU]: 'us',
	nanos: 'ns',
	nanoseconds: 'ns',
	nsec: 'ns'
};

/**
 * Finds the unit of time a key's last word states, for a number or a digit string. A bare
 * `micros` also states money's scale (Google Ads' `cost_micros`), so it needs a span word beside
 * it (`elapsedMicros`); a single letter states too little in a key (`h`, `d`, `s`).
 */
export function statedTimeUnit(words: readonly string[]): TimeUnit | undefined {
	const last = words.at(-1) ?? '';
	return last === 'micros' && !words.some((w) => SPAN_ANY.has(w))
		? undefined
		: own(TIME_LAST, last);
}

/** Gives the milliseconds in the unit a key states (statedTimeUnit). */
function statedUnitMs(words: readonly string[]): number | undefined {
	const unit = statedTimeUnit(words);
	return unit && msIn(unit);
}

/** Decides whether an option names a unit of time. */
export const isDurationUnit = (u: SourceUnit | undefined): u is DurationUnit =>
	u !== undefined && Object.hasOwn(UNIT_MS, u);

/** Holds the milliseconds in each unit an option can name. */
export const UNIT_MS: Record<DurationUnit, number> = {
	us: msIn('us'),
	ms: msIn('ms'),
	s: msIn('s'),
	min: msIn('min'),
	h: msIn('h')
};
/** Lists words that make `1h30m` and `3:45` durations rather than text or a time of day. */
const DURATION_TEXT_ANY = new Set([
	...SPAN_ANY,
	'runtime',
	'delay',
	'wait',
	'period',
	'length'
]);
/** `length` is a duration as a clock, but `12m` under it is metres, not Go's minutes. */
const GO_TEXT_ANY = new Set(
	[...DURATION_TEXT_ANY].filter((w) => w !== 'length')
);

/** Decides whether a key says its value is a span of time: `timeout`, `retryDelay`, `uptime`. */
export const namesSpan = (words: readonly string[]) =>
	words.some((w) => GO_TEXT_ANY.has(w));

const DURATION_UNITS: [number, string][] = [
	[DAY_MS, 'd'],
	[HOUR_MS, 'h'],
	[MINUTE_MS, 'min'],
	[1000, 's'],
	[1, 'ms']
];

/**
 * Writes a duration's tooltip: exact in its largest units, then the milliseconds it came as,
 * "1 d 12 h · 129,600,000 ms". The cell's rounded "1.5 d" can hide the hours.
 */
function durationTitle(ms: number, locale?: string): string {
	if (Math.abs(ms) < 1) {
		const us = numberFormat(locale, { maximumFractionDigits: 2 }).format(
			Math.abs(ms) * 1000
		);
		const exact = numberFormat(locale, { maximumFractionDigits: 3 }).format(ms);
		return `${ms < 0 ? '−' : ''}${us} µs · ${exact} ms`;
	}
	let rest = Math.abs(Math.round(ms));
	const parts: string[] = [];
	for (const [size, unit] of DURATION_UNITS) {
		const n = Math.floor(rest / size);
		if (n && parts.length < 3) parts.push(`${n} ${unit}`);
		rest -= n * size;
	}
	const exact = `${ms < 0 ? '−' : ''}${parts.join(' ') || '0 ms'}`;
	return `${exact} · ${numberFormat(locale, {}).format(ms)} ms`;
}

/** Writes `ms` in its largest unit; zero in `unitMs`, the unit the data is written in: "0 h", not "0 µs". */
function formatDuration(ms: number, locale?: string, unitMs = 1): string {
	if (ms === 0)
		return `0 ${DURATION_UNITS.find(([size]) => size <= unitMs)?.[1] ?? 'µs'}`;
	const abs = Math.abs(ms);
	const f = (v: number, d = 1) =>
		numberFormat(locale, { maximumFractionDigits: d }).format(v);
	// Below a millisecond (a nanosecond trace's span), a whole-millisecond reading says 0.
	if (abs < 1) return `${f(ms * 1000, 1)} µs`;
	if (abs < 1000) return `${f(ms, 0)} ms`;
	if (abs < MINUTE_MS) return `${f(ms / 1000)} s`;
	if (abs < HOUR_MS) return `${f(ms / MINUTE_MS)} min`;
	if (abs < DAY_MS) return `${f(ms / HOUR_MS)} h`;
	return `${f(ms / DAY_MS)} d`;
}

/** Writes `2:15` under a duration: 2 hours 15 or 2 minutes 15, which the data doesn't say. */
function clockAsWritten(s: string): Formatted {
	const unclear = t('value.clockUnclear');
	return {
		kind: 'plain',
		text: s,
		title: unclear,
		unclear,
		unclearFix: { option: 'sourceClock', values: ['h:mm', 'm:ss'] },
		align: 'right'
	};
}

/** Reads a duration written as text; years and months stay as written, having no fixed length. */
function textDuration(
	span: TextDuration,
	raw: string,
	o: FormatOptions
): Formatted {
	return span.calendar
		? {
				kind: 'duration',
				text: span.calendar,
				title: raw,
				align: 'right'
			}
		: {
				kind: 'duration',
				text: formatDuration(span.ms, o.locale),
				title: `${raw} · ${durationTitle(span.ms, o.locale)}`,
				align: 'right'
			};
}

/** Formats a length of time in milliseconds: for a plugin that knows its data's unit. */
export const durationText = (
	ms: number,
	o: FormatOptions,
	unitMs?: number
): Formatted => ({
	kind: 'duration',
	text: formatDuration(ms, o.locale, unitMs),
	title: durationTitle(ms, o.locale),
	align: 'right'
});

/** Reads a number as a duration in the unit an option or its key states; one whose key leaves it unsaid, marked. */
export function numberAsDuration(
	n: number,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	if (isDurationUnit(fieldOptions?.sourceUnit))
		return durationText(
			n * UNIT_MS[fieldOptions.sourceUnit],
			o,
			UNIT_MS[fieldOptions.sourceUnit]
		);
	const unitMs = statedUnitMs(words);
	if (unitMs !== undefined) return durationText(n * unitMs, o, unitMs);
	if (UNITLESS_DURATION.has(words.at(-1) ?? '')) {
		return asWritten(n, t('value.durationUnitUnclear'), o, {
			option: 'sourceUnit',
			values: ['ms', 's', 'min', 'h']
		});
	}
	return undefined;
}

/** Reads a string as a duration: digits in the unit its key states, or text that says one. */
export function stringAsDuration(
	s: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	// A duration as digits, in the unit its key states: durationNanos, elapsedMicros.
	const statedMs = statedUnitMs(words);
	if (statedMs !== undefined && NUMERIC_STRING.test(s))
		return durationText(Number(s) * statedMs, o, statedMs);
	const keyed = words.some((w) => DURATION_TEXT_ANY.has(w));
	const span = parseDuration(s, keyed, {
		go: words.some((w) => GO_TEXT_ANY.has(w)),
		twoPart: fieldOptions?.sourceClock
	});
	if (span) return textDuration(span, s, o);
	if (keyed && isTwoPartClock(s)) return clockAsWritten(s);
	return undefined;
}

/** Reads a value under a duration option; returns undefined when it is neither a duration's text nor a number. */
export function durationFromOptions(
	value: unknown,
	n: number | undefined,
	raw: string,
	o: FormatOptions,
	fieldOptions: FieldOptions
): Formatted | undefined {
	const span =
		n === undefined && typeof value === 'string'
			? parseDuration(value, true, { twoPart: fieldOptions.sourceClock })
			: undefined;
	if (!span && typeof value === 'string' && isTwoPartClock(value))
		return clockAsWritten(value);
	if (span) return textDuration(span, raw, o);
	if (n === undefined || !Number.isFinite(n)) return undefined;
	// The option says duration, not in what: as written until sourceUnit says.
	return isDurationUnit(fieldOptions.sourceUnit)
		? durationText(
				n * UNIT_MS[fieldOptions.sourceUnit],
				o,
				UNIT_MS[fieldOptions.sourceUnit]
			)
		: asWritten(n, t('value.durationUnitUnclear'), o, {
				option: 'sourceUnit',
				values: ['ms', 's', 'min', 'h']
			});
}
