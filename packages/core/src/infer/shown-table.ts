// Reads a value as shown in the page's table: whether it shows as a table at all, and the columns its
// options add (pulled-up fields, then converted money, then formulas), as ColumnModel builds them.
// What reads a document the way the page does (the report, the data copy with added fields) starts here.
import { placeCellLooks } from './place-cell-looks';
import { entriesInOrder } from './values/key-order';
import {
	checkColumns,
	computeColumns,
	linkProblems,
	placeComputed,
	type ColumnCheck,
	type ComputedColumns,
	type FormulaOptions,
	type FormulaProblem
} from './formula/table';
import type { ResultKind } from './formula/run';
import {
	addConvertedColumns,
	withConversions,
	type Conversion
} from './values/convert';
import { columnUnit } from './values/column-unit';
import { isPlainObject } from './guards';
import {
	EACH,
	layered,
	resolveOptions,
	type FieldOptions,
	type AuiOptions,
	type Path
} from './aui';
import { asShown } from './as-shown';
import {
	fillAddedColumns,
	addedColumnsFromOptions,
	withAddedColumns
} from './added-columns';
import type { ColumnKey, Row, Shape } from './shape';
import { shapeView, viewsOf } from './views';

/** Limits how deep nesting is searched for tables: none sits this deep. */
const MAX_TABLE_DEPTH = 500;

/** Gives each place's option, the page's over `under`'s. */
export type OptionsAt = (path: Path) => FieldOptions | undefined;

/** Describes where a value sits, as a walk looking for the page's tables meets it. */
export interface TablePlace {
	path: (string | number)[];
	/** Names the field the value is under; a list's item has none. */
	key: string | undefined;
	parent: unknown;
	depth: number;
}

/** Returns the place of a document's top value; `at` is where it sits in the document it was selected from. */
export function topPlace(at: Path = []): TablePlace {
	const last = at.at(-1);
	return {
		path: [...at],
		key: typeof last === 'string' ? last : undefined,
		parent: undefined,
		depth: 0
	};
}

/** Tells whether a table may be at `v` or inside it: an object or a list, nested no deeper than any table sits. */
export function mayHoldTables(
	v: unknown,
	place: TablePlace
): v is unknown[] | Record<string, unknown> {
	return (
		place.depth <= MAX_TABLE_DEPTH && (Array.isArray(v) || isPlainObject(v))
	);
}

/** Lists the values `v` holds, each with its field or index and its place, for a walk to go on into. */
export function innerPlaces(
	v: unknown[] | Record<string, unknown>,
	place: TablePlace
): [string | number, unknown, TablePlace][] {
	const entries: [string | number, unknown][] = Array.isArray(v)
		? v.map((x, i) => [i, x])
		: entriesInOrder(v);
	return entries.map(([k, x]) => [
		k,
		x,
		{
			path: [...place.path, k],
			key: typeof k === 'string' ? k : undefined,
			parent: v,
			depth: place.depth + 1
		}
	]);
}

/**
 * Reads `value` as the viewer does (asShown: masks applied, wrappers unwrapped, `$ref`s resolved), and
 * gives the option at each place. `under` is a schema's options and a YAML file's comments, which
 * `options` override. `at` is where `value` sits in the document it was selected from, so masks and
 * other options by path still apply. `ids` holds each `$id`'s target, as the page has it.
 */
export function readAsShown(
	value: unknown,
	auiOptions: AuiOptions,
	under?: AuiOptions,
	at: Path = []
): {
	doc: unknown;
	ids: Map<string, unknown>;
	/** Holds the options with a markdown file's blocks named in them (`$.blocks.sales`) at their places. */
	auiOptions: AuiOptions;
	optionsAt: OptionsAt;
} {
	const shown = asShown(
		placeCellLooks(value, at, under, auiOptions),
		auiOptions,
		{ path: at }
	);
	const placed = shown.auiOptions;
	return {
		doc: shown.doc.value,
		ids: shown.doc.ids,
		auiOptions: placed,
		optionsAt: (path) =>
			path.length === 0
				? layered(under?.['$'], placed['$'])
				: layered(resolveOptions(under, path), resolveOptions(placed, path))
	};
}

/**
 * Tells whether a column is a .NET `$id` the page leaves out: it only exists for `$ref`s to find,
 * and links name their target instead. `ids` holds the document's, from readAsShown or the page.
 */
export const isIdColumn = (column: string, ids: Map<string, unknown>) =>
	column === '$id' && ids.size > 0;

