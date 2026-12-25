// Reads a number the reader typed with what the page shows beside such a number: its unit, its percent sign, its
// currency (`5 s` over 3000 shown as `3 s`, `90%`, `€1,300`), as the number the file holds.
import type { FieldOptions } from '../aui';
import { formatValue, type FormatOptions } from '../values';
import { columnUnit } from './column-unit';
import { certain, writtenNumber } from './multiplier';
import { readTypedNumber } from './typed-edit';
import { unitConverter } from './unit-table';

/** Holds the units of time as the page writes them, and as people type them. */
const TIME: Record<string, string> = {
	ns: 'ns',
	µs: 'us',
	μs: 'us',
	us: 'us',
	ms: 'ms',
	s: 's',
	sec: 's',
	min: 'min',
	h: 'h',
	d: 'd'
};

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
 * or none, or where the file's number for it isn't known for certain.
 */
export function readTypedQuantity(
	typed: string,
	{ key, value, parent, format, options }: ShownNumber
): number | undefined {
	const { locale } = format;
	const text = typed.trim();
	const shown = formatValue(key, value, parent, format, options);
	const toWrite = (n: number) => writtenNumber(certain(n), options);
	if (shown.kind === 'duration') {
		const total = milliseconds(text, locale);
		const to = unitConverter('ms', columnUnit(key ?? '', options)?.unit ?? '');
		return total === undefined || !to ? undefined : toWrite(to(total));
	}
	const [, before, digits, after] = AROUND.exec(text) ?? [];
	const n = digits === undefined ? undefined : readTypedNumber(digits, locale);
	if (n === undefined) return undefined;
	const unit = (before + after).trim();
	if (shown.scale)
		return unit === '%'
			? toWrite(shown.scale === 'fraction' ? n / 100 : n)
			: undefined;
	if (shown.kind === 'bytes') {
		const power = SIZES.indexOf(unit.toLowerCase());
		return power < 0 ? undefined : toWrite(n * 1000 ** power);
	}
	const [, left, shownDigits, right] = AROUND.exec(shown.text.trim()) ?? [];
	// Shown on another scale than it is written on, the number typed may be on either.
	const same =
		shownDigits !== undefined
		&& (left + right).trim() === unit
		&& Math.abs((readTypedNumber(shownDigits, locale) ?? NaN) - value) < 1;
	return same ? n : undefined;
}

/** Reads a span written with its units, one after another (`1 h 30 min`), in milliseconds. */
function milliseconds(text: string, locale: string | undefined) {
	const minus = /^[-−]/.test(text);
	const rest = text.replace(/^[-−]\s*/, '');
	let total = 0;
	const left = rest.replace(
		/(\d(?:[\d\s.,'’]*\d)?)\s*([a-zµμ]+)\.?\s*/giu,
		(_, digits: string, unit: string) => {
			const to = unitConverter(TIME[unit.toLowerCase()] ?? '', 'ms');
			const n = readTypedNumber(digits, locale);
			total += to && n !== undefined ? to(n) : NaN;
			return '';
		}
	);
	if (left || !rest || Number.isNaN(total)) return undefined;
	return minus ? -total : total;
}
