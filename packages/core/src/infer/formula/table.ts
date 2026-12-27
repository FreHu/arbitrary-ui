// Works a table's `compute` option out: a column per formula, named by its key, in the option's
// order, each formula reading the table's columns and the computed ones before it. A formula that
// can't run adds no column; an item it fails for gets an empty cell; a field it reads that no column
// has gives nothing. Each is a problem to report, never a table that breaks. Its `check` option
// holds a formula per column the table has: what that column should hold (checkColumns).
import { copyKeepingWritten } from '../values/written-digits';
import type { FieldOptions } from '../aui';
import { EACH, isFiniteNumber, isPlainObject, NUMBER } from '../guards';
import { stringify } from '../json';
import { keyWords } from '../keys';
import { columnKey, type ColumnKey, type Row, type RowKey } from '../shape';
import {
	inSourceZone,
	namesMoment,
	shownDateReader,
	toDate,
	type ReadDate
} from '../values/dates';
import { ISO_DATE } from '../values/date-text';
import { columnUnit } from '../values/column-unit';
import { unitConverter, unitKind, type Converter } from '../values/unit-table';
import { certain, multiplierOf } from '../values/multiplier';
import { isEmpty, maskOne } from '../values/mask-one';
import {
	CENTS_LAST,
	currencyIn,
	MICROS_LAST,
	namesAmount,
	unitsPerWhole
} from '../values/money';
import {
	compileFormula,
	type AsOf,
	type CellReader,
	type CompileOptions,
	type Formula,
	type FormulaError
} from './compile';
import { compileLink } from './link';
import { childrenOf, parseFormula, type Node } from './syntax';
import { computeColumn, type AmountIn, type ResultKind } from './run';
import { keptOptions, quotientKind } from './kept';
import { planUnits, type Counted, type FormulaInputs } from './units';
import { alternatives, fieldsIn, givesWritten, type Percents } from './paths';
import { shapeOf, tableShape, type RecordShape } from './shapes';
import {
	columnTexts,
	textAmounts,
	textsOf,
	mayWriteAmount,
	toStated,
	withoutIdleMultiplier,
	type CellWalk,
	type ColumnTexts
} from '../shown-amounts';
import { ordersAsWritten } from '../table';
import { compareDigits, isDigits } from '../text-order';
import { isUnreadNumber } from '../values/numerals';
import {
	asPair,
	countOf,
	DateReading,
	Day,
	DAY_MS,
	digitOrder,
	Duration,
	FormulaFault,
	Moment,
	Money,
	Reading,
	rememberGiven,
	same,
	typed
} from './values';
import { oneLine, shorten } from '../shorten';
import { unknownNames, type UnknownName } from '../closest-name';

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
	 * Lists the fields it reads that no column of the table has, each with the closest column: it ran,
	 * but gives nothing from them. Absent when it reads none.
	 */
	unknown?: UnknownName[];
}

export interface FormulaOptions extends CompileOptions {
	/** Holds how long each formula may run over the table, in ms. */
	budgetMs?: number;
}

export interface ComputedColumns {
	/** Holds the items with the computed columns' cells; the rows given when nothing was computed. */
	rows: Row[];
	/** Lists the computed columns, in the option's order. */
	columns: ColumnKey[];
	/** Holds what each computed column holds, for its format: a duration is held in ms. */
	kinds: Map<string, ResultKind>;
	/** Holds the fields each computed column's formula reads, for placing it beside the first. */
	reads: Map<string, string[]>;
	/** Holds the options each computed column keeps from the columns it reads (keptOptions). */
	kept: Map<string, FieldOptions>;
	/** Says what each computed column's numbers count in, where that is known. */
	units: Map<string, Counted>;
	/** Says which count the hundredths of percentages written as text, 20 for `20%`, and how. */
	percents: Map<string, Percents['form']>;
	/** Says what `today()` or `now()` stood for, where a formula reads the clock. */
	asOf?: AsOf;
	problems: FormulaProblem[];
}

/** Gives the options of a column; with `below`, of a field inside its values (`lines`, EACH, `total`). */
type OptionsFor = (
	column: string,
	...below: string[]
) => FieldOptions | undefined;

