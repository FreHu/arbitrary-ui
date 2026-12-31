// Reads Mermaid's Gantt charts (```mermaid with `gantt`) into tasks on a time line, grouped by section:
// by Mermaid's documentation (https://mermaid.js.org/syntax/gantt.html) and its gantt.jison and
// ganttDb.js. Dates are counted in UTC from the wall-clock time the code writes, so a day is 24 hours
// wherever the page is read and no daylight-saving change moves a bar. A line it can't read, a date
// format or axis format it doesn't know, or a task that names a task that isn't there, leaves the block
// as its code.
import { escapeRegExp } from '@arbitrary-ui/core/infer/guards';
import { DAY_MS, HOUR_MS } from '@arbitrary-ui/core/infer/values/time-units';
import { mermaidText, sourceLines, titleOf } from './source-lines';

/** Names the days the chart skips: `excludes weekends`, a weekday's name, a date; `includes` wins. */
export interface Exclusions {
	/** Holds the ISO weekday a weekend starts on (5 Friday, 6 Saturday) when weekends are skipped. */
	weekend?: 5 | 6;
	/** Holds the weekdays skipped by name, 0 Sunday to 6 Saturday. */
	weekdays: number[];
	/** Holds the dates skipped, as `YYYY-MM-DD`. */
	dates: string[];
	/** Holds the dates kept even when the rest would skip them, as `YYYY-MM-DD`. */
	included: string[];
}

export interface GanttTask {
	name: string;
	/** Holds the index of its section in `Gantt.sections`. */
	section: number;
	/** Holds when it starts, in milliseconds since 1970 counted in UTC from the written wall-clock time. */
	start: number;
	/** Holds when it ends: where a task `after` it starts. Skipped days lengthen it. */
	end: number;
	/** Holds where its bar ends: `end` less the skipped days it would end on. */
	drawnEnd: number;
	done: boolean;
	active: boolean;
	crit: boolean;
	milestone: boolean;
}

/** Describes a `vert` task: a line across every row at its start, no row of its own. */
export interface GanttMarker {
	name: string;
	at: number;
}

export type TickUnit =
	| 'millisecond'
	| 'second'
	| 'minute'
	| 'hour'
	| 'day'
	| 'week'
	| 'month';

export interface Gantt {
	title: string;
	/** Holds the sections' names in order; the first is `''` when tasks come before any section. */
	sections: string[];
	tasks: GanttTask[];
	markers: GanttMarker[];
	/** Holds the axis' labels' format, in d3's time format (`%Y-%m-%d`). */
	axisFormat: string;
	/** Holds the axis' step when the code sets one (`tickInterval 1week`). */
	tickInterval?: { every: number; unit: TickUnit };
	/** Holds the day a week starts on for a step of weeks, 0 Sunday to 6 Saturday. */
	weekday: number;
	/** Is true when the code asks for dates above the chart as well as below. */
	topAxis: boolean;
	/** Is false when the code turns the line at today off (`todayMarker off`). */
	todayMarker: boolean;
	/** Is true when the date format holds only a time of day: every date is 1970-01-01, today too. */
	dateless: boolean;
	/** Holds the days skipped, when the code names any. */
	exclusions?: Exclusions;
}

const WEEKDAYS = [
	'sunday',
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday'
];

const TAGS = ['active', 'done', 'crit', 'milestone', 'vert'] as const;
type Tag = (typeof TAGS)[number];

/** Lists d3's time format directives this reads, with its padding flags (`%-d`). */
const AXIS_FORMAT = /^(?:[^%]|%[-_0]?[aAbBcdeHIjLmMpSUwWxXyYZ%])*$/;
const TICK_INTERVAL =
	/^([1-9][0-9]*)(millisecond|second|minute|hour|day|week|month)$/;
const DURATION = /^(\d+(?:\.\d+)?)(ms|[Mdhmswy])$/;
const IDS = /^([\w-]+(?:\s+[\w-]+)*)$/;

/** Reads a date written in a dayjs format, strictly: what a written date is, else undefined. */
export type DateReader = (s: string) => number | undefined;

/** Lists the dayjs tokens this reads, with what each matches. */
const TOKENS: Record<string, string> = {
	YYYY: String.raw`(\d{4})`,
	YY: String.raw`(\d{2})`,
	MM: String.raw`(0[1-9]|1[0-2])`,
	M: String.raw`(1[0-2]|[1-9])`,
	DD: String.raw`(0[1-9]|[12]\d|3[01])`,
	D: String.raw`(3[01]|[12]\d|[1-9])`,
	HH: String.raw`([01]\d|2[0-3])`,
	H: String.raw`(2[0-3]|1\d|\d)`,
	mm: String.raw`([0-5]\d)`,
	m: String.raw`([1-5]\d|\d)`,
	ss: String.raw`([0-5]\d)`,
	s: String.raw`([1-5]\d|\d)`,
	SSS: String.raw`(\d{3})`
};

