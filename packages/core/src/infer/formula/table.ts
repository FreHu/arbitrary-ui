// Works a table's `compute` option out: a column per formula, named by its key, in the option's
// order, each formula reading the table's columns and the computed ones before it. A formula that
// can't run adds no column; an item it fails for gets an empty cell; a field it reads that no column
// has gives nothing. Each is a problem to report, never a table that breaks. Its `check` option
// holds a formula per column the table has: what that column should hold (checkColumns).
import { DAY_MS } from '../values/time-units';
import { statedUnitId } from '../values/measures';
import type { UnitBeside, UnitReader } from '../values/unit-beside';
import { copyKeepingWritten } from '../values/written-digits';
import type { FieldOptions } from '../aui';
import { isEmpty, isFiniteNumber, NUMBER } from '../guards';
import { stringify } from '../json';
import { columnKey, type ColumnKey, type Row, type RowKey } from '../shape';
import {
	inSourceZone,
	isYear,
	mayWriteDate,
	toDate,
	type ReadDate
} from '../values/dates';
import { wordsOf } from '../keys';
import { ISO_DATE } from '../values/date-text';
import { unitConverter, unitKind, type Converter } from '../values/unit-table';
import { certain } from '../values/multiplier';
import { maskOne } from '../values/mask-one';
import { filledSample } from '../sample.svelte';
import { currencyIn, rowCurrency, statesCurrency } from '../values/money';
import {
	compileFormula,
	type AsOf,
	type CellReader,
	type CompileOptions,
	type Formula,
	type FormulaError
} from './compile';
import { HUNDREDTHS, scaleAt } from './by-hand';
import { compileLink } from './link';
import { childrenOf, parseFormula, type Node } from './syntax';
import { computeColumn, type ResultKind } from './run';
import { lookOf, planMeaning, type Meaning, type MeaningPlan } from './meaning';
import {
	amountsOf,
	scaleSaid,
	unitOptions,
	whole,
	type Amounts
} from './result';
import {
	planUnits,
	statedUnit,
	type Counted,
	type FormulaInputs,
	type LostUnit,
	type UnitPlan
} from './units';
import { fieldsIn, type Percents } from './paths';
import { shapeOf, shapeOfValues, type RecordShape, type Shape } from './shapes';
import { toStated } from '../shown-amounts';
import {
	columnType,
	fieldName,
	rowsBelow,
	type ColumnType
} from '../column-type';
import { compareDigits, isDigits } from '../text-order';
import { isUnread, mayWriteAmount } from '../values/numerals';
import {
	asData,
	asMoney,
	asPair,
	countOf,
	DateReading,
	Day,
	digitOrder,
	Duration,
	FormulaFault,
	isPercentText,
	Moment,
	Money,
	Reading,
	rememberGiven,
	same,
	typed
} from './values';
import { oneLine, shorten } from '../shorten';
import type { UnknownName } from '../closest-name';
import { itemsIn, unknownFields } from './fields-read';
import { setOwn } from '../record';

/** Describes what went wrong with one formula: unusable as a whole, or failing for some items. */
export interface FormulaProblem {
	/** Names the formula's column. */
	name: string;
	/** Marks a column's `link` formula, which the aui file holds, not the formula row. */
	link?: true;
	formula: string;
	/** Says why the formula can't run at all; absent when it ran. */
	error?:
		| FormulaError
		| { code: 'column_exists' | 'no_column'; start: number; end: number };
	/** Counts the items it failed for. */
	failed: number;
	/** Gives the first item it failed for, and why. */
	example?: { key: RowKey; fault: FormulaFault };
	/** Counts the items that failed for the same reason as the example, on the same part of the formula. */
	alike: number;
	/** Says it ran past its time budget and stopped. */
	stopped: boolean;
	/**
	 * Lists the fields it reads that nothing in the table has, each with the closest one (unknownFields): it ran,
	 * but gives nothing from them. Absent when it reads none.
	 */
	unknown?: UnknownName[];
	/** Names a part, as written, that may count in a unit the formula took no notice of. */
	lost?: { part: string; unit: string };
}

export interface FormulaOptions extends CompileOptions {
	/** Holds how long each formula may run over the table, in ms. */
	budgetMs?: number;
	/**
	 * Says the table is the only one its options are for: a formula that reads a field nothing in it has then gives
	 * nothing, where a sum would give 0. In one of several, such as each order's lines, another may have the field.
	 */
	only?: boolean;
}

/** Says what the column of a formula holds, as columnType does of a column of the file. */
export interface FormulaType {
	/** Holds its kind: a duration is held in ms. */
	kind: ResultKind;
	/** Says what its numbers count in, where that is known. */
	counted?: Counted;
	/** Says how they count the hundredths of percentages written as text, 20 for `20%`. */
	form?: Percents['form'];
	/** Names a unit they may count in, which a product dropped. */
	dropped?: string;
	/** Says what they stand for, and which column it reads as. */
	meaning: Meaning;
	/** Says a value depends on the time zone the formula ran in, or on a column whose values do. */
	zoned?: true;
	/** Holds the options it shows with, under its own. */
	options: FieldOptions;
}

export interface ComputedColumns {
	/** Holds the items with the computed columns' cells; the rows given when nothing was computed. */
	rows: Row[];
	/** Lists the computed columns, in the option's order. */
	columns: ColumnKey[];
	/** Holds the type of each computed column. */
	types: Map<string, FormulaType>;
	/** Holds the fields each computed column's formula reads, for placing it beside the first. */
	reads: Map<string, string[]>;
	/** Says what `today()` or `now()` stood for, where a formula reads the clock. */
	asOf?: AsOf;
	problems: FormulaProblem[];
}

/** Gives the options of a column; with `below`, of a field inside its values (`lines`, EACH, `total`). */
type OptionsFor = (
	column: string,
	...below: string[]
) => FieldOptions | undefined;

/** Gives the type of a column, or of a field inside its values. */
type TypeOf = (column: string, ...below: string[]) => ColumnType;

/** Holds what reads the unit beside each number, by the type of a column whose numbers are brought to one unit. */
const UNITS = new WeakMap<ColumnType, UnitReader>();

/** Gives a column's type; where fields beside its numbers state units that convert into one, as if its options stated that one. */
function typeInUnit(
	rows: readonly Row[],
	column: string,
	options: FieldOptions | undefined
): ColumnType {
	const type = columnType(rows, column, options);
	const { units } = type.reads;
	if (!units?.all || units.all.label !== undefined) return type;
	const known = columnType(rows, column, units.all.options(options));
	UNITS.set(known, units);
	return known;
}

