// Durations: written as text (ISO 8601 `PT1H30M`, Go `1h30m`, clocks `01:23:45`) or as a number
// in the unit its key or hint states, and formatted.
import type { DurationUnit, Hint, SourceUnit } from './hints';
import type { Formatted, FormatOptions } from './values';
import { NUMERIC_STRING } from './guards';
import { asWritten } from './number-format';
import { numberFormat } from '../i18n/intl';
import { t } from '../i18n/language.svelte';

export interface TextDuration {
	ms: number;
	/** Years or months: no fixed length, so `ms` is an estimate and the parts show as written. */
	calendar?: string;
}

const DAY = 86_400_000;
const NUM = '(\\d+(?:[.,]\\d+)?)';
const ISO = new RegExp(
	`^(-)?P(?:${NUM}Y)?(?:${NUM}M)?(?:${NUM}W)?(?:${NUM}D)?(?:T(?:${NUM}H)?(?:${NUM}M)?(?:${NUM}S)?)?$`,
	'i'
);
const ISO_UNITS: [ms: number, unit: string][] = [
	[365.25 * DAY, 'y'],
	[30.44 * DAY, 'mo'],
	[7 * DAY, 'w'],
	[DAY, 'd'],
	[3_600_000, 'h'],
	[60_000, 'min'],
	[1000, 's']
];

/** `PT1H30M`, `P3D`, `-PT0.5S`, `P1Y2M`; not `P` or `PT` alone. */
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

const GO_UNITS: Record<string, number> = {
	h: 3_600_000,
	m: 60_000,
	s: 1000,
	ms: 1,
	us: 1e-3,
	µs: 1e-3,
	ns: 1e-6
};
const GO = /^-?(?:\d+(?:\.\d+)?(?:h|ms|m|s|us|µs|ns))+$/;

/** `1h30m`, `250ms`, `1.5s`: Go's `time.Duration` as text. */
export function parseGoDuration(s: string): TextDuration | undefined {
	if (!GO.test(s)) return undefined;
	let ms = 0;
	for (const [, n, unit] of s.matchAll(/(\d+(?:\.\d+)?)(h|ms|m|s|us|µs|ns)/g))
		ms += Number(n) * GO_UNITS[unit];
	return { ms: s.startsWith('-') ? -ms : ms };
}

const CLOCK = /^(-)?(?:(\d+)\.)?(\d+):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/;

/** `2:15`: minutes and seconds for a track, hours and minutes for a flight or a timesheet. */
export const isTwoPartClock = (s: string) => /^-?\d+:[0-5]\d$/.test(s);

/** What a two-part clock's parts count. */
export const CLOCK_READINGS = ['h:mm', 'm:ss'] as const;
export type ClockReading = (typeof CLOCK_READINGS)[number];

/**
 * `01:23:45`, `1.02:03:04.5` (.NET TimeSpan, with days), and a two-part clock as `twoPart`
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
			? (Number(a) * 60 + Number(b)) * (twoPart === 'h:mm' ? 60_000 : 1000)
			: Number(days ?? 0) * DAY
				+ ((Number(a) * 60 + Number(b)) * 60 + Number(c)) * 1000;
	return { ms: minus ? -ms : ms };
}

/**
 * The duration a string names. Clocks need a key that says duration, since `12:30` is also a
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
		?? (keyed && go ? parseGoDuration(s) : undefined)
		?? (keyed ? parseClock(s, twoPart) : undefined)
	);
}

/** Words that make a number's key measure a span, not a moment: `durationMillis`, `uptimeSeconds`. */
export const SPAN_ANY = new Set([
	'duration',
	'elapsed',
	'latency',
	'uptime',
	'ttl',
	'timeout',
	'interval'
]);
/** Durations that don't say their unit: 180 is 3 minutes in one API and 0.18 s in another, and a
 * fraction may be hours. Shown as written unless a hint names the unit. */
const UNITLESS_DURATION = new Set([
	'duration',
	'elapsed',
	'latency',
	'ttl',
	'timeout',
	'interval',
	'uptime',
	'delay'
]);
/** Milliseconds in each unit word a key ends in: `durationMs`, `retentionInDays`, `elapsedMicros`. */
const UNIT_MS_LAST: Record<string, number> = {
	ms: 1,
	millis: 1,
	milliseconds: 1,
	seconds: 1000,
	secs: 1000,
	sec: 1000,
	minutes: 60_000,
	mins: 60_000,
	hours: 3_600_000,
	hrs: 3_600_000,
	hr: 3_600_000,
	days: 86_400_000,
	micros: 1e-3,
	microseconds: 1e-3,
	usec: 1e-3,
	nanos: 1e-6,
	nanoseconds: 1e-6,
	nsec: 1e-6
};

/**
 * Milliseconds in the unit a key's last word states, for a number or a digit string. A bare
 * `micros` also states money's scale (Google Ads' `cost_micros`), so it needs a span word beside
 * it (`elapsedMicros`); a single letter states too little in a key (`h`, `d`, `s`).
 */