/** Holds what the computed columns of a table gave, as computeColumns says, for a formula that reads them. */
export interface WorkedOut {
	/** Holds what each holds: a duration's cells hold ms. */
	computed?: ReadonlyMap<string, ResultKind>;
	kept?: ReadonlyMap<string, FieldOptions>;
	units?: ReadonlyMap<string, Counted>;
	percents?: ReadonlyMap<string, Percents['form']>;
}

/** Gives what a formula's units and options are worked out from: a computed column's options with what it keeps itself. */
function inputsFrom(
	rows: readonly Row[],
	optionsFor: OptionsFor,
	{ computed, kept, units, percents }: WorkedOut,
	/** Gives the rows as a formula reads them (formulaCells). */
	read: () => readonly Row[]
): FormulaInputs {
	const unit = (column: string) =>
		writtenUnit(rows, column, optionsFor(column))
		?? (computed?.has(column) ? handedUnit(read(), column) : undefined)
		?? (optionsFor(column)?.sourceUnit ? undefined : units?.get(column));
	/** Says what the texts of a column are, or of a field below it, told once. */
	const told = new Map<string, ColumnTexts>();
	const textsIn = (column: string, below: string[]): ColumnTexts => {
		const options = optionsFor(column, ...below);
		if (!below.length) return textsOf(rows, column, options);
		const key = [column, ...below].join('\u0000');
		let texts = told.get(key);
		if (!texts)
			told.set(
				key,
				(texts = columnTexts(
					fieldName(column, below),
					options,
					itemsBelow(rows, column, below)
				))
			);
		return texts;
	};
	return {
		unit,
		gives: (node) => {
			const names = [...namesIn(node)];
			const raw = tableShape(telling(read(), names), names);
			const item: RecordShape = {
				kind: 'record',
				fields: new Map(
					names.map((c) => [
						c,
						computed?.get(c) === 'duration'
							? { kind: 'duration' }
							: raw.fields.get(c)!
					])
				)
			};
			return shapeOf(node, { item, row: item }).kind;
		},
		options: (column, ...below) => {
			const own = optionsFor(column, ...below);
			if (below.length) return own;
			return kept?.has(column)
				? { ...kept.get(column), ...own }
				: withoutIdleMultiplier(rows, column, own);
		},
		kind: (column) => columnKinds(rows, [column], optionsFor, computed)[0].kind,
		percentText: (column, ...below) => {
			const known = below.length ? undefined : percents?.get(column);
			if (known) return known;
			const name = fieldName(column, below);
			const options = optionsFor(column, ...below);
			const { counts, filled } = textsIn(column, below);
			const most =
				counts.percent > filled / 2
				|| (!below.length
					&& computed?.has(column)
					&& handsPercents(read(), column));
			return most && countsHundredths(name, options) ? 'whole' : undefined;
		},
		asWritten: (column, ...below) =>
			ordersAsWritten(
				fieldName(column, below),
				optionsFor(column, ...below),
				() => textsIn(column, below)
			),
		reader: (column, ...below) => {
			const name = fieldName(column, below);
			const options = optionsFor(column, ...below);
			return cellReader(
				name,
				options,
				() => textsIn(column, below),
				itemsBelow(rows, column, below)
			);
		}
	};
}

/** Names the field a path ends at: `total` for `lines[].total`. */
const fieldName = (column: string, below: readonly string[]) =>
	below.findLast((s) => s !== EACH) ?? column;

/** Walks the values at `below` in every cell of `column`. */
const itemsBelow =
	(rows: readonly Row[], column: string, below: readonly string[]): CellWalk =>
	(visit) => {
		const walk = (v: unknown, parent: Record<string, unknown>, at: number) => {
			if (at === below.length) visit(v, parent);
			else if (Array.isArray(v))
				for (const item of v)
					walk(item, parent, below[at] === EACH ? at + 1 : at);
			else if (isPlainObject(v)) walk(v[below[at]], v, at + 1);
		};
		for (const r of rows) walk(r.cells[column], r.cells, 0);
	};

/** Holds how many rows say what kind of value a column holds. */
const TOLD_BY = 200;