/** Brings what a cell was read as to its column's unit, from the one its row states. */
function inUnitOf(
	v: unknown,
	read: unknown,
	unit: UnitBeside | undefined
): unknown {
	const n = unit && countOf(read);
	if (n === undefined) return read;
	const brought = unit!.convert(n);
	return brought === n
		? read
		: new Reading(String(v), brought, { inUnit: true });
}

/**
 * Builds what gives the types of a table's columns, each told once (columnType). One a formula gave is told from its
 * cells and the options its formula hands on, its own name saying nothing of what it holds. `all`: the rows with those
 * columns in them.
 */
function typesOf(
	rows: readonly Row[],
	given: OptionsFor,
	types?: ReadonlyMap<string, FormulaType>,
	all: () => readonly Row[] = () => rows
): TypeOf {
	const nested = new Map<string, ColumnType>();
	return (column, ...below) => {
		const options = given(column, ...below);
		if (!below.length) {
			const type = types?.get(column);
			return type
				? columnType(all(), column, { as: '', ...type.options, ...options })
				: typeInUnit(rows, column, options);
		}
		const key = [column, ...below].join('\u0000');
		let type = nested.get(key);
		if (!type)
			nested.set(
				key,
				(type = typeInUnit(
					rowsBelow(types?.has(column) ? all() : rows, column, below),
					fieldName(column, below),
					options
				))
			);
		return type;
	};
}

/** Holds the types of a table's computed columns, as computeColumns says, for a formula that reads them. */
export interface WorkedOut {
	types?: ReadonlyMap<string, FormulaType>;
}

/** Gives what a formula's units and options are worked out from. */
function inputsFrom(
	typeOf: TypeOf,
	types: ReadonlyMap<string, FormulaType> | undefined
): FormulaInputs {
	const kind = (column: string) =>
		types?.get(column)?.kind ?? typeOf(column).holds;
	return {
		kind,
		unit: (column) => {
			const type = typeOf(column);
			return (
				textUnit(column, type)
				?? (type.options?.sourceUnit && !type.options.as && !types?.has(column)
					? undefined
					: types?.get(column)?.counted)
			);
		},
		gives: (node) => {
			const fields = new Map(
				[...namesIn(node)].map((c): [string, Shape] => {
					if (types?.get(c)?.kind === 'duration')
						return [c, { kind: 'duration' }];
					const type = typeOf(c);
					// A cell as most are: an odd one says nothing of the column.
					const cells = type.typical?.cells ?? {};
					const read = columnReader(c, type)?.read;
					return [c, shapeOfValues([read ? read(cells[c], cells) : cells[c]])];
				})
			);
			const item: RecordShape = { kind: 'record', fields };
			return shapeOf(node, { item, row: item }).kind;
		},
		dropped: (column) => types?.get(column)?.dropped,
		options: (column, ...below) => typeOf(column, ...below).options,
		meaning: (column, ...below) => {
			const type = typeOf(column, ...below);
			if (below.length) return meaningOf(fieldName(column, below), type);
			const known = types?.get(column)?.meaning ?? meaningOf(column, type);
			// In a nested list Unix times keep their arithmetic (cellReader).
			return type.moments ? { ...known, moments: true } : known;
		},
		percentText: (column, ...below) => {
			const known = below.length ? undefined : types?.get(column);
			if (known?.form)
				return {
					form: known.form,
					...(known.counted?.some && { some: true })
				};
			const { texts, options } = typeOf(column, ...below);
			const { percent } = texts.counts;
			return percent && countsHundredths(fieldName(column, below), options)
				? {
						form: 'whole',
						// A list with one is taken for percentages: which of its items a figure reads isn't known.
						...(!below.length && percent < texts.filled && { some: true })
					}
				: undefined;
		},
		asWritten: (column, ...below) => !!typeOf(column, ...below).reads.asWritten,
		reader: (column, ...below) =>
			cellReader(fieldName(column, below), typeOf(column, ...below))
	};
}

/** Says what the numbers of a column of the file stand for, by its type. */
function meaningOf(name: string, type: ColumnType): Meaning {
	const { scale, options, money, unit } = type;
	const times = scale?.times ?? 1;
	// By currency where they differ (columnScale): the name says so, or the items are Stripe's.
	const byCurrency =
		wordsOf(name, options).at(-1) === 'minor' ? 'minor' : 'stripe';
	return {
		scale: typeof times === 'number' ? times : byCurrency,
		...(scale?.stated && { stated: true }),
		...(money && { amount: true }),
		...(unit && { unit: true }),
		...(type.hundredths && { by: HUNDREDTHS }),
		as: { name, ...(options && { options }) },
		own: true
	};
}

/** Holds how many rows say what kind of value a column holds. */
const TOLD_BY = 200;

/** Gives the first rows, and for a column empty in all of them the first ones that fill it. */
function telling(rows: readonly Row[], columns: readonly string[]): Row[] {
	const first = rows.slice(0, TOLD_BY);
	if (rows.length <= TOLD_BY) return first;
	const out = new Set(first);
	for (const c of columns) {
		if (first.some((r) => !isEmpty(r.cells[c]))) continue;
		for (const r of filledSample(rows, c, SAMPLE)) out.add(r);
	}
	return [...out];
}

/**
 * Finds the unit a column's texts state, where nothing else does: `PT45M` is a length, `9%` a percentage. It is
 * every number's only where all its amounts state it. A length among other amounts is one by itself (Duration).
 */
function textUnit(name: string, type: ColumnType): Counted | undefined {
	const { percent, numbers, objects, digits, grouped, span } =
		type.texts.counts;
	const others = numbers + objects + digits + grouped;
	const stated = toStated(name, type.options);
	if (percent && !stated.percent)
		return others + span
			? { unit: 'percent', sure: false, some: true }
			: { unit: 'percent', sure: true };
	return span && !stated.span && !others
		? { unit: 'ms', sure: true, span: true }
		: undefined;
}

/** Finds how most of a column's amounts are written, for a value written into it. */
function writtenUnit(type: ColumnType): Counted | undefined {
	// One duration among dates says nothing of the others.
	const amounts = type.reads.amounts ?? type.reads.beside;
	const kind = amounts?.most ? amounts.kind : undefined;
	if (kind === 'span') return { unit: 'ms', sure: true, span: true };
	return kind === 'percent' ? { unit: 'percent', sure: true } : undefined;
}

