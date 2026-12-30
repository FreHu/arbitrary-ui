// Reads the unit a field beside a number states for it, row by row: `value: 4, unit: "ms"`, `weight: 72.5, weightUnit:
// "kg"`. A figure over such a column brings the units with an exact ratio to one (4 ms and 2 s are 2,004 ms), and has one
// for each of the others, as money has for each currency.
import { unitLabel } from './units';
import type { FieldOptions } from '../aui';
import type { FormatUnit } from '../aui-options';
import { isEmpty } from '../guards';
import { keyWords, wordsOf } from '../keys';
import type { Row } from '../shape';
import { columnUnit } from './column-unit';
import { unitWord } from './heading-unit';
import { currencyIn } from './money';
import {
	meetingUnit,
	unitConverter,
	unitKind,
	type Converter
} from './unit-table';

/** Describes the unit a row's number counts in, as the figures over its column count it. */
export interface UnitBeside {
	/** Names the unit the figures count in: `ms` for a row in seconds too, where another is in milliseconds. */
	unit: string;
	/** Turns the row's number into that unit. */
	convert: Converter;
	/** Turns a number in that unit into the row's own. */
	back: Converter;
	/** Gives the options that write a figure in the unit, from the column's own. */
	options: (own: FieldOptions | undefined) => FieldOptions;
	/** Holds what to write after the figure, for a unit no option knows: `tbsp`. */
	label?: string;
}

/** Gives the unit a row states for a column's number; undefined for a row that states none. */
export interface UnitReader {
	(cells: Record<string, unknown>): UnitBeside | undefined;
	/** Holds the unit every number of the column counts in, once brought to it; undefined where they need several. */
	all?: UnitBeside;
	/** Names the field the units are read from. */
	field?: string;
}

/** Lists what a field that states the unit of its record is called, as its words joined. */
const UNIT_FIELDS = new Set([
	'unit',
	'units',
	'uom',
	'unit code',
	'unit of measure',
	'unit of measurement',
	'measurement unit'
]);

/** Lists the last words of the fields a record's `unit` is about. A price beside it is one per unit. */
const MEASURED = new Set([
	...['value', 'amount', 'quantity', 'qty', 'measurement', 'reading', 'result'],
	...['average', 'avg', 'mean', 'median', 'sum', 'min', 'minimum', 'max'],
	...['maximum', 'p50', 'p90', 'p95', 'p99'],
	...['duration', 'time', 'latency', 'elapsed', 'weight', 'mass', 'length'],
	...['height', 'width', 'distance', 'temperature', 'temp', 'volume'],
	...['speed', 'pressure', 'concentration', 'dose', 'dosage']
]);

/** Lists the units that are kept apart and written as the file has them: no option formats them, and MB may be 1000 or 1024. */
const LABELS = new Set([
	...['B', 'KB', 'kB', 'MB', 'GB', 'TB', 'PB', 'KiB', 'MiB', 'GiB', 'TiB'],
	'gal',
	...['cup', 'cups', 'tbsp', 'tsp', 'pcs', 'pc'],
	...['W', 'kW', 'MW', 'Wh', 'kWh', 'MWh', 'V', 'mV', 'A', 'mA'],
	...['J', 'kJ', 'kcal', 'Pa', 'hPa', 'kPa', 'bar', 'psi', 'mmHg', 'mm[Hg]'],
	...['mmol/L', 'mg/dL', 'g/L', 'g/dL', 'bpm', 'rpm', 'bps', 'bp']
]);

/** Matches what a unit field says of a plain number: CloudWatch's `Count` and `None`. */
const NO_UNIT = /^(?:counts?|none|number|n\/a|-)$/i;

/** Holds the units `sourceUnit` can name. Their list is in aui-options.ts, which can't be imported here: it reads this file's readers. */
const SOURCES: Record<FormatUnit, true> = {
	us: true,
	ms: true,
	s: true,
	min: true,
	h: true,
	fraction: true,
	percent: true,
	bps: true,
	kbps: true,
	Mbps: true,
	bp: true
};
const isSourceUnit = (unit: string): unit is FormatUnit =>
	Object.hasOwn(SOURCES, unit);

/** Holds how many rows are looked at for the field that states the unit. */
const LOOKED_AT = 50;

