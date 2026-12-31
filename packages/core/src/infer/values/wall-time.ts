// Reads the clock on the wall in a time zone: which day and hour a moment falls on there.
import { dateFormat } from '../../i18n/intl';
import { DAY_MS, MINUTE_MS } from './time-units';

/** Names the zone the browser runs in: its dates' own getters read the calendar there. */
const LOCAL_ZONE = new Intl.DateTimeFormat().resolvedOptions().timeZone;
const UTC_ZONES = new Set(['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT']);

/** Holds the furthest a JavaScript Date reaches from 1970, in ms either way. */
const DATE_RANGE_MS = 8.64e15;

/** Builds midnight UTC of a calendar day; Date.UTC reads years 0–99 as 1900–1999. */
export const utcDay = (year: number, month: number, day: number): number =>
	new Date(0).setUTCFullYear(year, month - 1, day);

/** Asks the browser how far a zone's clock is ahead of UTC at a moment, in ms. */
function offsetAt(ms: number, timeZone: string): number {
	if (timeZone === LOCAL_ZONE)
		return -new Date(ms).getTimezoneOffset() * MINUTE_MS;
	const p = Object.fromEntries(
		dateFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			era: 'short',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric'
		})
			.formatToParts(ms)
			.map((x) => [x.type, x.value])
	);
	// 1 BC is the year 0.
	const year = p.era.startsWith('B') ? 1 - Number(p.year) : Number(p.year);
	const wall =
		utcDay(year, Number(p.month), Number(p.day))
		+ ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000;
	// The day before the first a Date can hold reads as none.
	return Number.isNaN(wall) ? 0 : wall - Math.floor(ms / 1000) * 1000;
}

/**
 * Remembers each zone's offset by day of UTC, NaN for a day it changes in: asking Intl about each
 * moment takes seconds for a column of a million.
 */
const offsets = new Map<string, Map<number, number>>();

/** Returns how far a zone's clock is ahead of UTC at a moment, in ms. */
function offsetIn(ms: number, timeZone: string): number {
	let byDay = offsets.get(timeZone);
	if (!byDay) offsets.set(timeZone, (byDay = new Map()));
	const day = Math.floor(ms / DAY_MS);
	let known = byDay.get(day);
	if (known === undefined) {
		const from = day * DAY_MS;
		const to = from + DAY_MS;
		known = NaN;
		if (from >= -DATE_RANGE_MS && to <= DATE_RANGE_MS) {
			const start = offsetAt(from, timeZone);
			if (start === offsetAt(to, timeZone)) known = start;
		}
		byDay.set(day, known);
	}
	return Number.isNaN(known) ? offsetAt(ms, timeZone) : known;
}

/**
 * Reads the clock where the reader is (or in `timeZone`) at a moment, as milliseconds since 1970 read
 * in UTC: 9:30 on Nov 24 there is `2026-11-24T09:30Z`. Counting in it, a bar of an hour holds that
 * hour on the wall, and a day starts at every multiple of DAY_MS.
 */
export function wallTime(ms: number, timeZone = LOCAL_ZONE): number {
	if (UTC_ZONES.has(timeZone)) return ms;
	const ahead = offsetIn(ms, timeZone);
	// The first and last day a Date can hold have no room for an offset.
	return Math.min(Math.max(ms + ahead, -DATE_RANGE_MS), DATE_RANGE_MS);
}

/** Gives the moments `wall` may be on the clock in `timeZone`: by its offset the day before, and the day after. */
const momentsNear = (wall: number, timeZone?: string) =>
	[wall - DAY_MS, wall + DAY_MS].map(
		(near) => wall - (wallTime(near, timeZone) - near)
	);

/**
 * Lists the moments the clock in `timeZone` (unset, the reader's) shows `wall`, as wallTime gives it, earliest first:
 * two where the clock goes back over it, none for an hour it skips as summer time starts.
 */
export function momentsAt(wall: number, timeZone?: string): number[] {
	const [before, after] = momentsNear(wall, timeZone);
	const shows = (ms: number) => wallTime(ms, timeZone) === wall;
	if (before === after) return shows(before) ? [before] : [];
	return [Math.min(before, after), Math.max(before, after)].filter(shows);
}

/**
 * Reads `wall`, a time a file writes on the clock in `timeZone`, as the moment it names. As iCalendar has it
 * (RFC 5545, 3.3.5): the first of two where the clock goes back over it, and an hour the clock skips by the offset
 * before the change, 2:30 as 3:30.
 */
export const readMoment = (wall: number, timeZone: string): number =>
	momentsAt(wall, timeZone)[0] ?? momentsNear(wall, timeZone)[0];

/**
 * Writes a moment as a time on the clock in `timeZone` which readMoment reads back as it; undefined for the second time
 * the clock shows an hour, which reads as the first.
 */
export function writeMoment(ms: number, timeZone: string): number | undefined {
	const wall = wallTime(ms, timeZone);
	return readMoment(wall, timeZone) === ms ? wall : undefined;
}