/**
 * Names the unit the numbers of a column count in, as `report` and the copy with added fields say it: its
 * option's, what a computed column's formula gives (`units`), else what its name states.
 */
export const unitOfColumn = (
	column: string,
	options: FieldOptions | undefined,
	units: ComputedColumns['units'] | undefined
): string | undefined =>
	options?.sourceUnit
	?? units?.get(column)?.unit
	?? columnUnit(column, options)?.unit;

export interface ShownTable {
	shape: Extract<Shape, { kind: 'table' }>;
	fieldOptions: FieldOptions | undefined;
	/** Lists the data's columns with the pulled-up fields among them, before any conversion. */
	ordered: ColumnKey[];
	/** Holds the columns the options convert, by column. */
	conversions: Map<string, Conversion>;
	/** Holds every row with the added and converted fields. */
	rows: Row[];
	/** Holds each converted column, by the column it converts. */
	converted: Map<string, ColumnKey>;
	/** Lists every column, in the table's order; the `compute` option's last. */
	columns: ColumnKey[];
	/** Holds each column the `compute` option adds, with what its formula gives. */
	computed: Map<string, ResultKind>;
	/** Holds the options each computed column keeps from the columns it reads. */
	kept: Map<string, FieldOptions>;
	/** Says what each computed column's numbers count in, where that is known. */
	units: ComputedColumns['units'];
	/** Says which computed columns count the hundredths of percentages written as text. */
	percents: ComputedColumns['percents'];
	/** Holds what the `check` option's formulas found, by the column each checks. */
	checks: Map<string, ColumnCheck>;
	/** Lists what went wrong with the `compute` and `check` options' formulas. */
	formulaProblems: FormulaProblem[];
}

/**
 * Finds the table `value` shows as at `path`, or undefined when it shows some other way: a plugin's
 * view in its place, a comparison, not a table at all, or a pivot.
 */
export function shownTable(
	value: unknown,
	key: string | undefined,
	parent: unknown,
	path: Path,
	optionsAt: OptionsAt,
	/** Gives the formulas' clock: `today()`, `now()`, and the display time zone. */
	clock?: FormulaOptions
): ShownTable | undefined {
	const fieldOptions = optionsAt(path);
	const views = viewsOf(value, {
		key,
		parent,
		fieldOptions,
		at: path,
		titleAt: (list) => optionsAt(list)?.title
	});
	// A plugin's view or a comparison drawn in its place hides the data.
	if (views[0].kind !== 'shape' && views[0].data === 'none') return undefined;
	const { shape } = shapeView(views);
	if (shape.kind !== 'table' || shape.pivot) return undefined;

	const addedColumns = addedColumnsFromOptions(fieldOptions, shape.columns);
	const filled = fillAddedColumns(shape.rows, addedColumns);
	const ordered = withAddedColumns(shape.columns, addedColumns);
	const conversions = new Map<string, Conversion>();
	for (const c of ordered) {
		const convert = optionsAt([...path, EACH, c])?.convert;
		if (convert) conversions.set(c, convert);
	}
	const converted = addConvertedColumns(filled.rows, conversions, (c) =>
		optionsAt([...path, EACH, c])
	);
	const columns = withConversions(ordered, converted.columns);
	const computed = fieldOptions?.compute
		? computeColumns(
				converted.rows,
				columns,
				fieldOptions.compute,
				(c, ...below) => optionsAt([...path, EACH, c, ...below]),
				clock
			)
		: undefined;
	const all = computed
		? placeComputed(columns, computed.columns, computed.reads)
		: columns;
	const checked = fieldOptions?.check
		? checkColumns(
				computed?.rows ?? converted.rows,
				all,
				fieldOptions.check,
				(c) => optionsAt([...path, EACH, c]),
				{
					...clock,
					computed: computed?.kinds,
					kept: computed?.kept,
					units: computed?.units,
					percents: computed?.percents
				}
			)
		: undefined;
	return {
		shape,
		fieldOptions,
		ordered,
		conversions,
		rows: checked?.rows ?? computed?.rows ?? converted.rows,
		converted: converted.columns,
		columns: all,
		computed: computed?.kinds ?? new Map(),
		kept: computed?.kept ?? new Map(),
		units: computed?.units ?? new Map(),
		percents: computed?.percents ?? new Map(),
		checks: checked?.checks ?? new Map(),
		formulaProblems: [
			...(computed?.problems ?? []),
			...(checked?.problems ?? []),
			...linkProblems(all, (c) => optionsAt([...path, EACH, c]))
		]
	};
}