/** Tells whether a percentage written as text in column `name` counts as its hundredths, not in another unit it states. */
const countsHundredths = (name: string, options: FieldOptions | undefined) =>
	(toStated(name, options).percent?.(1) ?? 1) === 1;

/**
 * Builds what reads column `name`'s cells by the type they have: found by the column's cells, or forced
 * with `format`. A text in a column that states its unit counts in that unit, as its numbers do. A date not
 * written in ISO 8601 is the day or the moment its cell shows (DateReading).
 */
function cellReader(name: string, type: ColumnType): CellReader {
	const units = UNITS.get(type);
	const read = ownReader(name, type);
	return units
		? (v, cells, row) => inUnitOf(v, read(v, cells, row), units(cells))
		: read;
}

/** Builds what reads a column's cells (cellReader), each number in the unit its row has it in. */
function ownReader(
	name: string,
	{ options, texts, dates, money, scale }: ColumnType
): CellReader {
	// Forced to text, a number joins as one; it still counts wherever a number is asked for.
	const asText = options?.format === 'text';
	const stated = toStated(name, options);
	const hundredths = countsHundredths(name, options);
	const dated = (v: string | number | bigint, date: ReadDate) =>
		new DateReading(v, dateOf(date));
	return (v, cells, row) => {
		if (typeof v === 'number' || typeof v === 'bigint') {
			if (asText)
				return typeof v === 'number'
					? new Reading(String(v), v, { adds: false })
					: v;
			const date = dates?.(v);
			if (date) return dated(v, date);
			const currency =
				money
				&& isFiniteNumber(v)
				&& (currencyIn(name, cells, options) ?? (row && rowCurrency(row)));
			return currency ? new Money(v, currency) : v;
		}
		if (typeof v !== 'string') return v;
		if (dates && (mayWriteDate(v) || (options?.years && isYear(v)))) {
			// Formulas read ISO 8601 as it is.
			if (ISO_DATE.test(v)) return inSourceZone(v, options ?? {}) ?? v;
			const date = dates(v);
			if (date) return dated(v, date);
		}
		if (!mayWriteAmount(v)) return v;
		const amount = texts.read(v, cells);
		if (!amount)
			return isUnread(v, options)
				? new Reading(v, undefined, { adds: false })
				: v;
		const { n, span, calendar, percent, currency } = amount;
		if (span)
			return new Reading(
				v,
				stated.span && !calendar ? stated.span(n) : new Duration(n, calendar)
			);
		if (percent)
			return new Reading(v, stated.percent?.(n) ?? n, { percent: hundredths });
		const states = statesCurrency(v, options);
		// `$5.00` in a column of cents is 500 of them.
		const times =
			typeof scale?.times === 'object'
				? scale.times[currency ?? '']
				: scale?.times;
		const own = states && times ? certain(n / times) : n;
		return new Reading(v, currency ? new Money(own, currency) : own, {
			adds: !amount.joins,
			states
		});
	};
}

/** Gives a cell's date as formulas hold one; a time with no zone is its wall clock. */
const dateOf = ({ ms, time, zoned }: ReadDate) =>
	time ? new Moment(ms, !zoned) : new Day(Math.floor(ms / DAY_MS));

/** Lists the names a part of a formula reads. */
function* namesIn(node: Node): Generator<string> {
	if (node.type === 'name' || node.type === 'field') yield node.name;
	for (const n of childrenOf(node)) yield* namesIn(n);
}

/** Holds what is known of a formula before any item runs. */
interface FormulaPlan extends UnitPlan {
	node: Node;
	meaning: MeaningPlan;
}

/** Plans what a formula does with the units and scales of its inputs, and what it gives. */
function planFormula(
	node: Node,
	inputs: FormulaInputs,
	scope?: readonly string[]
) {
	const units = planUnits(node, inputs, scope);
	const meaning = planMeaning(node, inputs, scope);
	const plan: FormulaPlan = { ...units, node, meaning };
	return {
		plan,
		compiler: {
			...units,
			amounts: new Set(
				[...units.fields].flatMap(([n, [column, ...below]]) =>
					inputs.meaning(column, ...below).amount ? [n] : []
				)
			),
			gives: scope?.length ? undefined : (n: Node) => inputs.gives(n),
			brings: meaning.brings,
			refused: meaning.refused,
			unsure: meaning.unsure,
			plain: meaning.plain,
			perPiece: meaning.perPiece,
			readers: new Map(
				[...units.fields].flatMap(([n, [column, ...below]]) => {
					const read = inputs.reader(column, ...below);
					return read ? [[n, read] as const] : [];
				})
			)
		}
	};
}

/**
 * Compiles a formula for a table, with what it knows of its columns. Once it ran, `zoned` says whether what it gave
 * depends on the time zone, by itself or by a column of `types` it reads.
 */
function compileKnowing(
	text: string,
	o: CompileOptions,
	inputs: FormulaInputs,
	types: ReadonlyMap<string, FormulaType> | undefined
): {
	formula: ReturnType<typeof compileFormula>;
	plan?: FormulaPlan;
	zoned: () => boolean;
} {
	let plan: FormulaPlan | undefined;
	let onZone = false;
	const formula = compileFormula(text, {
		...o,
		onzone: () => (onZone = true),
		planUnits: (node) => {
			const made = planFormula(node, inputs);
			plan = made.plan;
			return made.compiler;
		}
	});
	return {
		formula,
		...(plan && { plan }),
		zoned: () =>
			onZone
			|| (!('error' in formula)
				&& formula.reads.some((c) => types?.get(c)?.zoned))
	};
}

/**
 * Says what a formula gave: the type of its column, its cells, and its values as a formula after it and `expr` take
 * them.
 */