/** Finds the field that states the unit of column `column`: `weightUnit` beside `weight`, else the record's `unit`. */
function unitField(
	rows: readonly Row[],
	column: string,
	words: readonly string[]
): string | undefined {
	const names = new Set(
		rows.slice(0, LOOKED_AT).flatMap((r) => Object.keys(r.cells))
	);
	const own = words.join(' ');
	let ofRecord: string | undefined;
	for (const name of names) {
		if (name === column) continue;
		const said = keyWords(name).join(' ');
		if (UNIT_FIELDS.has(said)) ofRecord ??= name;
		else if (own && said.startsWith(`${own} `))
			if (UNIT_FIELDS.has(said.slice(own.length + 1))) return name;
	}
	return MEASURED.has(words.at(-1) ?? '') ? ofRecord : undefined;
}

/** Holds a unit as its cell states it, before the column's others say what it is brought to. */
type Stated = Pick<UnitBeside, 'unit' | 'label' | 'options'>;

function statedBy(text: string): Stated {
	const word = unitWord(text);
	const as = (name: string) => (own: FieldOptions | undefined) => ({
		...own,
		format: undefined,
		as: name
	});
	if (word === undefined)
		return { unit: text, label: text, options: as('figure') };
	const name = `figure_${word}`;
	const unit = columnUnit(name, undefined)?.unit ?? word;
	if (!isSourceUnit(unit)) return { unit, options: as(name) };
	const kind = unitKind(unit);
	let format: FieldOptions['format'];
	if (kind === 'time') format = 'duration';
	else if (kind === 'percent') format = 'percent';
	return { unit, options: (own) => ({ ...own, format, sourceUnit: unit }) };
}

/**
 * Gives what reads the unit of a column's numbers from the field beside them. Undefined where no field states any that is
 * known (`unit: "Sales"` is a department), or where the column's name or options state one for all of it.
 */
export function unitsBeside(
	rows: readonly Row[],
	column: string,
	options: FieldOptions | undefined
): UnitReader | undefined {
	const { format, sourceUnit, currency } = options ?? {};
	if (sourceUnit || currency) return undefined;
	if (format && format !== 'number' && format !== 'duration') return undefined;
	const words = wordsOf(column, options);
	if (columnUnit(column, options)) return undefined;
	const field = unitField(rows, column, words);
	if (field === undefined) return undefined;
	const stated = new Map<string, Stated>();
	let known = false;
	for (const { cells } of rows) {
		const v = cells[field];
		if (typeof v !== 'string' || isEmpty(cells[column])) continue;
		const text = v.trim();
		if (!text || stated.has(text) || NO_UNIT.test(text)) continue;
		known ||= unitWord(text) !== undefined || LABELS.has(text);
		stated.set(text, statedBy(text));
	}
	if (!known) return undefined;
	const units = new Map<string, UnitBeside>();
	for (const [text, own] of stated) {
		const kind = unitKind(own.unit);
		// As a formula's sum counts (meetingUnit), of all the column's units of its kind: whichever rows a figure is over.
		const alike = [...stated.values()].filter((s) => unitKind(s.unit) === kind);
		const met = kind && meetingUnit(alike.map((s) => s.unit));
		const to = alike.find((s) => s.unit === met) ?? own;
		const between = (from: string, into: string): Converter =>
			(from === into ? undefined : unitConverter(from, into)) ?? ((n) => n);
		units.set(text, {
			...to,
			convert: between(own.unit, to.unit),
			back: between(to.unit, own.unit)
		});
	}
	const read: UnitReader = (cells) => {
		const v = cells[field];
		return typeof v !== 'string' || currencyIn(column, cells, options)
			? undefined
			: units.get(v.trim());
	};
	read.field = field;
	const parts = new Map<string | undefined, UnitBeside | undefined>();
	for (const { cells } of rows) {
		if (isEmpty(cells[column])) continue;
		const unit = read(cells);
		parts.set(unit?.unit, unit);
		if (parts.size > 1) return read;
	}
	read.all = [...parts.values()][0];
	return read;
}

/** Names a unit as a reader writes it, `kg`; empty for none. */
export const unitName = (unit: UnitBeside | undefined): string =>
	unit ? (unit.label ?? unitLabel(unit.unit)) : '';

/** Splits rows by the unit their column's figures count in, in the order they come; rows that state none last. */
export function byUnit(
	rows: Row[],
	column: string,
	units: UnitReader
): { unit: UnitBeside | undefined; rows: Row[] }[] {
	const parts = new Map<
		string,
		{ unit: UnitBeside | undefined; rows: Row[] }
	>();
	for (const r of rows) {
		if (isEmpty(r.cells[column])) continue;
		const unit = units(r.cells);
		const key = unit?.unit ?? '';
		const part = parts.get(key);
		if (part) part.rows.push(r);
		else parts.set(key, { unit, rows: [r] });
	}
	return [...parts.values()].sort((a, b) => Number(!a.unit) - Number(!b.unit));
}
