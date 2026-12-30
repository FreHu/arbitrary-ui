// Reads a number the reader typed with what the page shows beside such a number: its unit, its percent sign, its
// currency (`5 s` over 3000 shown as `3 s`, `90%`, `€1,300`), as the number the file holds.
import type { FieldOptions } from '../aui';
import { formatValue, type FormatOptions } from '../values';
import { columnUnit } from './column-unit';
import { writtenSpan, writtenTimeUnit } from './durations';
import { certain, multiplierOf, numberInFile } from './multiplier';
import { readTypedDigits, readTypedNumber } from './typed-edit';
import { unitConverter } from './unit-table';
import { keptWhole } from './written-as';

/** Holds the sizes the page writes, which count in thousands. */
const SIZES = ['b', 'kb', 'mb', 'gb', 'tb', 'pb'];

/** Matches a number and what is written before and after it. */
const AROUND = /^([^\d+\-.,]*)([-+]?\d(?:[\d\s.,'’]*\d)?)([^\d]*)$/u;

/** Describes the value typed over, as the page shows it. */
export interface ShownNumber {
	key: string | undefined;
	value: number;
	parent?: unknown;
	format: FormatOptions;
	options?: FieldOptions;
}

/**
 * Gives the number to write for `typed`, a number with the unit `shown` shows with; undefined for one with another
 * or none, or where the file's number for it isn't known for certain. Its digits, where a double doesn't hold it.
 */
export function readTypedQuantity(
	typed: string,
	{ key, value, parent, format, options }: ShownNumber
): number | string | undefined {
	const { locale } = format;
	const text = typed.trim();
	const shown = formatValue(key, value, parent, format, options);
	/** Gives digits typed on the scale `10 ** by` of the file's, moved there as text: no digit is rounded. */
	const moved = (digits: string, by = 0) =>
		multiplierOf(options) === undefined
			? keptWhole(pointMoved(digits, by))
			: toWrite(Number(digits) * 10 ** by);
	/** Works a number out for the file; undefined past the digits that are certain. */
	const toWrite = (n: number) =>
		Math.abs(n) < 1e15 ? numberInFile(certain(n), options) : undefined;
	if (shown.kind === 'duration') {
		const unit = columnUnit(key ?? '', options)?.unit ?? '';
		const [, before, digits = '', after] = AROUND.exec(text) ?? [];
		const one = !before && readTypedDigits(digits, locale);
		if (one && writtenTimeUnit(after.trim()) === unit) return moved(one);
		const total = writtenSpan(text, (d) => readTypedNumber(d, locale));
		const to = unitConverter('ms', unit);
		return total === undefined || !to ? undefined : toWrite(to(total));
	}
	const [, before, digits, after] = AROUND.exec(text) ?? [];
	const n = digits === undefined ? undefined : readTypedDigits(digits, locale);
	if (n === undefined) return undefined;
	const unit = (before + after).trim();
	if (shown.scale)
		return unit === '%'
			? moved(n, shown.scale === 'fraction' ? -2 : 0)
			: undefined;
	if (shown.kind === 'bytes') {
		const power = SIZES.indexOf(unit.toLowerCase());
		return power < 0 ? undefined : moved(n, power * 3);
	}
	const [, left, shownDigits, right] = AROUND.exec(shown.text.trim()) ?? [];
	// Shown on another scale than it is written on, the number typed may be on either.
	const same =
		shownDigits !== undefined
		&& (left + right).trim() === unit
		&& Math.abs((readTypedNumber(shownDigits, locale) ?? NaN) - value) < 1;
	return same ? keptWhole(n) : undefined;
}

/** Moves the decimal point of `digits` by `by` places, to the right where that is more than none. */
function pointMoved(digits: string, by: number): string {
	const sign = /^[-+]?/.exec(digits)![0];
	const [whole, fraction = ''] = digits.slice(sign.length).split('.');
	const all = '0'.repeat(Math.max(0, -by)) + whole + fraction;
	const at = Math.max(0, -by) + whole.length + by;
	const long = all.padEnd(at, '0');
	return `${sign}${long.slice(0, at)}.${long.slice(at) || '0'}`;
}