function resultOf(
	run: ReturnType<typeof computeColumn>,
	plan: FormulaPlan | undefined,
	rows: readonly Row[],
	/** Holds the rows as the formula read them. */
	read: readonly Row[],
	inputs: FormulaInputs
): { type: FormulaType; amounts: Amounts } {
	const gives = plan?.quotient && run.kind === 'duration' ? 'number' : run.kind;
	const amounts = amountsOf(
		run,
		rows,
		gives,
		plan?.meaning.result ?? { scale: 1 }
	);
	// Divided by a unit, what the run took for a length is a plain number to whatever reads it.
	if (gives !== run.kind) amounts.given = amounts.cells;
	const { kind, meaning } = amounts;
	const { result } = plan ?? {};
	const percents =
		result?.unit === 'percent' && (result.some || gives === 'any');
	const counted = percents ? result : resultUnit(gives, result);
	const form = plan?.percents?.form;
	if (plan && percents) {
		// Percentages among other values: what was worked out from them alone says so in its own cell.
		const from = fieldsIn(plan.node, []).filter(
			([column, ...below]) => !below.length && inputs.unit(column)?.some
		);
		const cells = [...amounts.cells];
		for (const [i, v] of amounts.cells.entries()) {
			if (typeof v !== 'number') continue;
			if (!from.every(([c]) => isPercentText(read[i].cells[c]))) continue;
			const n = certain(v);
			cells[i] = `${n}%`;
			amounts.given[i] = new Reading(`${n}%`, n, { percent: true });
		}
		amounts.cells = cells;
		amounts.said = cells;
		return {
			type: {
				kind: 'any',
				meaning,
				counted: { ...result, sure: false, some: true },
				...(form && { form }),
				options: {}
			},
			amounts
		};
	}
	return {
		amounts,
		type: {
			kind,
			meaning,
			...(counted && { counted }),
			...(form && { form }),
			...(plan?.dropped && { dropped: plan.dropped }),
			options: {
				...unitOptions(kind, counted),
				...(plan && lookOf(plan.node, kind, inputs)),
				...amounts.options
			}
		}
	};
}

/** Holds how many filled values are looked at at a time. */
const SAMPLE = 50;

/** Reads the cells of one column as formulas take them. */
interface ColumnReader {
	column: string;
	read: CellReader;
	/** Says some cells become something else than their text or number: the item as given is remembered. */
	remade: boolean;
}

/** Builds what reads a column for formulas, by its type; undefined where every cell is taken as it is. */
function columnReader(
	column: string,
	type: ColumnType
): ColumnReader | undefined {
	const { options, moments, money, texts } = type;
	const zoned = options?.sourceZone !== undefined;
	const { counts, filled } = texts;
	const { numbers, objects, booleans, lists, records } = counts;
	const asCells =
		money
		|| options?.format === 'text'
		|| type.datesInNumbers
		|| UNITS.has(type)
		|| texts.statesCurrency
		|| filled > numbers + objects + booleans + lists + records;
	if (!moments && !zoned && !asCells) return undefined;
	const shown = cellReader(column, type);
	return {
		column,
		remade: moments || money || zoned || UNITS.has(type),
		read(v, cells) {
			if (isFiniteNumber(v)) {
				const at = moments ? toDate(v) : undefined;
				if (at) return new DateReading(v, new Moment(at.getTime()), true);
			} else if (zoned && typeof v === 'string') {
				const at = inSourceZone(v, options);
				if (at) return at;
			}
			return asCells ? shown(v, cells) : v;
		}
	};
}

/** Builds the readers of the columns formulas read, `reads`: the others are never looked at. */
const readersOf = (
	columns: readonly string[],
	reads: ReadonlySet<string>,
	typeOf: TypeOf
): ColumnReader[] =>
	columns.flatMap((c) =>
		reads.has(c) ? (columnReader(c, typeOf(c)) ?? []) : []
	);

/** Lists the names formulas read, those of a list's items among them. */
const readBy = (formulas: Iterable<string>): ReadonlySet<string> =>
	new Set([...formulas].flatMap((f) => [...namesIn(parseFormula(f).node)]));

/** Gives the rows that tell what each column holds (telling), as a formula reads them. */
export function readSample(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor
): Row[] {
	const readers = readersOf(
		columns,
		new Set(columns),
		typesOf(rows, optionsFor)
	);
	return telling(rows, columns).map((r) => ({
		key: r.key,
		cells: formulaCells(r.cells, readers)
	}));
}

/** Counts the faults that say the same as `like`: the same code, about the same parts and kinds, whatever number reads two ways. */
function countAlike(
	faults: Iterable<FormulaFault>,
	like: FormulaFault
): number {
	const said = (f: FormulaFault) =>
		f.detail.twoWays
			? 'twoWays'
			: [f.code, ...Object.entries(f.detail).sort().flat()].join('\u0000');
	const key = said(like);
	let n = 0;
	for (const f of faults) if (said(f) === key) n++;
	return n;
}

/** Gives the cells a formula reads: each as its column's reader takes it, a computed duration's ms as a duration. */
function formulaCells(
	cells: Record<string, unknown>,
	readers: readonly ColumnReader[],
	durations: readonly string[] = []
): Record<string, unknown> {
	// Copied only where a cell reads as something else.
	let out = cells;
	let remade = false;
	for (const column of durations) {
		const ms = cells[column];
		if (!isFiniteNumber(ms)) continue;
		if (out === cells) out = { ...cells };
		setOwn(out, column, new Duration(ms));
		remade = true;
	}
	for (const { column, read, remade: remakes } of readers) {
		const v = cells[column];
		const taken = read(v, cells);
		if (taken === v) continue;
		if (out === cells) out = { ...cells };
		setOwn(out, column, taken);
		remade ||= remakes;
	}
	// A Reading holds its text, so nothing is remembered for it.
	if (remade) rememberGiven(out, cells);
	return out;
}

/**
 * Says why a formula didn't run: it didn't compile, or (no formula given) its name is wrong for what
 * it is, `unfit`: a computed column named as a column the table has, a check on one it lacks.
 */
function compileProblem(
	name: string,
	text: string,
	f: Formula | { error: FormulaError } | undefined,
	unfit: 'column_exists' | 'no_column' = 'column_exists'
): FormulaProblem {
	return {
		name,
		formula: text,
		error: f && 'error' in f ? f.error : { code: unfit, start: 0, end: 0 },
		failed: 0,
		alike: 0,
		stopped: false
	};
}

/** Gives a formula that is empty for every item, in place of one that reads what isn't there. */
const givesNothing = (f: Formula): Formula => ({
	...f,
	run: () => null,
	windows: []
});

/**
 * Says for how many items a formula that ran failed, with the first of them, and the fields it reads
 * that aren't there (`unknown`); undefined when it failed for none and reads only known fields.
 */
