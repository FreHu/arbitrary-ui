// Writes a time of day the reader typed with a date into the cell, in the cell's own spelling: they typed it on
// the clock the page shows, and the cell may hold another zone's: its own, or its column's `sourceZone`. What the
// spelling has no room for (a time where it holds a day alone, seconds where it ends at minutes) isn't dropped:
// there is then nothing to write.
import { DAY_MS as DAY, MINUTE_MS as MINUTE } from './time-units';
import { momentsAt, writeMoment } from './wall-time';
import type { TypedTime } from './typed-date';
import { dayAfter } from './written-as';

/** Describes the clock a cell's time shows on. */
export interface Clock {
	/** Holds the time the cell shows, in ms on that clock read in UTC (shownTimes). */
	wall: number;
	/** Names the zone moments show in; unset, the reader's. */
	timeZone?: string;
	/** Names the zone the column's times without one are written in (its `sourceZone` option); unset, they show as written. */
	sourceZone: string | undefined;
	/**
	 * Set where an empty cell takes this one's spelling and not its time: seconds nobody typed are zero.
	 * `dayAlone` says whether a day typed without a time is enough, as in a column of days.
	 */
	filling?: { dayAlone: boolean };
}

/** Matches the time a cell holds after its day: its parts, and the zone or the half of the day after it. */
const CELL_TIME =
	/^(.*?\d)([T ]|, ?)(\d{1,2}):(\d{2})(?:(:)(\d{2})(?:([.,])(\d+))?)?(?:(\s?)(Z|[+-]\d{2}(?::?\d{2})?)|(\s?)([AP]M))?$/i;

/** Tells how many minutes a zone as written (`Z`, `+02:00`) is ahead of UTC. */
function offsetOf(zone: string): number {
	const m = /^([+-])(\d{2}):?(\d{2})?$/.exec(zone);
	return m
		? (Number(m[2]) * 60 + Number(m[3] ?? 0)) * (m[1] === '-' ? -1 : 1)
		: 0;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Writes day `day` (`yyyy-mm-dd`) at `time` as `was` is written; `writeDay` writes a day so, whatever else the cell
 * holds kept. Undefined where the cell's spelling can't hold it exactly.
 */
export function timeWrittenAs(
	was: string | number,
	day: string,
	time: TypedTime,
	clock: Clock,
	writeDay: (day: string) => string | undefined
): string | undefined {
	const { hour, minute, offset } = time;
	if (hour > 23 || minute > 59 || (time.second ?? 0) > 59) return undefined;
	const cell = typeof was === 'string' ? CELL_TIME.exec(was) : undefined;
	const midnight =
		!hour
		&& !minute
		&& !time.second
		&& !Number(time.fraction)
		&& offset === undefined;
	// A day alone: midnight says no more than it.
	if (typeof was === 'string' && !cell)
		return midnight && !/\d:\d/.test(was) ? writeDay(day) : undefined;
	const { second, fraction } = secondsOf(
		time,
		clock,
		cell ? (cell[8] ?? '') : undefined
	);
	const typed = Date.parse(day) + (hour * 60 + minute) * MINUTE + second * 1000;
	const zone = cell?.[10];
	const zoned = typeof was === 'number' || zone !== undefined;
	const { timeZone, sourceZone } = clock;
	if (!zoned && sourceZone === undefined)
		// A zone typed where the cell has none would be lost.
		return cell && offset === undefined
			? cellAt(cell, typed, fraction, writeDay)
			: undefined;
	const moments =
		offset === undefined
			? momentsAt(typed, timeZone)
			: [typed - offset * MINUTE];
	if (typeof was === 'number')
		return moments.length
			? epochAt(was, moments[0], fraction, writeDay)
			: undefined;
	// Of an hour the page's clock shows twice, the cell may hold the second alone.
	const [at] = moments.flatMap(
		(ms) =>
			(zone === undefined
				? writeMoment(ms, sourceZone!)
				: ms + offsetOf(zone) * MINUTE) ?? []
	);
	return cell && at !== undefined
		? cellAt(cell, at, fraction, writeDay)
		: undefined;
}

/** Gives the seconds to write: those typed, else the cell's own where the time typed is the one it shows. */
function secondsOf(
	{ hour, minute, second, fraction }: TypedTime,
	clock: Clock,
	cellFraction?: string
) {
	if (second !== undefined || clock.filling)
		return { second: second ?? 0, fraction };
	const minutes = Math.floor(clock.wall / MINUTE);
	const same =
		minutes - Math.floor(clock.wall / DAY) * 1440 === hour * 60 + minute;
	return same
		? {
				second: Math.floor((clock.wall - minutes * MINUTE) / 1000),
				fraction:
					cellFraction
					?? String(clock.wall - Math.floor(clock.wall / 1000) * 1000).padStart(
						3,
						'0'
					)
			}
		: { second: 0, fraction };
}

/** Writes the time `at`, read in UTC, over the one of a cell matched by CELL_TIME. */
function cellAt(
	cell: RegExpExecArray,
	at: number,
	fraction: string,
	writeDay: (day: string) => string | undefined
): string | undefined {
	const [, , gap, h, , colon, , point, digits = '', space = '', zone = ''] =
		cell;
	const [, , , , , , , , , , , halfGap = '', half] = cell;
	const d = new Date(at);
	const kept = fraction.replace(/0+$/, '');
	if (!colon && (d.getUTCSeconds() || kept)) return undefined;
	if (kept.length > digits.length) return undefined;
	const whole = writeDay(isoDay(at));
	const day = whole && CELL_TIME.exec(whole)?.[1];
	if (!day) return undefined;
	const hour = d.getUTCHours();
	const shownHour = half ? hour % 12 || 12 : hour;
	const two = (n: number) => String(n).padStart(2, '0');
	const padded =
		h.startsWith('0') || !half ? two(shownHour) : String(shownHour);
	const word = hour < 12 ? 'AM' : 'PM';
	return [
		day,
		gap,
		// `9:05` alone shows that the file pads no hour.
		h.length === 1 ? String(shownHour) : padded,
		`:${two(d.getUTCMinutes())}`,
		colon ? `:${two(d.getUTCSeconds())}` : '',
		point ? point + kept.padEnd(digits.length, '0') : '',
		space + zone,
		half && halfGap + (half === half.toLowerCase() ? word.toLowerCase() : word)
	].join('');
}

/** Writes the moment `at` in the seconds or milliseconds a cell counts in. */
function epochAt(
	was: number,
	at: number,
	fraction: string,
	writeDay: (day: string) => string | undefined
): string | undefined {
	const kept = fraction.replace(/0+$/, '');
	// A day on, the cell's number grows by the units it counts in.
	const [one, next] = [0, 1].map((n) =>
		Number(writeDay(dayAfter(isoDay(at), n)))
	);
	const seconds = next - one === DAY / 1000;
	if (kept.length > (seconds ? 0 : 3)) return undefined;
	return String(seconds ? at / 1000 : at + Number(kept.padEnd(3, '0')));
}
