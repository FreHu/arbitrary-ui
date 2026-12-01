// Reads dates written as digits, in the order a spreadsheet's locale writes them: `15.03.2024`,
// `15. 3. 2024`, `15/03/2024 14:30`, `15-03-2024`, `3/15/2024`. A cell alone can't say which part
// is the month in `03/04/2024`, so a column reads only when one order fits every cell, as
// localNumbers does for `1,234`. Dots are day first wherever they are used.
import { twoDigits } from '../guards';

const TIME = '(?:[ T]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?)?';
const DOTTED = new RegExp(
	`^(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})${TIME}$`
);
const SLASHED = new RegExp(`^(\\d{1,2})([/-])(\\d{1,2})\\2(\\d{4})${TIME}$`);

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
		let time: [string, string, string | undefined] | undefined;
		if (dotted) {
			if (order === 'mdy') return undefined;
			parts = [Number(dotted[3]), Number(dotted[2]), Number(dotted[1])];
			if (dotted[4]) time = [dotted[4], dotted[5], dotted[6]];
			separator ??= '.';
			if (separator !== '.') return undefined;
		} else if (slashed) {
			const [a, b] = [Number(slashed[1]), Number(slashed[3])];
			parts = [
				Number(slashed[4]),
				order === 'dmy' ? b : a,
				order === 'dmy' ? a : b
			];
			if (slashed[5]) time = [slashed[5], slashed[6], slashed[7]];
			separator ??= slashed[2];
			if (separator !== slashed[2]) return undefined;
		} else return undefined;
		const date = isoOfParts(...parts, time);
		if (!date) return undefined;
		out.push(date);
	}
	return out;
}

/**
 * Turns a column's cells into ISO dates, when every cell is a date written as digits and one order of day
 * and month fits them all: dotted ones are day first; slashed or dashed ones read by the order
 * the cells prove (`15/03/2024` is day first, `03/15/2024` month first), and a column that
 * fits both (`03/04/2024` alone) stays text. Undefined for anything else, one cell in another
 * form included.
 */
export function numericDates(cells: string[]): string[] | undefined {
	if (cells.length === 0) return undefined;
	const dmy = read(cells, 'dmy');
	const mdy = read(cells, 'mdy');
	return dmy && mdy ? undefined : (dmy ?? mdy);
}