function runProblem(
	name: string,
	text: string,
	rows: readonly Row[],
	run: { errors: Map<number, FormulaFault>; stopped: boolean },
	unknown: readonly UnknownName[],
	lostUnit?: LostUnit
): FormulaProblem | undefined {
	const lost = lostUnit && {
		part: shorten(
			oneLine(text.slice(lostUnit.part.start, lostUnit.part.end)),
			40
		),
		unit: lostUnit.unit
	};
	if (!run.errors.size && !run.stopped && !unknown.length && !lost)
		return undefined;
	const first = run.errors.entries().next().value;
	return {
		name,
		formula: text,
		failed: run.errors.size,
		...(first && { example: { key: rows[first[0]].key, fault: first[1] } }),
		alike: first ? countAlike(run.errors.values(), first[1]) : 0,
		stopped: run.stopped,
		...(unknown.length && { unknown: [...unknown] }),
		...(lost && { lost })
	};
}

/**
 * Gives the rows as a formula reads them, in a table whose computed columns are worked out: a computed
 * column as its formula gave it (`types`), not as its name suggests.
 */
function formulaInputs(
	rows: readonly Row[],
	columns: readonly string[],
	typeOf: TypeOf,
	types: ReadonlyMap<string, FormulaType> | undefined,
	/** Holds the columns formulas read; the cells of the others stay as they are. */
	reads: ReadonlySet<string>
): Row[] {
	const durations = [...(types ?? [])].flatMap(([c, { kind }]) =>
		kind === 'duration' ? [c] : []
	);
	const readers = readersOf(
		columns.filter((c) => !durations.includes(c)),
		reads,
		typeOf
	);
	return rows.map((r) => ({
		key: r.key,
		cells: formulaCells(r.cells, readers, durations)
	}));
}

/** Turns a number of a result into another unit; anything else stays as it is. */
const converted = (v: unknown, convert: Converter) =>
	typeof v === 'number' ? convert(v) : v;

/**
 * Says what the values a formula gave count in: a span of time in milliseconds, in doubt where a
 * number written in the formula or a column may have converted it.
 */
function resultUnit(
	kind: ResultKind,
	counted: Counted | undefined
): Counted | undefined {
	if (kind === 'duration')
		return counted?.span ? counted : { unit: 'ms', sure: false, span: true };
	return kind === 'number' && !counted?.span ? counted : undefined;
}

/**
 * Says how a computed column holds its values where its own `sourceUnit` names the unit: converted to it
 * where what the formula gives is known, else as they are, taken for that unit. A span held so is a number.
 */
function ownUnit(
	kind: ResultKind,
	result: Counted | undefined,
	own: FieldOptions | undefined
): { counted?: Counted; kind?: ResultKind; convert?: Converter } {
	const unit = own?.sourceUnit && statedUnitId(own.sourceUnit);
	if (!unit || unit === result?.unit) return { counted: result };
	if (!result)
		return kind === 'number' ? { counted: { unit, sure: true } } : {};
	const convert = result.sure ? unitConverter(result.unit, unit) : undefined;
	const { scaled } = result;
	return {
		counted: { unit, sure: true, ...(scaled && { scaled }) },
		...(result.span && unitKind(unit) === 'time' && { kind: 'number' }),
		...(convert && { convert })
	};
}

/**
 * Adds a column per formula of the `compute` option. Each formula compiles before any row is read:
 * when none can run (an empty one being written, a mistake), the rows come back as given, so what is
 * worked out from them isn't worked out again.
 */
export function computeColumns(
	rows: Row[],
	columns: readonly string[],
	compute: Readonly<Record<string, string>>,
	given: OptionsFor,
	o: FormulaOptions = {}
): ComputedColumns {
	const entries = Object.entries(compute);
	const added: ColumnKey[] = [];
	const types = new Map<string, FormulaType>();
	const reads = new Map<string, string[]>();
	const problems: FormulaProblem[] = [];
	const known = new Set(columns);
	// What the formulas read, and the rows they fill, set once one can run.
	let inputs: readonly Row[] = rows;
	let out: Row[] = rows;
	const typeOf = typesOf(rows, given, types, () => out);
	const inputsOf = inputsFrom(typeOf, types);
	const compiled = entries.map(([name, text]) =>
		known.has(name) ? undefined : compileFormula(text, o)
	);
	if (!compiled.some((f) => f && !('error' in f))) {
		entries.forEach(([name, text], i) =>
			problems.push(compileProblem(name, text, compiled[i]))
		);
		return {
			rows,
			columns: added,
			types,
			reads,
			problems
		};
	}
	out = rows.map((r) => ({
		key: r.key,
		cells: copyKeepingWritten(r.cells)
	}));
	const readers = readersOf(columns, readBy(Object.values(compute)), typeOf);
	// What the formulas read: the file's columns by their readers, the computed ones as their formulas gave them,
	// so a duration held in ms still reads as a duration.
	inputs = out.map((r) => {
		const cells = formulaCells(r.cells, readers);
		// A copy of its own: it holds the computed values as given, `out` as data holds them.
		return { key: r.key, cells: cells === r.cells ? { ...cells } : cells };
	});
	let asOf: AsOf | undefined;
	for (const [i, [name, text]] of entries.entries()) {
		const first = compiled[i];
		if (!first || 'error' in first) {
			problems.push(compileProblem(name, text, first));
			continue;
		}
		// Again, now that the columns before it say what their numbers count in.
		const { formula, plan, zoned } = compileKnowing(text, o, inputsOf, types);
		const f = 'error' in formula ? first : formula;
		asOf ??= f.asOf;
		const unknown = unknownFields(text, itemsIn(out), known);
		const run = computeColumn(
			inputs,
			o.only && unknown.length ? givesNothing(f) : f,
			o.budgetMs
		);
		const { type, amounts } = resultOf(run, plan, rows, inputs, inputsOf);
		const own = given(name);
		const mask = own?.mask;
		const inOwn = ownUnit(type.kind, type.counted, own);
		const holds = inOwn.kind ?? type.kind;
		amounts.cells.forEach((worked, i) => {
			const v = inOwn.convert ? converted(worked, inOwn.convert) : worked;
			// An empty result, or a failure, leaves the item without the field: nothing wrote null there.
			const hidden = mask && !isEmpty(v) ? maskOne(v, mask) : undefined;
			if (v !== null) setOwn(out[i].cells, name, hidden ?? v);
			// A formula after it reads the mask, as it does a masked field of the data.
			setOwn(
				inputs[i].cells,
				name,
				hidden
					?? (inOwn.convert || inOwn.kind || type.kind !== amounts.kind
						? v
						: amounts.given[i])
			);
		});
		added.push(columnKey(name));
		const kind = mask ? 'text' : holds;
		const { meaning, form, dropped } = type;
		types.set(
			name,
			mask
				? { kind, meaning: { scale: 1 }, options: {} }
				: {
						kind,
						meaning: {
							...meaning,
							as: { name, options: type.options },
							...(own?.multiplier !== undefined && {
								scale: own.multiplier,
								stated: true
							})
						},
						...(inOwn.counted && { counted: inOwn.counted }),
						...(dropped && !inOwn.counted && { dropped }),
						...(zoned() && { zoned: true as const }),
						// What was added to a percentage is out of sight where the column is read.
						...(form
							&& !inOwn.convert && {
								form: form === 'whole' ? form : ('unsure' as const)
							}),
						options: {
							...type.options,
							// Held in the column's own unit, it is a plain number that shows as the span it is.
							...(type.kind === 'duration'
								&& kind === 'number' && { format: 'duration' as const })
						}
					}
		);
		reads.set(name, f.reads);
		const problem = runProblem(name, text, out, run, unknown, plan?.lost);
		if (problem) problems.push(problem);
		known.add(name);
	}
	return {
		rows: out,
		columns: added,
		types,
		reads,
		problems,
		...(asOf && { asOf })
	};
}