/** Gives the first rows, and for a column empty in all of them the first ones that fill it. */
function telling(rows: readonly Row[], columns: readonly string[]): Row[] {
	const first = rows.slice(0, TOLD_BY);
	if (rows.length <= TOLD_BY) return first;
	const out = new Set(first);
	for (const c of columns) {
		if (first.some((r) => !isEmpty(r.cells[c]))) continue;
		let found = 0;
		for (let i = TOLD_BY; i < rows.length && found < SAMPLE; i++)
			if (!isEmpty(rows[i].cells[c])) {
				out.add(rows[i]);
				found++;
			}
	}
	return [...out];
}

/** Finds the unit a column's texts state, where most of its amounts are written so: `PT45M` is a length, `9%` a percentage. */
function writtenUnit(
	rows: readonly Row[],
	column: string,
	options: FieldOptions | undefined
): Counted | undefined {
	const amounts = textAmounts(rows, column, options);
	// One duration among dates says nothing of the others.
	const kind = amounts?.most ? amounts.kind : undefined;
	if (kind === 'span') return { unit: 'ms', sure: true, span: true };
	return kind === 'percent' ? { unit: 'percent', sure: true } : undefined;
}

/** Tells whether a computed column hands on percentages written as text. */
const handsPercents = (rows: readonly Row[], column: string) =>
	handedUnit(rows, column)?.unit === 'percent';

/** Finds the unit of a computed column that hands on the texts of another, from its first. */
function handedUnit(rows: readonly Row[], column: string): Counted | undefined {
	const v = rows.find((r) => !isEmpty(r.cells[column]))?.cells[column];
	if (!(v instanceof Reading)) return undefined;
	if (v.value instanceof Duration)
		return { unit: 'ms', sure: true, span: true };
	return v.percent ? { unit: 'percent', sure: true } : undefined;
}

/** Tells whether a percentage written as text in column `name` counts as its hundredths, not in another unit it states. */
const countsHundredths = (name: string, options: FieldOptions | undefined) =>
	(toStated(name, options).percent?.(1) ?? 1) === 1;

/**
 * Builds what reads column `name`'s cells by the type they have: found by the column's cells, or forced
 * with `format`. A text in a column that states its unit counts in that unit, as its numbers do. A date not
 * written in ISO 8601 is the day or the moment its cell shows (DateReading).
 */
function cellReader(
	name: string,
	options: FieldOptions | undefined,
	/** Says what the column's texts are, from all of them: asked once a text that may be an amount is met. */
	textsIn: () => ColumnTexts,
	/** Walks the column's cells, to tell whether they write dates in one way: asked once a date is met. */
	walk: CellWalk
): CellReader {
	let texts: ColumnTexts | undefined;
	let mixed: boolean | undefined;
	// Forced to text, a number joins as one; it still counts wherever a number is asked for.
	const asText = options?.format === 'text';
	const stated = toStated(name, options);
	const hundredths = countsHundredths(name, options);
	const dates = shownDateReader(keyWords(name), options);
	const dated = (v: string | number | bigint, date: ReadDate) => {
		mixed ??= writesSeveralWays(walk, dates!);
		return new DateReading(v, dateOf(date), mixed);
	};
	return (v, cells) => {
		if (typeof v === 'number' || typeof v === 'bigint') {
			if (asText)
				return typeof v === 'number'
					? new Reading(String(v), v, { adds: false })
					: v;
			const date = dates?.(v);
			return date ? dated(v, date) : v;
		}
		if (typeof v !== 'string') return v;
		if (dates && mayWriteDate(v)) {
			// Formulas read ISO 8601 as it is.
			if (ISO_DATE.test(v)) return inSourceZone(v, options ?? {}) ?? v;
			const date = dates(v);
			if (date) return dated(v, date);
		}
		if (!mayWriteAmount(v)) return v;
		texts ??= textsIn();
		const amount = texts.read(v, cells);
		if (!amount)
			return options?.unread && isUnreadNumber(v)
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
		return new Reading(v, currency ? new Money(n, currency) : n, {
			adds: !amount.joins
		});
	};
}

/** Gives a cell's date as formulas hold one; a time with no zone is its wall clock. */
const dateOf = ({ ms, time, zoned }: ReadDate) =>
	time ? new Moment(ms, !zoned) : new Day(Math.floor(ms / DAY_MS));

