// The day and moment formulas are worked out for where it isn't the reader's now: an exported page's, whose
// data stays as it was.
import { dateFormat } from '../../i18n/intl';
import { MINUTE_MS } from '../values/time-units';
import { wallTime } from '../values/wall-time';

/** Holds the clock formulas run on, as JSON carries it. */
export interface FixedClock {
	/** Gives `today()`, as `yyyy-mm-dd`. */
	today: string;
	/** Gives `now()`, as an ISO date and time on the exporter's clock, with its offset from UTC. */
	now: string;
}

/** Writes an offset from UTC in minutes: `+01:00`. */
function offsetText(minutes: number): string {
	const two = (n: number) => String(n).padStart(2, '0');
	const size = Math.abs(minutes);
	return `${minutes < 0 ? '-' : '+'}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

/** Gives how far `timeZone`'s clock is ahead of UTC at a moment, in minutes; unset, this device's. */
const offsetIn = (ms: number, timeZone: string | undefined) =>
	Math.round((wallTime(ms, timeZone) - ms) / MINUTE_MS);

/** Fixes `now` as the formulas' clock, its day the one it is in `timeZone` (unset, the zone this runs in). */
export function fixedClock(now: Date, timeZone?: string): FixedClock {
	const offset = offsetIn(now.getTime(), timeZone);
	const wall = new Date(now.getTime() + offset * MINUTE_MS).toISOString();
	return {
		today: wall.slice(0, 10),
		now: wall.replace('Z', offsetText(offset))
	};
}

/**
 * Writes a fixed clock's day, or with `moment` its day and time, as its own clock had them: the day is always
 * the one `today()` gives. The time says its offset where the page's own zone (`timeZone`, else the reader's)
 * has another.
 */
export function clockText(
	clock: FixedClock,
	o: { moment: boolean; locale: string | undefined; timeZone?: string }
): string {
	const [wall, offset] = [clock.now.slice(0, -6), clock.now.slice(-6)];
	const format = dateFormat(o.locale, {
		timeZone: 'UTC',
		dateStyle: 'medium',
		...(o.moment && { timeStyle: 'short' })
	});
	const text = format.format(new Date(`${wall}Z`));
	if (!o.moment) return text;
	const here = offsetText(offsetIn(Date.parse(clock.now), o.timeZone));
	return here === offset ? text : `${text} UTC${offset}`;
}