/**
 * Finds the columns whose `link` formula reads a field nothing in the table has: it gives no link for any item.
 * Without `rows`, only the columns themselves are looked at. A formula that doesn't compile is left out, as reading the aui file already says why.
 */
export function linkProblems(
	columns: readonly string[],
	optionsFor: OptionsFor,
	rows: readonly Row[] = []
): FormulaProblem[] {
	const known = new Set(columns);
	return columns.flatMap((name) => {
		const formula = optionsFor(name)?.link;
		if (typeof formula !== 'string') return [];
		const f = compileLink(formula);
		if ('error' in f) return [];
		const unknown = unknownFields(formula, itemsIn(rows), known);
		return unknown.length
			? [
					{
						name,
						link: true as const,
						formula,
						failed: 0,
						alike: 0,
						stopped: false,
						unknown
					}
				]
			: [];
	});
}

/** Counts each value of a column as written, for the formula box's note on a text that differs only in case. */
export function valueCounts(
	rows: readonly Row[],
	column: string
): Map<unknown, number> {
	const counts = new Map<unknown, number>();
	for (const r of rows) {
		const v = r.cells[column];
		counts.set(v, (counts.get(v) ?? 0) + 1);
	}
	return counts;
}

/** Describes a formula tried on a table: what it gives for the first items, where it fails, and what it can read. */
export interface FormulaTrial {
	/** Lists the columns the formula can read, with what each holds. */
	columns: { name: string; kind: string }[];
	/** Says why the formula can't run at all; absent when it ran. */
	error?: FormulaError;
	/** Says what the formula gives. */
	kind?: ResultKind;
	/** Names the unit its numbers count in, where that is known: a duration's milliseconds, an input's `s`. */
	unit?: string;
	/** Says how much one of its numbers stands for; by currency where they differ. */
	multiplier?: number | Record<string, number>;
	/** Holds the options its column would show with. */
	options?: FieldOptions;
	/** Says a value depends on the time zone it ran in. */
	zoned?: true;
	/** Lists the fields it reads. */
	reads: string[];
	/** Lists the fields it reads that nothing in the table has, each with the closest one; absent when none. */
	unknown?: UnknownName[];
	/** Gives its value for the first items it didn't fail for, as data holds it; with `every`, for all, `null` where it failed. */
	values: { key: RowKey; value: unknown }[];
	/** Counts the items it failed for. */
	failed: number;
	/** Gives the first items it failed for, and why. */
	failures: { key: RowKey; code: string; detail: Record<string, string> }[];
	stopped: boolean;
}

/**
 * Says what each column holds as a formula reads it (`number`, `day`, `money`, `text`…): what most of its cells are,
 * `any` where no kind has most of them. A computed column holds what its formula gives. `optionsFor`: the columns' options,
 * which may force a type.
 */
export function columnKinds(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor,
	types?: ReadonlyMap<string, FormulaType>
): { name: string; kind: string }[] {
	const typeOf = typesOf(rows, optionsFor, types);
	return columns.map((name) => ({
		name,
		kind: types?.get(name)?.kind ?? typeOf(name).holds
	}));
}

/**
 * Tries a formula on a table without adding it anywhere: what it gives, for which items it fails,
 * and the columns it can read. What an agent iterates with before writing the aui file.
 */
export function tryFormula(
	rows: readonly Row[],
	columns: readonly string[],
	text: string,
	given: OptionsFor,
	o: FormulaOptions & {
		first?: number;
		/** Asks for every item's value, in order. */
		every?: boolean;
	} & WorkedOut = {}
): FormulaTrial {
	const typeOf = typesOf(rows, given, o.types);
	const listed = columnKinds(rows, columns, given, o.types);
	let inputs: Row[] | undefined;
	const read = () =>
		(inputs ??= formulaInputs(rows, columns, typeOf, o.types, readBy([text])));
	const inputsOf = inputsFrom(typeOf, o.types);
	const {
		formula: f,
		plan,
		zoned
	} = compileKnowing(text, o, inputsOf, o.types);
	if ('error' in f)
		return {
			columns: listed,
			error: f.error,
			reads: [],
			values: [],
			failed: 0,
			failures: [],
			stopped: false
		};
	const first = o.first ?? 10;
	const run = computeColumn(read(), f, o.budgetMs);
	const { type, amounts } = resultOf(run, plan, rows, read(), inputsOf);
	const values: FormulaTrial['values'] = [];
	for (let i = 0; i < rows.length && (o.every || values.length < first); i++)
		if (o.every || !run.errors.has(i))
			values.push({ key: rows[i].key, value: amounts.said[i] });
	const unknown = unknownFields(text, itemsIn(rows), new Set(columns));
	const { kind, counted, options } = type;
	const multiplier = scaleSaid(amounts);
	return {
		columns: listed,
		kind,
		...(counted && !counted.some && { unit: counted.unit }),
		...(multiplier !== undefined && { multiplier }),
		...(Object.keys(options).length && { options }),
		...(zoned() && { zoned: true as const }),
		reads: f.reads,
		...(unknown.length && { unknown }),
		values,
		failed: run.errors.size,
		failures: [...run.errors].slice(0, first).map(([i, fault]) => ({
			key: rows[i].key,
			code: fault.code,
			detail: fault.detail
		})),
		stopped: run.stopped
	};
}