/** Holds the sizes between which a number that is a date writes it one way. */
const DATE_SIZES = [1e8, 1e11, 1e13, 1e14, 1e17, Infinity];

/** Tells whether a column's cells write dates in more than one way: `2024-02-10` beside `20240301`. */
function writesSeveralWays(
	walk: CellWalk,
	read: (v: unknown) => ReadDate | undefined
): boolean {
	let first: string | undefined;
	let several = false;
	// Sizes looked at: a million seconds are all of one, and only a new one is read.
	const sizes = new Set<number>();
	walk((v) => {
		if (several) return;
		const isText = typeof v === 'string';
		if (isText && !mayWriteDate(v)) return;
		const n = Number(v);
		// Digits of a day, seconds, milliseconds, a day with its time, microseconds, nanoseconds; NaN for a text.
		const size = DATE_SIZES.findIndex((s) => n < s);
		const kind = Number.isNaN(n) ? NaN : size;
		if (sizes.has(kind)) return;
		const date = read(v);
		// One that is no date says nothing of the others of its size.
		if (!date) return;
		sizes.add(kind);
		const way =
			new DateReading(v as string | number | bigint, dateOf(date)).way
			?? 'text';
		first ??= way;
		several = way !== first;
	});
	return several;
}

/** Tells whether a text may write a date, by its length and first character: a digit, or the slash of `/Date(`. */
function mayWriteDate(s: string): boolean {
	if (s.length < 7) return false;
	const c = s.charCodeAt(0);
	return (c >= 48 && c <= 57) || c === 47;
}

/** Lists the names a part of a formula reads. */
function* namesIn(node: Node): Generator<string> {
	if (node.type === 'name' || node.type === 'field') yield node.name;
	for (const n of childrenOf(node)) yield* namesIn(n);
}

/**
 * Says what a formula that picks between an amount and numbers written in it gives where the item has no amount: the
 * currency and scale the amount would have had. Undefined where it may give another number of the data, a percentage.
 */
function amountOf(node: Node, inputs: FormulaInputs): AmountIn | undefined {
	const parts = alternatives(node);
	const own = parts.filter((n) => !givesWritten(n));
	if (own.length === parts.length) return undefined;
	const holds = own.map((n) => inputs.gives(n));
	if (!holds.includes('money') || holds.some((k) => k === 'number'))
		return undefined;
	const [path] = own
		.flatMap((n) => fieldsIn(n, []))
		.filter((p) =>
			namesAmount(keyWords(p.at(-1)!), inputs.options(p[0], ...p.slice(1)))
		);
	if (path?.length !== 1) return undefined;
	const [name] = path;
	const options = inputs.options(name);
	return (cells) => {
		const currency = currencyIn(name, cells, options);
		return currency
			? { currency, per: unitsPerWhole(keyWords(name), cells, currency) }
			: undefined;
	};
}

/** Compiles a formula for a table, with what its columns' units make of it, and what its numbers count in. */
function compileCounted(
	text: string,
	o: CompileOptions,
	inputs: FormulaInputs
): {
	formula: ReturnType<typeof compileFormula>;
	counted?: Counted;
	form?: Percents['form'];
	amountIn?: AmountIn;
} {
	let counted: Counted | undefined;
	let form: Percents['form'] | undefined;
	let amountIn: AmountIn | undefined;
	const formula = compileFormula(text, {
		...o,
		planUnits: (node) => {
			const plan = planUnits(node, inputs);
			const { result, fields } = plan;
			counted = result;
			form = plan.percents?.form;
			amountIn = amountOf(node, inputs);
			return {
				...plan,
				readers: new Map(
					[...fields].map(([n, [column, ...below]]) => [
						n,
						inputs.reader(column, ...below)
					])
				)
			};
		}
	});
	return {
		formula,
		...(counted && { counted }),
		...(form && { form }),
		...(amountIn && { amountIn })
	};
}

/** Holds how many filled values decide whether a number column is money with its currency beside it. */
const SAMPLE = 50;

/**
 * Finds the number columns that are amounts whose currency sits in another field (`total` beside
 * `currency`), as formatting reads them: a formula reads those as money.
 */