/**
 * Makes a reader for dates in a dayjs format (`YYYY-MM-DD HH:mm`), or returns undefined for a format
 * with a token it doesn't know. A format with a time and no date reads every time on 1970-01-01.
 */
export function dateReader(
	format: string
): { read: DateReader; dateless: boolean } | undefined {
	const order: string[] = [];
	let pattern = '';
	for (const m of format.matchAll(
		/\[([^\]]*)\]|YYYY|YY|SSS|MMMM?|MM|M|DD|Do|D|HH|H|mm|m|ss|s|[AaQhSZzXxwY[]|[^AaQhSZzXxwYMDHms[]+/g
	)) {
		const token = m[0];
		if (m[1] !== undefined) pattern += escapeRegExp(m[1]);
		else if (TOKENS[token]) {
			order.push(token);
			pattern += TOKENS[token];
		}
		// Month names, ordinals, 12-hour times, zones, timestamps: tokens this doesn't read.
		else if (/^(?:MMMM?|Do|[AaQhSZzXxwY[])$/.test(token)) return undefined;
		// Any other letter is written as is, as dayjs reads it (`T` in `YYYY-MM-DDTHH:mm`).
		else pattern += escapeRegExp(token);
	}
	const has = (...t: string[]) => t.some((x) => order.includes(x));
	const year = has('YYYY', 'YY');
	const date = has('MM', 'M', 'DD', 'D');
	if (!order.length || (date && !year)) return undefined;
	const re = new RegExp(`^${pattern}$`);
	const read: DateReader = (s) => {
		const m = re.exec(s.trim());
		if (!m) return undefined;
		const part = { Y: 1970, M: 1, D: 1, H: 0, m: 0, s: 0, S: 0 };
		order.forEach((token, i) => {
			const n = Number(m[i + 1]);
			if (token === 'YY') part.Y = n + (n > 68 ? 1900 : 2000);
			else part[token[0] as keyof typeof part] = n;
		});
		const at = new Date(0);
		at.setUTCFullYear(part.Y, part.M - 1, part.D);
		at.setUTCHours(part.H, part.m, part.s, part.S);
		// 2026-02-30 rolls over into March: not a date.
		return at.getUTCDate() === part.D ? at.getTime() : undefined;
	};
	return { read, dateless: !year };
}

/** Writes a moment's UTC date as `YYYY-MM-DD`. */
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/** Tells whether the chart skips the day `at` falls on. */
export function isExcluded(ex: Exclusions, at: number): boolean {
	const day = dayOf(at);
	if (ex.included.includes(day)) return false;
	const weekday = new Date(at).getUTCDay();
	const iso = weekday || 7;
	if (ex.weekend && (iso === ex.weekend || iso === ex.weekend + 1)) return true;
	return ex.weekdays.includes(weekday) || ex.dates.includes(day);
}

/**
 * Adds a duration as dayjs adds it: days and weeks rounded to whole days, months and years to
 * whole months on the same day (or the month's last), the rest exactly.
 */
export function addDuration(at: number, value: number, unit: string): number {
	const ms: Record<string, number> = {
		ms: 1,
		s: 1000,
		m: 60_000,
		h: HOUR_MS
	};
	if (ms[unit]) return at + value * ms[unit];
	if (unit === 'd' || unit === 'w')
		return at + Math.round(value * (unit === 'w' ? 7 : 1)) * DAY_MS;
	const months = Math.trunc(value) * (unit === 'y' ? 12 : 1);
	const d = new Date(at);
	const day = d.getUTCDate();
	d.setUTCDate(1);
	d.setUTCMonth(d.getUTCMonth() + months);
	const last = new Date(
		Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
	).getUTCDate();
	d.setUTCDate(Math.min(day, last));
	return d.getTime();
}

/**
 * Lengthens a task by the days it would cover that the chart skips, as Mermaid does: each day after
 * its start up to its end that is skipped adds a day. Returns its new end and where its bar ends,
 * short of skipped days at its end; undefined when every day is skipped.
 */
function skipDays(
	start: number,
	end: number,
	ex: Exclusions
): { end: number; drawnEnd: number } | undefined {
	let drawnEnd = end;
	let skipped = false;
	for (let at = start + DAY_MS, n = 0; at <= end; at += DAY_MS, n++) {
		if (n > 10_000) return undefined;
		if (!skipped) drawnEnd = end;
		skipped = isExcluded(ex, at);
		if (skipped) end += DAY_MS;
	}
	return { end, drawnEnd };
}

interface RawTask {
	name: string;
	id: string;
	section: number;
	tags: Set<Tag>;
	/** Holds the task before it, which it starts after when it names no start. */
	previous?: RawTask;
	startText?: string;
	endText: string;
	start?: number;
	end?: number;
	drawnEnd?: number;
}

/** Returns the Gantt chart `source` holds, or undefined when it isn't one this reads whole. */
export function parseGantt(source: string): Gantt | undefined {
	const read = sourceLines(source, /^gantt$/);
	if (!read) return undefined;
	let title = '';
	let dateFormat = 'YYYY-MM-DD';
	let axisFormat: string | undefined;
	let tickInterval: Gantt['tickInterval'];
	let weekday = 0;
	let weekend: 5 | 6 = 6;
	let topAxis = false;
	let todayMarker = true;
	let inclusive = false;
	const excludes: string[] = [];
	const includes: string[] = [];
	const sections: string[] = [];
	const raw: RawTask[] = [];
	let counter = 0;
	let m: RegExpExecArray | null;
	for (const line of read.lines) {
		const titled = titleOf(line);
		if (titled !== undefined) title = mermaidText(titled, { quotes: false });
		else if ((m = /^dateFormat\s+(.+)$/.exec(line))) dateFormat = m[1].trim();
		else if ((m = /^axisFormat\s+(.+)$/.exec(line))) {
			axisFormat = m[1].trim();
			if (!AXIS_FORMAT.test(axisFormat)) return undefined;
		} else if ((m = /^tickInterval\s+(.+)$/.exec(line))) {
			const step = TICK_INTERVAL.exec(m[1].trim());
			if (!step) return undefined;
			tickInterval = { every: Number(step[1]), unit: step[2] as TickUnit };
		} else if ((m = /^(excludes|includes)\s+(.+)$/.exec(line)))
			(m[1] === 'excludes' ? excludes : includes).push(
				...m[2]
					.trim()
					.toLowerCase()
					.split(/[\s,]+/)
			);
		else if ((m = /^weekday\s+(\w+)$/.exec(line))) {
			weekday = WEEKDAYS.indexOf(m[1]);
			if (weekday < 0) return undefined;
		} else if ((m = /^weekend\s+(friday|saturday)$/.exec(line)))
			weekend = m[1] === 'friday' ? 5 : 6;
		// The marker's own CSS (`todayMarker stroke-width:5px`) is styling: left out, the line kept.
		else if ((m = /^todayMarker\s+(.+)$/.exec(line)))
			todayMarker = m[1].trim() !== 'off';
		else if (line === 'inclusiveEndDates') inclusive = true;
		else if (line === 'topAxis') topAxis = true;
		else if ((m = /^section\s+(.+)$/.exec(line)))
			sections.push(mermaidText(m[1], { quotes: false }).replace(/\n/g, ' '));
		// Links and callbacks: the drawing opens nothing.
		else if (/^click\s+\S+/.test(line)) continue;
		else if ((m = /^([^:]+):([^#;]+)$/.exec(line))) {
			const data = m[2].split(',').map((d) => d.trim());
			const tags = new Set<Tag>();
			while (data.length > 1 && (TAGS as readonly string[]).includes(data[0]))
				tags.add(data.shift() as Tag);
			if (data.length > 3 || data.some((d) => !d)) return undefined;
			if (!sections.length) sections.push('');
			raw.push({
				name: mermaidText(m[1], { quotes: false }).replace(/\n/g, ' '),
				id: data.length === 3 ? data[0] : `task${++counter}`,
				section: sections.length - 1,
				tags,
				previous: raw.at(-1),
				startText: data.length > 1 ? data.at(-2) : undefined,
				endText: data.at(-1)!
			});
		} else return undefined;
	}
	const reader = dateReader(dateFormat);
	if (!reader || !raw.length) return undefined;
	const readDay = (s: string) => {
		const at = reader.read(s) ?? dateReader('YYYY-MM-DD')!.read(s);
		return at === undefined ? undefined : dayOf(at);
	};
	let exclusions: Exclusions | undefined;
	if (excludes.length) {
		exclusions = { weekdays: [], dates: [], included: [] };
		for (const e of excludes) {
			const day = WEEKDAYS.indexOf(e);
			const date = readDay(e);
			if (e === 'weekends') exclusions.weekend = weekend;
			else if (day >= 0) exclusions.weekdays.push(day);
			else if (date) exclusions.dates.push(date);
			else return undefined;
		}
		for (const i of includes) {
			const date = readDay(i);
			if (!date) return undefined;
			exclusions.included.push(date);
		}
	}
	if (!resolve(raw, reader.read, inclusive, exclusions)) return undefined;
	const tasks: GanttTask[] = [];
	const markers: GanttMarker[] = [];
	for (const r of raw) {
		if (r.tags.has('vert')) markers.push({ name: r.name, at: r.start! });
		else
			tasks.push({
				name: r.name,
				section: r.section,
				start: r.start!,
				end: r.end!,
				drawnEnd: r.drawnEnd!,
				done: r.tags.has('done'),
				active: r.tags.has('active'),
				crit: r.tags.has('crit'),
				milestone: r.tags.has('milestone')
			});
	}
	if (!tasks.length) return undefined;
	return {
		title,
		sections,
		tasks,
		markers,
		axisFormat: axisFormat ?? (reader.dateless ? '%H:%M' : '%Y-%m-%d'),
		tickInterval,
		weekday,
		topAxis,
		todayMarker,
		dateless: reader.dateless,
		exclusions
	};
}

/**
 * Works out each task's start and end, those that wait on others (`after`, `until`, the task before)
 * once those are known, in as many rounds as it takes. Returns false when one can't be known: a date
 * or duration it can't read, a task named that isn't there, or tasks that wait on each other.
 */
function resolve(
	raw: RawTask[],
	readDate: DateReader,
	inclusive: boolean,
	exclusions: Exclusions | undefined
): boolean {
	const byId = new Map(raw.map((r) => [r.id, r]));
	/** Finds the tasks a list of ids names: undefined while one isn't known yet, [] when none is there. */
	const named = (ids: string, known: (r: RawTask) => number | undefined) => {
		const found = ids
			.split(/\s+/)
			.map((id) => byId.get(id))
			.filter((r) => r !== undefined);
		return found.some((r) => known(r) === undefined)
			? undefined
			: found.map((r) => known(r)!);
	};
	for (let round = 0; round <= raw.length; round++) {
		let open = 0;
		for (const r of raw) {
			if (r.end !== undefined) continue;
			if (r.start === undefined) {
				const start = startOf(r, named, readDate);
				if (start === null) return false;
				r.start = start;
			}
			if (r.start === undefined) {
				open++;
				continue;
			}
			const end = endOf(r, r.start, named, readDate, inclusive);
			if (end === null) return false;
			if (end === undefined) {
				open++;
				continue;
			}
			r.end = r.drawnEnd = end.at;
			if (exclusions && !end.fixed) {
				const skipped = skipDays(r.start, end.at, exclusions);
				if (!skipped) return false;
				r.end = skipped.end;
				r.drawnEnd = skipped.drawnEnd;
			}
		}
		if (!open) return true;
	}
	return false;
}

type Named = (
	ids: string,
	known: (r: RawTask) => number | undefined
) => number[] | undefined;

/** Returns a task's start; undefined while it waits on another, null when it can't be read. */
function startOf(
	r: RawTask,
	named: Named,
	readDate: DateReader
): number | undefined | null {
	if (r.startText === undefined) return r.previous ? r.previous.end : null;
	const after = /^after\s+(.+)$/.exec(r.startText);
	if (!after) return readDate(r.startText) ?? null;
	if (!IDS.test(after[1])) return null;
	const ends = named(after[1], (t) => t.end);
	if (!ends) return undefined;
	return ends.length ? Math.max(...ends) : null;
}

/** Returns a task's end, and whether the code fixed it; undefined while it waits, null when unreadable. */
function endOf(
	r: RawTask,
	start: number,
	named: Named,
	readDate: DateReader,
	inclusive: boolean
): { at: number; fixed: boolean } | undefined | null {
	const until = /^until\s+(.+)$/.exec(r.endText);
	if (until) {
		if (!IDS.test(until[1])) return null;
		const starts = named(until[1], (t) => t.start);
		if (!starts) return undefined;
		return starts.length ? { at: Math.min(...starts), fixed: true } : null;
	}
	const date = readDate(r.endText);
	if (date !== undefined)
		return { at: inclusive ? date + DAY_MS : date, fixed: true };
	const d = DURATION.exec(r.endText);
	if (!d) return null;
	return { at: addDuration(start, Number(d[1]), d[2]), fixed: false };
}