function statedUnitMs(words: string[]): number | undefined {
	const last = words.at(-1) ?? '';
	const ms = UNIT_MS_LAST[last];
	if (ms === undefined) return undefined;
	if (last === 'micros' && !words.some((w) => SPAN_ANY.has(w)))
		return undefined;
	return ms;
}
/** Whether a hint names a unit of time. */
export const isDurationUnit = (u: SourceUnit | undefined): u is DurationUnit =>
	u !== undefined && u in UNIT_MS;

/** Milliseconds in each unit a hint can name. */
export const UNIT_MS: Record<DurationUnit, number> = {
	ms: 1,
	s: 1000,
	min: 60_000,
	h: 3_600_000
};
/** Words that make `1h30m` and `3:45` durations rather than text or a time of day. */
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

/** Whether a key says its value is a span of time: `timeout`, `retryDelay`, `uptime`. */
export const namesSpan = (words: string[]) =>
	words.some((w) => GO_TEXT_ANY.has(w));

const DURATION_UNITS: [number, string][] = [
	[86_400_000, 'd'],
	[3_600_000, 'h'],
	[60_000, 'min'],
	[1000, 's'],
	[1, 'ms']
];

/**
 * A duration's tooltip: exact in its largest units, then the milliseconds it came as,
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

/** `ms` in its largest unit; zero in `unitMs`, the unit the data is written in: "0 h", not "0 µs". */
function formatDuration(ms: number, locale?: string, unitMs = 1): string {
	if (ms === 0)
		return `0 ${DURATION_UNITS.find(([size]) => size <= unitMs)?.[1] ?? 'µs'}`;
	const abs = Math.abs(ms);
	const f = (v: number, d = 1) =>
		numberFormat(locale, { maximumFractionDigits: d }).format(v);
	// Below a millisecond (a nanosecond trace's span), a whole-millisecond reading says 0.
	if (abs < 1) return `${f(ms * 1000, 1)} µs`;
	if (abs < 1000) return `${f(ms, 0)} ms`;
	if (abs < 60_000) return `${f(ms / 1000)} s`;
	if (abs < 3_600_000) return `${f(ms / 60_000)} min`;
	if (abs < 86_400_000) return `${f(ms / 3_600_000)} h`;
	return `${f(ms / 86_400_000)} d`;
}

/** `2:15` under a duration: 2 hours 15 or 2 minutes 15, which the data doesn't say. */
function clockAsWritten(s: string): Formatted {
	const unclear = t('value.clockUnclear');
	return {
		kind: 'plain',
		text: s,
		title: unclear,
		unclear,
		align: 'right'
	};
}

/** A duration written as text; years and months stay as written, having no fixed length. */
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

/** A length of time in milliseconds, formatted: for a plugin that knows its data's unit. */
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

/** A number as a duration in the unit a hint or its key states; one whose key leaves it unsaid, marked. */
export function numberAsDuration(
	n: number,
	words: string[],
	o: FormatOptions,
	hint: Hint | undefined
): Formatted | undefined {
	if (isDurationUnit(hint?.sourceUnit))
		return durationText(
			n * UNIT_MS[hint.sourceUnit],
			o,
			UNIT_MS[hint.sourceUnit]
		);
	const unitMs = statedUnitMs(words);
	if (unitMs !== undefined) return durationText(n * unitMs, o, unitMs);
	if (UNITLESS_DURATION.has(words.at(-1) ?? '')) {
		return asWritten(n, t('value.durationUnitUnclear'), o);
	}
	return undefined;
}

/** A string as a duration: digits in the unit its key states, or text that says one. */
export function stringAsDuration(
	s: string,
	words: string[],
	o: FormatOptions,
	hint: Hint | undefined
): Formatted | undefined {
	// A duration as digits, in the unit its key states: durationNanos, elapsedMicros.
	const statedMs = statedUnitMs(words);
	if (statedMs !== undefined && NUMERIC_STRING.test(s))
		return durationText(Number(s) * statedMs, o, statedMs);
	const keyed = words.some((w) => DURATION_TEXT_ANY.has(w));
	const span = parseDuration(s, keyed, {
		go: words.some((w) => GO_TEXT_ANY.has(w)),
		twoPart: hint?.sourceClock
	});
	if (span) return textDuration(span, s, o);
	if (keyed && isTwoPartClock(s)) return clockAsWritten(s);
	return undefined;
}

/** A value under a duration hint; undefined when it is neither a duration's text nor a number. */
export function hintedDuration(
	value: unknown,
	n: number | undefined,
	raw: string,
	o: FormatOptions,
	hint: Hint
): Formatted | undefined {
	const span =
		n === undefined && typeof value === 'string'
			? parseDuration(value, true, { twoPart: hint.sourceClock })
			: undefined;
	if (!span && typeof value === 'string' && isTwoPartClock(value))
		return clockAsWritten(value);
	if (span) return textDuration(span, raw, o);
	if (n === undefined || !Number.isFinite(n)) return undefined;
	// The hint says duration, not in what: as written until sourceUnit says.
	return isDurationUnit(hint.sourceUnit)
		? durationText(n * UNIT_MS[hint.sourceUnit], o, UNIT_MS[hint.sourceUnit])
		: asWritten(n, t('value.durationUnitUnclear'), o);
}