function moneyColumns(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor
): { column: string; options?: FieldOptions }[] {
	const out: { column: string; options?: FieldOptions }[] = [];
	for (const column of columns) {
		const options = optionsFor(column);
		const words = keyWords(column);
		const last = words.at(-1) ?? '';
		if (
			!namesAmount(words, options)
			|| CENTS_LAST.has(last)
			|| MICROS_LAST.has(last)
		)
			continue;
		let seen = 0;
		let money = true;
		for (const r of rows) {
			const v = r.cells[column];
			if (v === null || v === undefined) continue;
			if (!isFiniteNumber(v) || !currencyIn(column, r.cells, options)) {
				money = false;
				break;
			}
			if (++seen >= SAMPLE) break;
		}
		if (money && seen) out.push({ column, options });
	}
	return out;
}

/**
 * Finds the number columns the table shows as dates from epoch seconds or milliseconds (`time`,
 * `createdAt`): a formula reads those as moments, one less another a length of time. A number that shows as a
 * date in any other column is read by cellReader.
 */
function momentColumns(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor
): string[] {
	return columns.filter((column) => {
		const words = keyWords(column);
		if (!namesMoment(words)) return false;
		const options = optionsFor(column);
		// Forced to something else it still counts as a moment.
		const shown = shownDateReader(words, options);
		let seen = 0;
		for (const r of rows) {
			const v = r.cells[column];
			if (v === null || v === undefined) continue;
			// Text in it (a typo, a note) stays text; every number must read as a date.
			if (!isFiniteNumber(v)) continue;
			const at = toDate(v);
			if (!at || (shown && shown(v)?.ms !== at.getTime())) return false;
			if (++seen >= SAMPLE) break;
		}
		return seen > 0;
	});
}

/** Finds the columns whose `sourceZone` option names the zone their times were written in. */
const sourceZoneColumns = (
	columns: readonly string[],
	optionsFor: OptionsFor
): { column: string; options: FieldOptions }[] =>
	columns.flatMap((column) => {
		const options = optionsFor(column);
		return options?.sourceZone ? [{ column, options }] : [];
	});

/** Builds the readers of the columns formulas read, `reads`: the others are never looked at. */
const readersOf = (
	rows: readonly Row[],
	columns: readonly string[],
	reads: ReadonlySet<string>,
	optionsFor: OptionsFor
) =>
	columns
		.filter(
			(c) =>
				reads.has(c)
				&& (optionsFor(c)?.format === 'text'
					|| optionsFor(c)?.format === 'date'
					|| namesMoment(keyWords(c))
					|| rows.some((r) => typeof r.cells[c] === 'string'))
		)
		.map((column) => ({
			column,
			read: cellReader(
				column,
				optionsFor(column),
				() => textsOf(rows, column, optionsFor(column)),
				itemsBelow(rows, column, [])
			)
		}));

/** Lists the names formulas read, those of a list's items among them. */
const readBy = (formulas: Iterable<string>): ReadonlySet<string> =>
	new Set([...formulas].flatMap((f) => [...namesIn(parseFormula(f).node)]));