/**
 * Works a formula out once against a value (`@` is the value; the fields of a record are in scope by name), or says
 * why it can't run. An amount comes back whole: a bare value has no place to say what it counts in.
 */
export function workOut(
	text: string,
	value: unknown,
	o: CompileOptions = {}
): { error: FormulaError } | { value: () => unknown; reads: string[] } {
	const rows: Row[] = [{ key: 0, cells: { [ROOT]: value } }];
	const inputs = inputsFrom(
		typesOf(rows, () => undefined),
		undefined
	);
	let meaning: Meaning | undefined;
	const formula = compileFormula(text, {
		...o,
		planUnits: (node) => {
			const { plan, compiler } = planFormula(node, inputs, [ROOT]);
			meaning = plan.meaning.result;
			return compiler;
		}
	});
	return 'error' in formula
		? formula
		: {
				reads: formula.reads,
				value: () =>
					whole(formula.run(value as Record<string, unknown>), meaning)
			};
}

/** Names the one column a whole value is, for a formula over it. */
const ROOT = '@';

/** Gives an amount as a column of `currency` holds it: the number alone where it is the same one. */
const inOwn = (m: Money, currency: string | undefined) =>
	m.currency === currency ? m.amount : asData(m);

/** Holds what checking one column against its formula found. */
export interface ColumnCheck {
	formula: string;
	/**
	 * Says the formula is a condition the item must meet (`end >= start`), not what the cell should
	 * hold: it gives true or false, and the column holds something else than those.
	 */
	condition: boolean;
	/**
	 * Holds, by item, what the formula gives where the cell holds something else; for a condition, the
	 * items that don't meet it, each with `false`.
	 */
	differ: Map<RowKey, unknown>;
	/** Lists the items whose cell is empty in the data and shows what the formula gives. */
	filled: Set<RowKey>;
	/** Says what the formula gives depends on the time zone it ran in. */
	zoned?: true;
}

export interface CheckedColumns {
	/** Holds the items, an empty checked cell filled with what its formula gives; the rows given when none was. */
	rows: Row[];
	/** Holds each checked column's findings, by column; a formula that can't run has none. */
	checks: Map<string, ColumnCheck>;
	problems: FormulaProblem[];
}

/** Holds how far two numbers may be apart, as a share of the larger, and still be the same: what binary fractions lose (`0.1 + 0.2`). */
const NOISE = 1e-9;

/** Reads a cell as a number, where it is one or text written as one. */
const numberOf = (v: unknown): number | undefined => {
	if (typeof v === 'number') return v;
	if (typeof v === 'bigint') return Number(v);
	return typeof v === 'string' && NUMBER.test(v.trim()) ? Number(v) : undefined;
};

/** Gives the digits of an integer past 2^53, or of a text of digits: what a double may not hold. */
const digitsIn = (v: unknown): string | undefined => {
	if (typeof v === 'bigint') return String(v);
	return typeof v === 'string' && isDigits(v) ? v : undefined;
};

/**
 * Tells whether a cell holds what its formula gives: numbers by their value, digits a double can't hold by the
 * digits, anything else as written. Two texts are the same as written only: `0012345` isn't `12345`.
 */
function sameAsWritten(written: unknown, given: unknown): boolean {
	if (written === given) return true;
	if (typeof written === 'string' && typeof given === 'string') return false;
	const [s, t] = [digitsIn(written), digitsIn(given)];
	if (s !== undefined && t !== undefined) return compareDigits(s, t) === 0;
	const a = numberOf(written);
	const b = numberOf(given);
	if (a !== undefined && b !== undefined) return near(a, b);
	return stringify(written) === stringify(given);
}

/** Tells whether two numbers are the same but for what binary fractions lose; whole numbers lose nothing. */
const near = (a: number, b: number) =>
	Number.isSafeInteger(a) && Number.isSafeInteger(b)
		? a === b
		: Math.abs(a - b) <= NOISE * Math.max(1, Math.abs(a), Math.abs(b));

/** Tells whether two texts write one number in digits, `9.50` and `9.5`; a zero before them makes a code of its own. */
const sameDigits = (a: string, b: string) =>
	[a, b].every((s) => isDigits(s) && !/^-?0\d/.test(s))
	&& compareDigits(a, b) === 0;

/**
 * Tells whether a cell, as formulas read it, is the value its formula gives: one amount, length or moment,
 * however each is written. `counted` says the formula's numbers are known to count the cell's unit, so a
 * number can be held against a length, and `toMs` turns the column's own numbers into one.
 */
function agrees(
	read: unknown,
	given: unknown,
	counted: boolean,
	toMs: Converter | undefined,
	/** Says the column holds versions, or text an option forces: `1.10` isn't `1.1`. */
	asWritten: boolean
): boolean {
	// Two texts that are no amounts, and two amounts written in digits, are the same as `==` says.
	if (typeof read === 'string' && typeof given === 'string')
		return same(read, given) || (!asWritten && sameDigits(read, given));
	const [x, y] = asPair(read, given);
	if (x instanceof Money && y instanceof Money && x.currency !== y.currency)
		return false;
	const digits = digitOrder(read, given);
	if (digits !== undefined) return digits === 0;
	if (x instanceof Money && y instanceof Money) return near(x.amount, y.amount);
	if (x instanceof Duration && y instanceof Duration)
		return x.calendar === y.calendar && near(x.ms, y.ms);
	if (x instanceof Duration && typeof y === 'number')
		return counted && near(x.ms, y);
	if (typeof x === 'number' && y instanceof Duration)
		return !!toMs && !y.calendar && near(toMs(x), y.ms);
	if (typeof x === 'number' && typeof y === 'number') return near(x, y);
	return same(read, given);
}

/** Writes a number a check gives the way the column's texts state their unit: `PT5400S`, `20%`. */
function asWrittenIn(
	unit: Counted | undefined,
	given: unknown,
	counted: boolean
): unknown {
	if (!unit || !counted || typeof given !== 'number') return given;
	if (unit.span)
		return `${given < 0 ? '-' : ''}PT${certain(Math.abs(given) / 1000)}S`;
	return `${certain(given)}%`;
}

/**
 * Says how a check's formula, which gives numbers in `given`, holds against the column it checks, in
 * `held`: converted to it, or a fault where no exact factor is known. Undefined where they hold as they are.
 */
