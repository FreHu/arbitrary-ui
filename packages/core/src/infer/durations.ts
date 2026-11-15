// Durations written as text: ISO 8601 (`PT1H30M`), Go (`1h30m`), and clocks (`01:23:45`).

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