/** Gives the rows that tell what each column holds (telling), with their texts as a formula reads them. */
export function readSample(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor
): Row[] {
	const first = telling(rows, columns);
	const texts = readersOf(rows, columns, new Set(columns), optionsFor);
	return first.map((r) => ({
		key: r.key,
		cells: formulaCells(r.cells, [], [], [], [], texts)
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

/**
 * Gives the cells a formula reads: an amount whose currency sits beside it as money, a moment named
 * so as an ISO moment, a time with no zone as the moment it is in the zone `sourceZone` names, a
 * computed duration's ms as a duration.
 */
function formulaCells(
	cells: Record<string, unknown>,
	money: readonly { column: string; options?: FieldOptions }[],
	moments: readonly string[],
	sourceZones: readonly { column: string; options: FieldOptions }[],
	durations: readonly string[] = [],
	texts: readonly { column: string; read: CellReader }[] = []
): Record<string, unknown> {
	let out = cells;
	if (money.length || moments.length || sourceZones.length || durations.length)
		out = { ...cells };
	if (out !== cells) rememberGiven(out, cells);
	for (const column of durations) {
		const ms = cells[column];
		if (isFiniteNumber(ms)) out[column] = new Duration(ms);
	}
	for (const column of moments) {
		const d = isFiniteNumber(cells[column]) ? toDate(cells[column]) : undefined;
		if (d) out[column] = d.toISOString();
	}
	for (const { column, options } of sourceZones) {
		const v = cells[column];
		const at = typeof v === 'string' ? inSourceZone(v, options) : undefined;
		if (at) out[column] = at;
	}
	for (const { column, options } of money) {
		const amount = cells[column];
		const currency =
			isFiniteNumber(amount) && currencyIn(column, cells, options);
		if (!currency) continue;
		const per = unitsPerWhole(keyWords(column), cells, currency);
		out[column] =
			per === 1 ? { amount, currency } : new Money(amount, currency, per);
	}
	for (const { column, read } of texts) {
		const v = cells[column];
		// What was read above stays: a moment, an amount beside its currency.
		if (out[column] !== v) continue;
		const reading = read(v, cells);
		if (reading === v) continue;
		// Copied only where a cell reads as something else, and not remembered: a Reading holds its text.
		if (out === cells) out = { ...cells };
		out[column] = reading;
	}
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

/**
 * Says for how many items a formula that ran failed, with the first of them, and the fields it reads
 * that `known` lacks; undefined when it failed for none and reads only known fields.
 */
function runProblem(
	name: string,
	text: string,
	rows: readonly Row[],
	run: { errors: Map<number, FormulaFault>; stopped: boolean },
	reads: readonly string[],
	known: ReadonlySet<string>
): FormulaProblem | undefined {
	const unknown = unknownNames(reads, known);
	if (!run.errors.size && !run.stopped && !unknown.length) return undefined;
	const first = run.errors.entries().next().value;
	return {
		name,
		formula: text,
		failed: run.errors.size,
		...(first && { example: { key: rows[first[0]].key, fault: first[1] } }),
		alike: first ? countAlike(run.errors.values(), first[1]) : 0,
		stopped: run.stopped,
		...(unknown.length && { unknown })
	};
}

/**
 * Gives the rows as a formula reads them, in a table whose computed columns are worked out: a computed
 * column as its formula gave it (`computed` says which hold a duration's ms), not as its name suggests.
 */
function formulaInputs(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor,
	computed: ReadonlyMap<string, ResultKind>,
	/** Holds the columns formulas read; the cells of the others stay as they are. */
	reads: ReadonlySet<string>
): Row[] {
	const plain = columns.filter((c) => !computed.has(c));
	const money = moneyColumns(rows, plain, optionsFor);
	const moments = momentColumns(rows, plain, optionsFor);
	const sourceZones = sourceZoneColumns(plain, optionsFor);
	const durations = [...computed].flatMap(([c, k]) =>
		k === 'duration' ? [c] : []
	);
	const texts = readersOf(rows, plain, reads, optionsFor);
	return rows.map((r) => ({
		key: r.key,
		cells: formulaCells(r.cells, money, moments, sourceZones, durations, texts)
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
	const unit = own?.sourceUnit;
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
	optionsFor: OptionsFor,
	o: FormulaOptions = {}
): ComputedColumns {
	const entries = Object.entries(compute);
	const added: ColumnKey[] = [];
	const kinds = new Map<string, ResultKind>();
	const reads = new Map<string, string[]>();
	const kept = new Map<string, FieldOptions>();
	const units = new Map<string, Counted>();
	const percents = new Map<string, Percents['form']>();
	const problems: FormulaProblem[] = [];
	const known = new Set(columns);
	// What the formulas read, set once one can run.
	let inputs: readonly Row[] = rows;
	const inputsOf = inputsFrom(
		rows,
		optionsFor,
		{ computed: kinds, kept, units, percents },
		() => inputs
	);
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
			kinds,
			reads,
			kept,
			units,
			percents,
			problems
		};
	}
	const out = rows.map((r) => ({
		key: r.key,
		cells: copyKeepingWritten(r.cells)
	}));
	const money = moneyColumns(rows, columns, optionsFor);
	const moments = momentColumns(rows, columns, optionsFor);
	const sourceZones = sourceZoneColumns(columns, optionsFor);
	const texts = readersOf(
		rows,
		columns,
		readBy(Object.values(compute)),
		optionsFor
	);
	// What the formulas read: the money columns as money, moments as moments, the computed columns as
	// their formulas gave them, so a duration held in ms still reads as a duration.
	inputs = out.map((r) => {
		const cells = formulaCells(r.cells, money, moments, sourceZones, [], texts);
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
		const { formula, counted, form, amountIn } = compileCounted(
			text,
			o,
			inputsOf
		);
		const f = 'error' in formula ? first : formula;
		asOf ??= f.asOf;
		const run = computeColumn(inputs, f, o.budgetMs, amountIn);
		const own = optionsFor(name);
		const mask = own?.mask;
		const gives = quotientKind(text, run.kind, inputsOf);
		const result = resultUnit(gives, counted);
		const inOwn = ownUnit(gives, result, own);
		const holds = inOwn.kind ?? gives;
		run.values.forEach((worked, i) => {
			const v = inOwn.convert ? converted(worked, inOwn.convert) : worked;
			// An empty result, or a failure, leaves the item without the field: nothing wrote null there.
			const hidden = mask && !isEmpty(v) ? maskOne(v, mask) : undefined;
			if (v !== null) out[i].cells[name] = hidden ?? v;
			// A formula after it reads the mask, as it does a masked field of the data.
			inputs[i].cells[name] =
				hidden ?? (holds === run.kind && !inOwn.convert ? run.given[i] : v);
		});
		added.push(columnKey(name));
		const kind = mask ? 'text' : holds;
		kept.set(name, {
			...keptOptions(text, kind, inputsOf, counted),
			// Held in the column's own unit, it is a plain number that shows as the span it is.
			...(gives === 'duration' && kind === 'number' && { format: 'duration' })
		});
		if (!mask && inOwn.counted) units.set(name, inOwn.counted);
		// What was added to a percentage is out of sight where the column is read.
		if (!mask && !inOwn.convert && form)
			percents.set(name, form === 'whole' ? form : 'unsure');
		kinds.set(name, kind);
		reads.set(name, f.reads);
		const problem = runProblem(name, text, rows, run, f.reads, known);
		if (problem) problems.push(problem);
		known.add(name);
	}
	return {
		rows: out,
		columns: added,
		kinds,
		reads,
		kept,
		units,
		percents,
		problems,
		...(asOf && { asOf })
	};
}

/**
 * Finds the columns whose `link` formula reads a field no column has: it gives no link for any item.
 * A formula that doesn't compile is left out, as reading the aui file already says why.
 */
export function linkProblems(
	columns: readonly string[],
	optionsFor: OptionsFor
): FormulaProblem[] {
	const known = new Set(columns);
	return columns.flatMap((name) => {
		const formula = optionsFor(name)?.link;
		if (typeof formula !== 'string') return [];
		const f = compileLink(formula);
		if ('error' in f) return [];
		const unknown = unknownNames(f.reads, known);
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
	/** Holds the options its column would keep from the columns it reads (keptOptions). */
	kept?: FieldOptions;
	/** Lists the fields it reads. */
	reads: string[];
	/** Lists the fields it reads that no column has, each with the closest column; absent when none. */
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
 * Says what each column holds as a formula reads it (`number`, `day`, `money`, `text`…), from the
 * first rows that fill it: a computed column by what its formula gives. `optionsFor`: the columns' options, which
 * may force a type.
 */
export function columnKinds(
	rows: readonly Row[],
	columns: readonly string[],
	optionsFor: OptionsFor,
	computed: ReadonlyMap<string, ResultKind> = new Map()
): { name: string; kind: string }[] {
	const shape = tableShape(readSample(rows, columns, optionsFor), columns);
	return columns.map((name) => ({
		name,
		kind: computed.get(name) ?? shape.fields.get(name)?.kind ?? 'any'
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
	optionsFor: OptionsFor,
	o: FormulaOptions & {
		first?: number;
		/** Asks for every item's value, in order. */
		every?: boolean;
	} & WorkedOut = {}
): FormulaTrial {
	const computed = o.computed ?? new Map<string, ResultKind>();
	const listed = columnKinds(rows, columns, optionsFor, computed);
	let inputs: Row[] | undefined;
	const read = () =>
		(inputs ??= formulaInputs(
			rows,
			columns,
			optionsFor,
			computed,
			readBy([text])
		));
	const inputsOf = inputsFrom(rows, optionsFor, o, read);
	const { formula: f, counted, amountIn } = compileCounted(text, o, inputsOf);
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
	const run = computeColumn(read(), f, o.budgetMs, amountIn);
	const values: FormulaTrial['values'] = [];
	for (let i = 0; i < rows.length && (o.every || values.length < first); i++)
		if (o.every || !run.errors.has(i))
			values.push({ key: rows[i].key, value: run.values[i] });
	const unknown = unknownNames(f.reads, new Set(columns));
	const kind = quotientKind(text, run.kind, inputsOf);
	const kept = keptOptions(text, kind, inputsOf, counted);
	const unit = resultUnit(kind, counted)?.unit;
	return {
		columns: listed,
		kind,
		...(unit && { unit }),
		...(Object.keys(kept).length && { kept }),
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
function holds(written: unknown, given: unknown): boolean {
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

/** Finds what a column of the data states its numbers count in. */
function statedBy(name: string, inputs: FormulaInputs): Counted | undefined {
	const options = inputs.options(name);
	const stated = columnUnit(name, options);
	return (
		stated && {
			...stated,
			sure: true,
			...(multiplierOf(options) !== undefined && { scaled: true as const })
		}
	);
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
	let inputs: Row[] | undefined;
	let out: Row[] | undefined;
	const read = () =>
		(inputs ??= formulaInputs(
			rows,
			columns,
			optionsFor,
			o.computed ?? new Map(),
			// The checked columns too: their cells are held against what the formulas give.
			new Set([...Object.keys(check), ...readBy(Object.values(check))])
		));
	const inputsOf = inputsFrom(rows, optionsFor, o, read);
	for (const [name, text] of Object.entries(check)) {
		const {
			formula: f,
			counted,
			amountIn
		} = known.has(name) ? compileCounted(text, o, inputsOf) : {};
		if (!f || 'error' in f) {
			problems.push(compileProblem(name, text, f, 'no_column'));
			continue;
		}
		const run = computeColumn(read(), f, o.budgetMs, amountIn);
		const differ = new Map<RowKey, unknown>();
		const filled = new Set<RowKey>();
		// On a column of true and false, true or false is what the cell should hold.
		const condition =
			run.kind === 'boolean'
			&& !rows.some((r) => typeof r.cells[name] === 'boolean');
		const held = inputsOf.unit(name) ?? statedBy(name, inputsOf);
		const gives = resultUnit(quotientKind(text, run.counts, inputsOf), counted);
		const joins = checkUnits(name, text, held, gives);
		const asWritten = inputsOf.asWritten(name);
		const inWords = writtenUnit(rows, name, optionsFor(name));
		const hasUnit = gives !== undefined;
		const toMs =
			held && !held.scaled ? unitConverter(held.unit, 'ms') : undefined;
		run.values.forEach((worked, i) => {
			const counts =
				run.given[i] instanceof Reading ? typed(run.given[i]) : worked;
			if (joins?.fault && countOf(counts) !== undefined)
				run.errors.set(i, joins.fault);
			const given = joins?.convert ? converted(counts, joins.convert) : worked;
			if (given === null || run.errors.has(i)) return;
			if (condition) {
				if (given === false) differ.set(rows[i].key, false);
				return;
			}
			const written = rows[i].cells[name];
			if (written === undefined || written === null || written === '') {
				out ??= rows.map((r) => ({
					key: r.key,
					cells: copyKeepingWritten(r.cells)
				}));
				out[i].cells[name] = asWrittenIn(inWords, given, hasUnit);
				filled.add(rows[i].key);
			} else if (
				!holds(written, given)
				&& !agrees(
					read()[i].cells[name],
					joins?.convert ? given : run.given[i],
					hasUnit,
					toMs,
					asWritten
				)
			)
				differ.set(rows[i].key, asWrittenIn(inWords, given, hasUnit));
		});
		checks.set(name, { formula: text, condition, differ, filled });
		const problem = runProblem(name, text, rows, run, f.reads, known);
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
