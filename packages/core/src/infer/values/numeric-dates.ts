// Reads dates written as digits, in the order a spreadsheet's locale writes them: `15.03.2024`,
// `15. 3. 2024`, `15/03/2024 14:30`, `15-03-2024`, `3/15/2024`. A cell alone can't say which part
// is the month in `03/04/2024`, so a column reads only when one order fits every cell, as
// localNumbers does for `1,234`. Dots are day first wherever they are used. A column with AM or PM that
// fits both orders reads month first, as the United States writes both.
import { twoDigits } from '../guards';

/** Matches a time of day, AM or PM after it or not; a no-break space may stand before those. */
const CLOCK = '(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s?([ap]m|[ap]\\.m\\.))?';
const TIME = `(?:(?:[ T]+|, ?)${CLOCK})?`;
const TIME_ALONE = new RegExp(`^${CLOCK}$`, 'i');
const DOTTED = new RegExp(
	`^(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})${TIME}$`,
	'i'
);
const SLASHED = new RegExp(
	`^(\\d{1,2})([/-])(\\d{1,2})\\2(\\d{4})${TIME}$`,
	'i'
);

/** Holds a time's hour, minute and second as text; no second, none written. */
type Time = [string, string, string | undefined];

/**
 * Reads what CLOCK matched, its four groups from `i` on, on the 24-hour clock. Undefined for an hour the
 * 12-hour clock lacks beside AM or PM (`13:00 PM`).
 */
function timeIn(m: RegExpExecArray, i: number): Time | undefined {
	const [hour, minute, second, half] = m.slice(i, i + 4) as [
		string,
		string,
		string | undefined,
		string | undefined
	];
	if (!half) return [hour, minute, second];
	const h = Number(hour);
	if (h < 1 || h > 12) return undefined;
	const afternoon = /^p/i.test(half) ? 12 : 0;
	return [twoDigits((h % 12) + afternoon), minute, second];
}

/** Holds the date .NET writes where none was set (`1/1/0001 12:00:00 AM`, `DateTime.MinValue`), and how a JSON file has it. */
const UNSET = '0001-01-01T00:00:00';
const isUnset = ([y, m, d]: [number, number, number], time?: Time) =>
	y === 1
	&& m === 1
	&& d === 1
	&& (!time || time.every((n) => Number(n ?? 0) === 0));

/** Returns `2024-03-15` or `2024-03-15T14:30`, when the parts name a real day and time. */
export function isoOfParts(
	year: number,
	month: number,
	day: number,
	time?: [string, string, string | undefined]
): string | undefined {
	if (year < 1900 || year > 2099) return undefined;
	const at = new Date(Date.UTC(year, month - 1, day));
	if (at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day)
		return undefined;
	const date = `${year}-${twoDigits(month)}-${twoDigits(day)}`;
	if (!time) return date;
	const [h, min, s] = [Number(time[0]), Number(time[1]), Number(time[2] ?? 0)];
	if (h > 23 || min > 59 || s > 59) return undefined;
	return `${date}T${twoDigits(h)}:${twoDigits(min)}${time[2] ? `:${twoDigits(s)}` : ''}`;
}

type Order = 'dmy' | 'mdy';

/** Returns each cell's date for one order of day and month, or undefined at the first it can't be. */
function read(cells: string[], order: Order): string[] | undefined {
	const out: string[] = [];
	let separator: string | undefined;
	for (const cell of cells) {
		const dotted = DOTTED.exec(cell);
		const slashed = dotted ? null : SLASHED.exec(cell);
		let parts: [number, number, number];
		let time: Time | undefined;
		const clock = dotted ? 4 : 5;
		if (dotted) {
			if (order === 'mdy') return undefined;
			parts = [Number(dotted[3]), Number(dotted[2]), Number(dotted[1])];
			separator ??= '.';
			if (separator !== '.') return undefined;
		} else if (slashed) {
			const [a, b] = [Number(slashed[1]), Number(slashed[3])];
			parts = [
				Number(slashed[4]),
				order === 'dmy' ? b : a,
				order === 'dmy' ? a : b
			];
			separator ??= slashed[2];
			if (separator !== slashed[2]) return undefined;
		} else return undefined;
		const m = (dotted ?? slashed)!;
		if (m[clock]) {
			time = timeIn(m, clock);
			if (!time) return undefined;
		}
		const date = isUnset(parts, time) ? UNSET : isoOfParts(...parts, time);
		if (!date) return undefined;
		out.push(date);
	}
	return out;
}

/** Reads a column of times with AM or PM and no day (`1:05 PM`) on the 24-hour clock, `13:05`, which sorts as it reads. */
function clockTimes(cells: string[]): string[] | undefined {
	const out: string[] = [];
	for (const cell of cells) {
		const m = TIME_ALONE.exec(cell);
		const time = m?.[4] ? timeIn(m, 1) : undefined;
		if (!time || Number(time[1]) > 59 || Number(time[2] ?? 0) > 59)
			return undefined;
		out.push(time.filter((n) => n !== undefined).join(':'));
	}
	return out;
}

const HALF_DAY = /[ap](?:m|\.m\.)$/i;

/**
 * Turns a column's cells into ISO dates, when every cell is a date written as digits and one order of day
 * and month fits them all: dotted ones are day first; slashed or dashed ones read by the order
 * the cells prove (`15/03/2024` is day first, `03/15/2024` month first). A column that
 * fits both (`03/04/2024` alone) reads month first where a cell has AM or PM, else stays text. Times
 * alone with AM or PM read on the 24-hour clock. Undefined for anything else, one cell in another
 * form included.
 */
export function numericDates(cells: string[]): string[] | undefined {
	if (cells.length === 0) return undefined;
	const dmy = read(cells, 'dmy');
	const mdy = read(cells, 'mdy');
	if (dmy && mdy) return cells.some((c) => HALF_DAY.test(c)) ? mdy : undefined;
	return dmy ?? mdy ?? clockTimes(cells);
}