function checkUnits(
	name: string,
	formula: string,
	held: Counted | undefined,
	given: Counted | undefined
): { convert?: Converter; fault?: FormulaFault } | undefined {
	if (!held || !given?.sure || held.unit === given.unit) return undefined;
	const convert =
		held.scaled || given.scaled
			? undefined
			: unitConverter(given.unit, held.unit);
	return convert
		? { convert }
		: {
				fault: new FormulaFault('different_units', {
					left: held.unit,
					right: given.unit,
					leftField: name,
					rightField: shorten(oneLine(formula), 40)
				})
			};
}

/**
 * Checks each column the `check` option names against its formula, over a table whose computed
 * columns are worked out (`computed`, as computeColumns says): the items whose cell holds something
 * else than the formula gives, and the items whose empty cell shows what it gives. A formula that
 * gives true or false on a column holding something else is a condition: the items it is false for
 * don't meet it, an empty cell among them, and nothing is filled. An item the formula gives nothing
 * for, or fails for, is left as it is. A check on a column the table lacks, or a formula that can't
 * run, is a problem and checks nothing.
 */
export function checkColumns(
	rows: Row[],
	columns: readonly string[],
	check: Readonly<Record<string, string>>,
	optionsFor: OptionsFor,
	o: FormulaOptions & WorkedOut = {}
): CheckedColumns {
	const checks = new Map<string, ColumnCheck>();
	const problems: FormulaProblem[] = [];
	const known = new Set(columns);
	const typeOf = typesOf(rows, optionsFor, o.types);
	let inputs: Row[] | undefined;
	let out: Row[] | undefined;
	const read = () =>
		(inputs ??= formulaInputs(
			rows,
			columns,
			typeOf,
			o.types,
			// The checked columns too: their cells are held against what the formulas give.
			new Set([...Object.keys(check), ...readBy(Object.values(check))])
		));
	const inputsOf = inputsFrom(typeOf, o.types);
	for (const [name, text] of Object.entries(check)) {
		const {
			formula: f,
			plan,
			zoned
		} = known.has(name)
			? compileKnowing(text, o, inputsOf, o.types)
			: { zoned: () => false };
		if (!f || 'error' in f) {
			problems.push(compileProblem(name, text, f, 'no_column'));
			continue;
		}
		const unknown = unknownFields(text, itemsIn(rows), known);
		const run = computeColumn(
			read(),
			o.only && unknown.length ? givesNothing(f) : f,
			o.budgetMs
		);
		const differ = new Map<RowKey, unknown>();
		const filled = new Set<RowKey>();
		// On a column of true and false, true or false is what the cell should hold.
		const condition =
			run.kind === 'boolean'
			&& !rows.some((r) => typeof r.cells[name] === 'boolean');
		const held =
			inputsOf.unit(name) ?? statedUnit(name, inputsOf.options(name));
		const gives = resultUnit(
			plan?.quotient && run.counts === 'duration' ? 'number' : run.counts,
			plan?.result
		);
		// What the formula gives, in the scale of the column it is held against.
		const from = plan?.meaning.result?.scale ?? 1;
		const to = inputsOf.meaning(name).scale;
		const inScale = (v: unknown, i: number): unknown => {
			const amount = asMoney(v);
			if (from === to || (!amount && typeof v !== 'number')) return v;
			const currency = currencyIn(name, rows[i].cells, optionsFor(name));
			const times = scaleAt(from, currency) / scaleAt(to, currency);
			return amount
				? new Money(certain(amount.amount * times), amount.currency)
				: certain((v as number) * times);
		};
		const joins = checkUnits(name, text, held, gives);
		const asWritten = inputsOf.asWritten(name);
		const units = UNITS.get(typeOf(name));
		const inWords = writtenUnit(typeOf(name));
		const hasUnit = gives !== undefined;
		const toMs =
			held && !held.scaled ? unitConverter(held.unit, 'ms') : undefined;
		run.values.forEach((value, i) => {
			const gave = inScale(run.given[i], i);
			// An amount in the column's own currency is told as its cells are, by the number.
			const worked =
				gave instanceof Money
					? inOwn(gave, currencyIn(name, rows[i].cells, optionsFor(name)))
					: inScale(value, i);
			const counts = gave instanceof Reading ? typed(gave) : worked;
			if (joins?.fault && countOf(counts) !== undefined)
				run.errors.set(i, joins.fault);
			const inHeld = joins?.convert ? converted(counts, joins.convert) : worked;
			// Held against the cell, and written beside it, in the unit its own row states.
			const own = units?.(rows[i].cells);
			const given = own ? converted(inHeld, own.back) : inHeld;
			if (given === null || run.errors.has(i)) return;
			if (condition) {
				if (given === false) differ.set(rows[i].key, false);
				return;
			}
			const written = rows[i].cells[name];
			if (isEmpty(written)) {
				out ??= rows.map((r) => ({
					key: r.key,
					cells: copyKeepingWritten(r.cells)
				}));
				setOwn(out[i].cells, name, asWrittenIn(inWords, given, hasUnit));
				filled.add(rows[i].key);
			} else if (
				!sameAsWritten(written, given)
				&& !agrees(
					read()[i].cells[name],
					joins?.convert ? inHeld : gave,
					hasUnit,
					toMs,
					asWritten
				)
			)
				differ.set(rows[i].key, asWrittenIn(inWords, given, hasUnit));
		});
		checks.set(name, {
			formula: text,
			condition,
			differ,
			filled,
			...(zoned() && { zoned: true as const })
		});
		const problem = runProblem(name, text, rows, run, unknown, plan?.lost);
		if (problem) problems.push(problem);
	}
	return { rows: out ?? rows, checks, problems };
}

/**
 * Places each computed column right after the first column its formula reads, after any computed
 * there before it: a list's total beside the list, a price's rounding beside the price. One that reads
 * no column of the table goes last.
 */
export function placeComputed(
	columns: readonly ColumnKey[],
	computed: readonly ColumnKey[],
	reads: ReadonlyMap<string, readonly string[]>
): ColumnKey[] {
	const out = [...columns];
	const anchorOf = new Map<string, string>();
	for (const c of computed) {
		const anchor = reads.get(c)?.find((r) => out.includes(columnKey(r)));
		if (anchor === undefined) {
			out.push(c);
			continue;
		}
		let at = out.indexOf(columnKey(anchor)) + 1;
		while (at < out.length && anchorOf.get(out[at]) === anchor) at++;
		out.splice(at, 0, c);
		anchorOf.set(c, anchor);
	}
	return out;
}
