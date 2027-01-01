// Reports what the page counts, as data: each table's items, the items the filters its options set keep, the totals
// its options ask for and its groups with the chart's measure. Each table is a TableState, the state the
// page's TableView draws, read instead of drawn; the groups are GroupedTable's, through the same functions
// (table-figures.ts). So an agent that quotes these numbers quotes what the page shows.
import { unitName } from '@arbitrary-ui/core/infer/values/unit-beside';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	columnKinds,
	tryFormula,
	type FormulaOptions,
	type FormulaProblem,
	type FormulaTrial
} from '@arbitrary-ui/core/infer/formula/table';
import { formulaClock } from '@arbitrary-ui/core/infer/formula/compile';
import { problemText } from '@arbitrary-ui/core/infer/formula/words';
import {
	EACH,
	matches,
	matchingKeys,
	measureParts,
	parsePattern,
	pathPattern,
	writtenMeasure,
	type FieldOptions,
	type AuiOptions,
	type Path,
	type ItemNotes
} from '@arbitrary-ui/core/infer/aui';
import {
	unknownNameText,
	type UnknownName
} from '@arbitrary-ui/core/infer/closest-name';
import {
	namedColumns,
	unknownColumns,
	type OwnKeys,
	type UnknownColumn
} from '@arbitrary-ui/core/infer/column-names';
import { placesMatching } from '@arbitrary-ui/core/infer/unnest';
import { readied } from '@arbitrary-ui/core/infer/as-shown';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { nameBlockPattern } from '@arbitrary-ui/core/infer/markdown/markdown-options';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { shapeView, viewsOf } from '@arbitrary-ui/core/infer/views';
import { isInternalKey, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import {
	translationsFound,
	type TranslationsFound
} from '@arbitrary-ui/core/infer/placeholders';
import { formulaAt } from '@arbitrary-ui/core/infer/values/cell-looks';
import { currencyIn } from '@arbitrary-ui/core/infer/values/money';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	innerPlaces,
	isIdColumn,
	mayHoldTables,
	readAsShown,
	shownTable,
	topPlace,
	unitOfColumn,
	type OptionsAt,
	type TablePlace
} from '@arbitrary-ui/core/infer/shown-table';
import {
	aggregate,
	amountReader,
	readsForChart,
	readsOver,
	commonFields,
	GROUP_COUNT,
	GROUP_ROWS,
	leftOutOf,
	type Aggregate,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { showsInZone } from '@arbitrary-ui/core/infer/values/shown-time';
import { columnScale } from '@arbitrary-ui/core/infer/shown-amounts';
import type { RenderSettings } from './render/context';
import {
	scatterPoints,
	timesIn,
	whyNoDots,
	type NoDots
} from './render/charts/scatter-points';
import {
	aggregatedColumns,
	groupBucket,
	groupedRows,
	totalText
} from './render/table/table-figures';
import { tilesLeaveOut } from './render/tile-image';
import { settingsApart, TableState } from './render/table/table-state.svelte';
import { everyRowPattern } from './render/view-edits';
import { own as ownEntry } from '@arbitrary-ui/core/infer/record';
/** Holds a number twice: the plain number, and as shown. */
export interface Figure {
	value: unknown;
	text: string;
	/**
	 * Says how much one number of `value` stands for, where `text` shows it scaled: the column's `multiplier`, or 0.01
	 * for amounts in cents; by currency where they differ.
	 */
	multiplier?: number | Record<string, number>;
	/** Names the unit `value` counts in, where the column states one: `ms`, `percent`, `bytes`, `kilogram`. */
	unit?: string;
	/** Counts the filled cells the figure leaves out, as they hold no amount: unset where it counts every one. */
	leftOut?: number;
}

export interface ReportTotal extends Figure {
	column: string;
	label: string;
	aggregate: Aggregate;
}

export interface ReportGroup {
	/** Holds the group's value as the page heads it: the value, or its period ("March 2026"). */
	label: string;
	items: number;
	/** Holds the chart's bar or slice for this group: the measure's sum, or the item count. */
	measure: Figure;
	totals: ReportTotal[];
}

export interface ReportCheck {
	column: string;
	formula: string;
	/** Says the formula is a condition the items must meet, not what the cell should hold. */
	condition?: true;
	/** Counts the items whose cell holds something else than the formula gives; for a condition, those that don't meet it. */
	differ: number;
	/** Says how much one number of `first` stands for, as a total's does. */
	multiplier?: number | Record<string, number>;
	/** Names the unit `first` gives its numbers in, where the column states one. */
	unit?: string;
	/** Counts the items whose empty cell shows what the formula gives. */
	filled: number;
	/** Gives the first item that differs: what its cell holds, and what the formula gives. */
	first?: { key: string | number; written: unknown; expected: unknown };
}

export interface ReportTable {
	/**
	 * Says where the table sits: `$` for the document, `$.orders` for a list inside it, `$.blocks.sales`
	 * for a markdown file's block by its name (its place, `$.blocks[3].value`, when it has none).
	 */
	path: string;
	items: number;
	/** Counts the items the filters the options set keep; what the totals and groups count. */
	shown: number;
	/**
	 * Names the time zone the figures go by, where one depends on it: a filter, a group or a total of moments, or of
	 * days a formula takes from them. The same data may give others in another zone.
	 */
	timeZone?: string;
	/**
	 * Lists the table's columns as options and formulas name them, with what each holds as a formula
	 * reads it, and the heading the options give it, if any. `made` marks the app's own column of an object's
	 * keys (`key`) or values (`value`): it is no field, so no option or formula names it.
	 */
	columns: { name: string; kind: string; label?: string; made?: true }[];
	/** Lists the columns the options filter, and how (as the options write it). */
	filters: { column: string; filter: unknown }[];
	/** Lists what went wrong with the `compute` and `check` options' formulas: a mistake in one, or items it failed for. */
	formulaProblems?: FormulaProblem[];
	/** Lists what each formula of the `check` option found on its column. */
	checks?: ReportCheck[];
	/** Holds the notes on the table's items, by each item's key, as the options write them. */
	notes?: ItemNotes;
	totals: ReportTotal[];
	/** Says which options the page ignores on this table, and which formulas have a mistake or read a column it lacks. */
	warnings?: string[];
	groups?: {
		by: string;
		label: string;
		/** Names the period a date column groups by: the one the options set, or the one the page picks from the dates' span. */
		period?: string;
		chart?: string;
		/**
		 * Says what each group's `measure` is: `count`, the column summed, or `{ column, currency }` for
		 * its amounts in one currency alone, as the options write it.
		 */
		measure: ReturnType<typeof writtenMeasure>;
		list: ReportGroup[];
	};
}

/**
 * Lists every table the page shows at the top of the document's nesting (a table inside a table's rows
 * is the reader's to open, one row at a time, and is not reported), with what it counts. A markdown
 * file's tables are its front matter's, its tables and its data blocks', each by its name.
 * `value` is the document as read; `options` and `schemaOptions` as on the page; `at`, where
 * `value` sits in the document it was selected from (`--select`), so options by path still apply.
 */
export function reportOf(
	value: unknown,
	auiOptions: AuiOptions,
	format: FormatOptions,
	schemaOptions?: AuiOptions,
	at: Path = []
): ReportTable[] {
	return documentReport(value, auiOptions, format, schemaOptions, at).tables;
}

/** Holds a value outside the document's tables, by its path: a field beside them, as the document reads it. */
export interface ReportField {
	path: string;
	value: unknown;
}

/** Holds what a comparison of translations lacks and gets wrong, by its path. */
export type ReportTranslations = { path: string } & TranslationsFound;

/** Caps the fields a report lists: a document with no table may hold thousands. */
const FIELDS_LISTED = 50;
/** Caps a field's text in a report; longer text ends in `…`. */
const FIELD_TEXT = 80;

/**
 * Reports the whole document: its tables (reportOf), and the values outside them (`fields`), such
 * as a CSV file's `key;value` lines above its table, the first FIELDS_LISTED of them, with how many
 * more there are. A markdown file's text isn't listed: its blocks are what it holds.
 */
export function documentReport(
	value: unknown,
	auiOptions: AuiOptions,
	format: FormatOptions,
	schemaOptions?: AuiOptions,
	at: Path = []
): {
	tables: ReportTable[];
	/** Lists the comparisons of translations in the document; unset where it holds none. */
	translations?: ReportTranslations[];
	fields: ReportField[];
	moreFields: number;
} {
	const fields: ReportField[] = [];
	const translations: ReportTranslations[] = [];
	let moreFields = 0;
	const listsFields = !(value instanceof MarkdownDoc);
	const tables = eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, place, optionsAt, { patternOf, ...shown }) => {
			const path = patternOf(place.path);
			const found = translationsFound(v, optionsAt(place.path));
			if (found) translations.push({ path, ...found });
			return tableReport(
				v,
				place,
				optionsAt,
				settingsApart({ ...shown, schemaOptions, format }),
				path
			);
		},
		(v, place) => {
			if (!listsFields) return;
			if (fields.length >= FIELDS_LISTED) return void moreFields++;
			fields.push({ path: pathPattern(place.path), value: shortValue(v) });
		}
	);
	return {
		tables,
		...(translations.length && { translations }),
		fields,
		moreFields
	};
}

/** Lists the totals that count a column's values: they read no number of it. */
const COUNTS: ReadonlySet<Aggregate> = new Set(['count', 'distinct']);

/** Cuts a long text, or a value written as JSON, to FIELD_TEXT characters. */
function shortValue(v: unknown): unknown {
	if (typeof v !== 'string' && !isPlainObject(v) && !Array.isArray(v)) return v;
	const text = typeof v === 'string' ? v : stringify(v);
	return text.length <= FIELD_TEXT ? text : `${text.slice(0, FIELD_TEXT - 1)}…`;
}

/**
 * Lists where the document's tables sit, as the page shows them and as an options key names them
 * (`$.data.orders`), each with its columns: the places a formula or a grouping can go.
 */
export function tablePaths(
	value: unknown,
	auiOptions: AuiOptions,
	schemaOptions?: AuiOptions
): { path: string; columns: string[] }[] {
	return eachTable(
		value,
		auiOptions,
		schemaOptions,
		[],
		(v, place, optionsAt, { patternOf }) => {
			const table = tableOfItems(v, place, optionsAt);
			return (
				table && { path: patternOf(place.path), columns: [...table.columns] }
			);
		}
	);
}

/**
 * Reads a list of objects as the table a `compute` option makes it, however few its items: a formula
 * works on one order as on two, though the page draws one as its fields.
 */
const tableOfItems = (
	v: unknown,
	place: TablePlace,
	optionsAt: OptionsAt,
	clock?: FormulaOptions
) =>
	shownTable(
		v,
		place.key,
		place.parent,
		place.path,
		(path) => {
			const given = optionsAt(path);
			return path.length === place.path.length
				? { ...given, compute: given?.compute ?? {} }
				: given;
		},
		clock
	);

/**
 * Calls `visit` on every place at the top of the document's nesting that may be a table, as the page
 * shows them; a place it returns something for is a table, and its rows aren't walked further.
 */
function eachTable<T>(
	value: unknown,
	auiOptions: AuiOptions,
	schemaOptions: AuiOptions | undefined,
	at: Path,
	visit: (
		v: unknown,
		place: TablePlace,
		optionsAt: OptionsAt,
		/** Holds the document as the page reads it: its value, its `$id`s, and the options placed in it. */
		shown: {
			root: unknown;
			ids: Map<string, unknown>;
			auiOptions: AuiOptions;
			/** Writes a table's place as a pattern, a markdown file's block by its name (`$.blocks.sales`). */
			patternOf: (path: Path) => string;
		}
	) => T | undefined,
	/** Gets every value outside the tables that holds none: a field beside them, such as a CSV's header lines. */
	leaf?: (v: unknown, place: TablePlace) => void
): T[] {
	const read = readAsShown(value, auiOptions, schemaOptions, at);
	const root = read.doc;
	/** Holds the places of markdown tables and CSV blocks, which stay tables at any size. */
	const tables = new Set<string>();
	const optionsAt: OptionsAt = (path) => {
		const given = read.optionsAt(path);
		if (!tables.has(pathPattern(path))) return given;
		return given?.view && given.view !== 'auto'
			? given
			: { ...given, view: 'table' };
	};
	const shown = {
		root,
		ids: read.ids,
		auiOptions: read.auiOptions,
		patternOf: (path: Path) => blockPattern(path, root)
	};
	const out: T[] = [];
	const walk = (v: unknown, place: TablePlace) => {
		if (v instanceof MarkdownDoc) {
			for (const [x, inner, table] of blockPlaces(v, place)) {
				if (table) tables.add(pathPattern(inner.path));
				walk(x, inner);
			}
			return;
		}
		if (!mayHoldTables(v, place)) return void leaf?.(v, place);
		const found = visit(v, place, optionsAt, shown);
		if (found !== undefined) return void out.push(found);
		const inner = [...innerPlaces(v, place)];
		if (!inner.length) return void leaf?.(v, place);
		for (const [, x, p] of inner) walk(x, p);
	};
	walk(root, topPlace(at));
	return out;
}

/**
 * Writes a table's place as a pattern (everyRowPattern), each markdown block on the way by its name
 * (`$.blocks.notes.blocks.sales`): a file embedded in a markdown file is a markdown file in turn.
 */
function blockPattern(path: Path, doc: unknown): string {
	const [blocks, i, ...rest] = path;
	if (
		!(doc instanceof MarkdownDoc)
		|| blocks !== 'blocks'
		|| typeof i !== 'number'
	)
		return everyRowPattern(path);
	const head = nameBlockPattern(pathPattern(path.slice(0, 3)), doc);
	const block = doc.blocks[i];
	const inner = block?.kind === 'data' ? block.value : undefined;
	return head + blockPattern(rest.slice(1), inner).slice(1);
}

/**
 * Lists a markdown file's parts that may hold tables, as the page shows them: its front matter, each
 * table's rows and each data block's value (an embedded file's, once read in its place). `true`
 * marks a table or a CSV block, which the page keeps a table at any size, one row included.
 */
function blockPlaces(
	doc: MarkdownDoc,
	place: TablePlace
): [unknown, TablePlace, boolean][] {
	const at = (path: Path, parent: unknown): TablePlace => ({
		path: [...place.path, ...path],
		key: String(path.at(-1)),
		parent,
		depth: place.depth + 1
	});
	const out: [unknown, TablePlace, boolean][] = [];
	if (doc.frontMatter !== undefined && doc.frontMatter !== null)
		out.push([doc.frontMatter, at(['frontMatter'], doc), false]);
	doc.blocks.forEach((b, i) => {
		if (b.kind === 'table')
			out.push([b.rows, at(['blocks', i, 'rows'], b), true]);
		else if (b.kind === 'data')
			out.push([
				readied(b.value).value,
				at(['blocks', i, 'value'], b),
				!!b.table
			]);
	});
	return out;
}

/**
 * Holds a formula tried on one table: where the table sits, what the formula gives there, and what an
 * agent should be told of it, as ReportTable's `warnings`.
 */
export type TableTrial = {
	path: string;
	/** Names the time zone the values go by, where they depend on it. */
	timeZone?: string;
	warnings?: string[];
} & Omit<FormulaTrial, 'options' | 'zoned'>;

type TableTrialValues = Omit<FormulaTrial, 'options' | 'zoned'>;

/** Names the time zone a document's figures go by: the one asked for, else the computer's. */
const zoneOf = ({ timeZone }: FormatOptions) =>
	timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Says a formula reads fields no column of the table has, with the closest column for each: `"x"
 * reads no column "amount" (did you mean "Amount"?), so it gives nothing from it.`
 */
function unknownFieldsWarning(
	formula: string,
	unknown: readonly UnknownName[]
): string {
	const them = unknown.length > 1 ? 'them' : 'it';
	return `${formula} reads no column ${unknown.map(unknownNameText).join(', ')}, so it gives nothing from ${them}.`;
}

/**
 * Says what is wrong with the formulas options give a table: a mistake in one, a field no column has. One that
 * fails for some items isn't said: the page shows which.
 */
const formulaWarnings = (problems: readonly FormulaProblem[]): string[] =>
	problems.flatMap((p) => {
		const name = stringify(p.name);
		if (p.unknown)
			return [
				unknownFieldsWarning(
					`The ${p.link ? 'link formula' : 'formula'} of ${name}`,
					p.unknown
				)
			];
		return p.error || p.lost ? [problemText(p, name)] : [];
	});

/** Tells whether options hold formulas of a table's: its columns', or those it checks. */
const hasFormulas = (o: AuiOptions) =>
	Object.values(o).some((f) => f.compute ?? f.check ?? f.link);

/** Tells whether options ask for a figure, which a column's cells may not give. */
const asksFigures = (o: AuiOptions) =>
	Object.values(o).some((f) => f.aggregate ?? f.filter ?? f.measure);

/** Finds the columns a table's options name that it doesn't have. */
const unknownIn = ({
	fieldOptions,
	shape,
	columns
}: NonNullable<ReturnType<typeof shownTable>>) =>
	unknownColumns(fieldOptions, {
		rows: shape.rows,
		own: shape.columns,
		columns
	});

/** Says an option names a column the table lacks: `sort: no column "amuont" (did you mean "amount"?) in this table, so it does nothing.` */
const columnWarning = (
	{ option, ...unknown }: UnknownColumn,
	where = 'this table'
): string =>
	`${option}: no column ${unknownNameText(unknown)} in ${where}, so it does nothing.`;

/** Tells whether `own` names a column that isn't plainly a field of the items its key leads to. */
function mayNameNothing(value: unknown, auiOptions: AuiOptions, own: OwnKeys) {
	return Object.keys(own).some((key) => {
		const names = namedColumns(ownEntry(auiOptions, key) ?? {});
		if (!names.length) return false;
		const segments = parsePattern(key);
		if (!segments) return true;
		return [...placesMatching(value, segments)].some(({ value: list }) => {
			if (!Array.isArray(list)) return true;
			return names.some(
				(c) => !list.some((x) => isPlainObject(x) && Object.hasOwn(x, c))
			);
		});
	});
}

/**
 * Says what is wrong with what the options ask of the document's tables, each with its table's path: a mistake in
 * a formula, a field it reads that isn't there, and a column an option of `own` names that no table its key is
 * for has. `own` leaves out a folder's aui file, whose options may be meant for its other files.
 */
export function tableWarningsOf(
	value: unknown,
	auiOptions: AuiOptions,
	format: FormatOptions,
	schemaOptions?: AuiOptions,
	at: Path = [],
	own: OwnKeys = {}
): string[] {
	// A table is worked out only where something may be wrong: a big file isn't gone through for nothing.
	if (
		!hasFormulas(auiOptions)
		&& !asksFigures(auiOptions)
		&& !mayNameNothing(value, auiOptions, own)
	)
		return [];
	/** Holds, by the key that names it, what every table of that key lacks: a column one of them has is there. */
	const lacking = new Map<
		string,
		{ paths: string[]; unknown: UnknownColumn[] }
	>();
	const formulas = eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, place, optionsAt, { patternOf, ...shown }) => {
			const drawn = drawnTable(v, place, optionsAt, format);
			if (!drawn) return undefined;
			const settings = settingsApart({ ...shown, schemaOptions, format });
			const state = stateOf(drawn, place, settings);
			const { formulaProblems } = state.columns;
			const path = patternOf(place.path);
			const unknown = unknownIn(drawn);
			// A markdown file's block goes by its name in the file, by its place in the options.
			for (const key of new Set([
				path,
				...matchingKeys(shown.auiOptions, place.path).map((k) => k.written)
			])) {
				const set = own[key];
				if (!set) continue;
				const lacks = unknown.filter((u) =>
					set.includes(u.option.split('.')[0])
				);
				const before = lacking.get(key) ?? { paths: [], unknown: lacks };
				lacking.set(key, {
					paths: [...before.paths, path],
					unknown: before.unknown.flatMap((u) => {
						const here = lacks.find(
							(x) => x.option === u.option && x.name === u.name
						);
						// The closest name may be in any of the tables.
						return here ? [{ ...here, ...u }] : [];
					})
				});
			}
			return [
				...formulaWarnings(formulaProblems),
				...state.rows.unanswered.map(({ text }) => text)
			].map((w) => `${path}: ${w}`);
		}
	).flat();
	return [
		...formulas,
		// A key several tables go by is named itself: that is what to correct, and no table alone is meant.
		...[...lacking].flatMap(([key, { paths, unknown }]) =>
			unknown.map((u) =>
				paths.length > 1
					? `${key}: ${columnWarning(u, `any of its ${paths.length} tables`)}`
					: `${paths[0]}: ${columnWarning(u)}`
			)
		)
	];
}

/** Says which tables a formula is tried on, and how much of what it gives comes back. */
export interface TrialOptions {
	/** Names the one table to try it on, at any depth (`$.orders[].lines`); unset, every outermost one. */
	table?: string;
	/**
	 * Asks for every item's value, `null` where the formula failed, however long it takes. The caller tells
	 * what the formula reads that isn't there: one table's `warnings` say only what other formulas got wrong.
	 */
	every?: boolean;
}

/**
 * Tries a formula on every table the page shows at the top of the document's nesting, as the
 * `compute` option would run it there: what it gives, its first values, the items it fails for, and
 * the columns it can read. Arguments as for `reportOf`.
 */
export function formulaTrialOf(
	formula: string,
	value: unknown,
	auiOptions: AuiOptions,
	format: FormatOptions,
	schemaOptions?: AuiOptions,
	at: Path = [],
	o: TrialOptions = {}
): TableTrial[] {
	const clock = {
		...formulaClock(format),
		...(o.every && { budgetMs: Infinity })
	};
	const asked = o.table === undefined ? undefined : parsePattern(o.table);
	return eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, place, optionsAt, { ids, patternOf }) => {
			// A markdown block goes by its name too.
			if (
				o.table !== undefined
				&& !(asked && matches(asked, place.path))
				&& patternOf(place.path) !== o.table
			)
				return undefined;
			const drawn = tableOfItems(v, place, optionsAt, clock);
			if (!drawn) return undefined;
			const trial = tryFormula(
				drawn.rows,
				drawn.columns.filter((c) => !isIdColumn(c, ids) && !isInternalKey(c)),
				formula,
				(c, ...below) => optionsAt([...place.path, EACH, c, ...below]),
				{
					...clock,
					types: drawn.types,
					every: o.every
				}
			);
			const warnings = [
				...(trial.unknown && !o.every
					? [unknownFieldsWarning('The formula', trial.unknown)]
					: []),
				...drawn.formulaProblems
					.filter((p) => !p.link && trial.reads.includes(p.name))
					.map((p) => problemText(p, p.name))
			];
			const tried: Partial<typeof trial> & TableTrialValues = { ...trial };
			delete tried.options;
			delete tried.zoned;
			return {
				path: patternOf(place.path),
				...(trial.zoned && { timeZone: zoneOf(format) }),
				...tried,
				...(warnings.length && { warnings })
			};
		}
	);
}

/** Counts what a figure over `rows` leaves out, for a Figure to say. */
function leftOutBy(
	rows: Row[],
	column: string,
	fn: Aggregate,
	reads: ColumnReads
) {
	const out = leftOutOf(rows, column, fn, reads);
	return out && { leftOut: out.count };
}

/** Reads a place as the table the page shows there; undefined where it shows none. */
const drawnTable = (
	v: unknown,
	place: TablePlace,
	optionsAt: OptionsAt,
	format: FormatOptions
) =>
	shownTable(
		v,
		place.key,
		place.parent,
		place.path,
		optionsAt,
		formulaClock(format)
	);

/** Builds the state the page draws a table from. */
const stateOf = (
	drawn: NonNullable<ReturnType<typeof shownTable>>,
	place: TablePlace,
	settings: RenderSettings
) =>
	new TableState({
		rows: () => drawn.shape.rows,
		columns: () => drawn.shape.columns,
		options: () => drawn.fieldOptions,
		path: () => place.path,
		settings
	});

/**
 * Lists the headings of the columns the document's tables don't show, though the data has them
 * (ColumnModel.unseenLabels), and says whether a list shows as tiles, which leave out most of it. A comparison or a
 * plugin's view drawn in the data's place shows by its own rules, not by a table's. The tables in a column's cells are
 * looked at as one, where a `columns` option may leave out some of theirs.
 */
export function unseenColumns(
	value: unknown,
	auiOptions: AuiOptions,
	{
		format,
		schemaOptions,
		at = [],
		log
	}: {
		format: FormatOptions;
		schemaOptions?: AuiOptions;
		at?: Path;
		log?: boolean;
	}
): { columns: string[]; tiles: boolean } {
	const out = new Set<string>();
	let tiles = false;
	const inCells = Object.values(auiOptions).some((o) => o.columns);
	eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, top, optionsAt, shown) => {
			const look = (v: unknown, place: TablePlace) => {
				const drawn = drawnTable(v, place, optionsAt, format);
				if (!drawn) return undefined;
				const settings = settingsApart({
					...shown,
					schemaOptions,
					format,
					log
				});
				const state = stateOf(drawn, place, settings);
				for (const label of state.columns.unseenLabels) out.add(label);
				state.rows.dispose();
				for (const c of inCells ? drawn.shape.columns : []) {
					const items = drawn.shape.rows.flatMap(({ cells }) => {
						const cell = cells[c];
						return Array.isArray(cell) ? (cell as unknown[]) : [];
					});
					const inner: TablePlace = {
						path: [...place.path, 0, c],
						key: c,
						parent: undefined,
						depth: place.depth + 2
					};
					if (mayHoldTables(items, inner)) look(items, inner);
				}
				return true;
			};
			const fieldOptions = optionsAt(top.path);
			const views = viewsOf(v, {
				key: top.key,
				parent: top.parent,
				fieldOptions,
				at: top.path
			});
			if (views[0].kind !== 'shape' && views[0].data === 'none') return true;
			if (shapeView(views).shape.kind === 'tiles') {
				const items = (v as unknown[]).filter(isPlainObject);
				tiles ||= tilesLeaveOut(items, fieldOptions?.title);
				return true;
			}
			return look(v, top);
		}
	);
	return { columns: [...out], tiles };
}

/** Lists the tables whose `scatter` option draws no dot, each by its path, and why. */
export function scattersWithoutDots(
	value: unknown,
	auiOptions: AuiOptions,
	format: FormatOptions,
	schemaOptions?: AuiOptions
): { path: string; x: string; y: string; no: NoDots }[] {
	return eachTable(
		value,
		auiOptions,
		schemaOptions,
		[],
		(v, place, optionsAt, { patternOf, ...shown }) => {
			const drawn = drawnTable(v, place, optionsAt, format);
			const sc = drawn?.fieldOptions?.scatter;
			if (!sc) return undefined;
			const state = stateOf(
				drawn,
				place,
				settingsApart({ ...shown, schemaOptions, format })
			);
			const { rows, columnOptions, isDateColumn } = state.columns;
			const { x, y } = sc;
			const options = columnOptions.get(x);
			const timeOf = isDateColumn(x) ? timesIn(x, format, options) : undefined;
			const amountsOf = (c: ColumnKey) =>
				amountReader(readsOver(state.columns.readsOf(c), state.rows.filtered));
			const { points } = scatterPoints(state.rows.filtered, x, y, {
				labelOf: () => '',
				timeOf,
				amountsOf,
				other: ''
			});
			if (points.length) return undefined;
			const has = (c: ColumnKey) =>
				columnOptions.has(c) || rows.some((r) => Object.hasOwn(r.cells, c));
			return {
				path: patternOf(place.path),
				x,
				y,
				no: whyNoDots(rows, x, y, has, amountsOf, timeOf)
			};
		}
	);
}

/**
 * Reports one table as the page draws it: a TableState built from the same rows and options, read
 * instead of drawn. Its filters, totals and formula problems are the page's own; the groups are
 * GroupedTable's, from the rows it keeps.
 */
function tableReport(
	value: unknown,
	place: TablePlace,
	optionsAt: OptionsAt,
	settings: RenderSettings,
	/** Holds where the table sits, as ReportTable's `path` writes it. */
	pattern: string
): ReportTable | undefined {
	const { format } = settings;
	const drawn = drawnTable(value, place, optionsAt, format);
	if (!drawn) return undefined;
	const state = stateOf(drawn, place, settings);
	const cm = state.columns;
	const shown = state.rows.filtered;
	const fieldOptions = state.fieldOptions;
	const figures = figuresOf(state, format, drawn.types);
	const { optionsOf, labelOf, countsIn, totalsOver } = figures;

	const { formulaProblems } = cm;
	const checks = [...(cm.checked?.checks ?? [])].map(
		([column, c]): ReportCheck => {
			const [key, expected] = c.differ.entries().next().value ?? [];
			const row =
				key === undefined ? undefined : cm.rows.find((r) => r.key === key);
			return {
				column,
				formula: c.formula,
				...countsIn(column, cm.rows),
				...(c.condition && { condition: true as const }),
				differ: c.differ.size,
				filled: c.filled.size,
				...(row && {
					first: { key: row.key, written: row.cells[column], expected }
				})
			};
		}
	);
	const table: ReportTable = {
		path: pattern,
		items: cm.rows.length,
		shown: shown.length,
		...(goesByZone(state, drawn, figures) && { timeZone: zoneOf(format) }),
		columns: columnKinds(
			drawn.rows,
			drawn.columns,
			(c) => optionsOf(c),
			drawn.types
		).map((c) => {
			if (isInternalKey(c.name))
				return { ...c, name: c.name.slice(1), made: true };
			return optionsOf(c.name)?.label === undefined
				|| labelOf(c.name) === c.name
				? c
				: { ...c, label: labelOf(c.name) };
		}),
		filters: [...state.rows.filters.active.keys()].map((c) => ({
			column: c,
			filter: optionsOf(c)?.filter
		})),
		totals: totalsOver(shown),
		...(formulaProblems.length && { formulaProblems }),
		...(checks.length && { checks }),
		...(fieldOptions?.notes && { notes: fieldOptions.notes })
	};
	const warnings = [
		...formulaWarnings(formulaProblems),
		...state.rows.unanswered.map(({ text }) => text),
		...unknownIn(drawn).map((u) => columnWarning(u)),
		...[...cm.signsUnclear].map(
			([column, sign]) =>
				`${stringify(column)}: ${t('value.currencyUnclear', { sign })}`
		)
	];
	const group = fieldOptions?.groupBy;
	// The page skips a groupBy on a column the table lacks, such as one the `columns` option leaves out.
	if (group && !cm.available.includes(group)) {
		if (cm.allColumns.includes(group))
			warnings.push(
				`groupBy: the \`columns\` option leaves out ${stringify(group)}, so the table isn't grouped.`
			);
	} else if (group)
		table.groups = groupsOf(group, fieldOptions, shown, figures);
	if (warnings.length) table.warnings = warnings;
	return table;
}

/**
 * Tells whether a figure of a table goes by the time zone: a filter of days, a group or a total over moments, one over a
 * column whose formula takes the day of a moment, or a check that does.
 */
function goesByZone(
	{ columns: cm, rows, fieldOptions }: TableState,
	{ types }: NonNullable<ReturnType<typeof shownTable>>,
	{ aggs, optionsOf, readsOf }: Figures
): boolean {
	const worked = (c: string) => !!types.get(c)?.zoned;
	const moments = (c: ColumnKey) =>
		showsInZone(
			c,
			cm.rows.map((r) => r.cells[c]),
			optionsOf(c)
		);
	const group = fieldOptions?.groupBy;
	const measure = fieldOptions?.measure;
	return (
		[...rows.filters.active].some(
			([c, f]) => worked(c) || (f.kind === 'dates' && moments(c))
		)
		|| aggs.some(
			([c, fn]) =>
				worked(c) || (!COUNTS.has(fn) && !!readsOf(c).dates && moments(c))
		)
		|| (!!group
			&& cm.available.includes(group)
			&& (worked(group)
				|| (cm.isDateColumn(group) && moments(group))
				|| (!!measure && worked(measureParts(measure).column))))
		|| [...(cm.checked?.checks.values() ?? [])].some((c) => c.zoned)
	);
}

/** Holds how a table's columns are named, read and added up. */
type Figures = ReturnType<typeof figuresOf>;

/** Reads from a table's state what its figures go by. */
function figuresOf(
	state: TableState,
	format: FormatOptions,
	types: NonNullable<ReturnType<typeof shownTable>>['types'] | undefined
) {
	const cm = state.columns;
	// Each read once: the command line compiles the state for the server, where a value derived
	// outside a render is worked out again on every read.
	const columnOptions = cm.columnOptions;
	const optionsOf = (c: string) => columnOptions.get(c);
	const labelOf = (c: string) => cm.labelOf(columnKey(c));
	/** Says what the figures of a column over `rows` count in: its scale and its unit. */
	const countsIn = (c: string, rows: Row[]) => {
		const { dates, amounts } = readsOver(readsOf(columnKey(c)), rows);
		const unit = dates
			? undefined
			: (unitOfColumn(c, optionsOf(c), types) ?? amounts?.unit);
		const multiplier = columnScale(rows, c, optionsOf(c));
		return {
			...(multiplier !== undefined && { multiplier }),
			...(unit && { unit })
		};
	};
	const aggs = aggregatedColumns(cm.columns, cm.aggregateOf);
	// Once a column, as the options above.
	const reads = new Map<ColumnKey, ColumnReads>();
	const readsOf = (c: ColumnKey) => {
		const known = reads.get(c) ?? cm.readsOf(c);
		reads.set(c, known);
		return known;
	};
	const totalsOver = (of: Row[]) => {
		const shared = commonFields(of);
		return aggs.flatMap(([c, fn]): ReportTotal[] => {
			const v = aggregate(of, c, fn, readsOf(c));
			// Some cells could be two numbers: the rest alone would pass for the total. Others hold a formula
			// saved without its result.
			if (
				v === undefined
				&& (readsOf(c).amounts?.undecided(of)
					|| of.some((r) => formulaAt(r.cells, c) !== undefined))
			)
				return [
					{
						column: c,
						label: labelOf(c),
						aggregate: fn,
						value: null,
						text: '—',
						...leftOutBy(of, c, fn, readsOf(c))
					}
				];
			if (v === undefined) return [];
			const { text, mixed, unit } = totalText(
				c,
				fn,
				v,
				of,
				readsOf(c),
				shared,
				format,
				optionsOf(c)
			);
			return [
				{
					column: c,
					label: labelOf(c),
					aggregate: fn,
					// Over several currencies, each currency's total by its code: they don't add up.
					value: mixed ?? v,
					text,
					...(!COUNTS.has(fn) && countsIn(c, of)),
					...(unit && { unit }),
					...leftOutBy(of, c, fn, readsOf(c))
				}
			];
		});
	};
	return {
		aggs,
		optionsOf,
		labelOf,
		countsIn,
		readsOf,
		totalsOver,
		format,
		isDateColumn: cm.isDateColumn
	};
}

/**
 * Gives the groups a table's options put its items in, as the page shows them, with what the chart draws of
 * each; undefined for a table that isn't grouped.
 */
export function shownGroups(state: TableState, format: FormatOptions) {
	const { fieldOptions } = state;
	const group = fieldOptions?.groupBy;
	if (!group || !state.columns.available.includes(group)) return undefined;
	const figures = figuresOf(state, format, undefined);
	const { column } = measureParts(fieldOptions.measure ?? GROUP_COUNT);
	return {
		...groupsOf(group, fieldOptions, state.rows.filtered, figures),
		measureLabel: figures.labelOf(column)
	};
}

/** Builds the groups as GroupedTable makes them, with what its chart draws for each. */
function groupsOf(
	group: ColumnKey,
	fieldOptions: FieldOptions,
	shown: Row[],
	o: Figures
): NonNullable<ReportTable['groups']> {
	const { format, aggs } = o;
	const groupOptions = o.optionsOf(group);
	const bucket = groupBucket(
		shown,
		group,
		fieldOptions.period,
		o.isDateColumn(group),
		format,
		groupOptions
	);
	const g = groupedRows(
		shown,
		group,
		aggs,
		bucket,
		format,
		groupOptions,
		o.readsOf
	);
	const measure = fieldOptions.measure ?? GROUP_COUNT;
	const byCount = measure === GROUP_COUNT;
	const { column, currency, unit } = measureParts(measure);
	const columnOptions = o.optionsOf(column);
	// A chart has one scale, so each group's figure is of its kind; without one, of the group's own.
	const measured =
		fieldOptions.chart && !byCount
			? readsForChart(
					o.readsOf(column),
					currency === undefined
						? shown
						: shown.filter(
								(r) => currencyIn(column, r.cells, columnOptions) === currency
							),
					column
				)
			: undefined;
	const reads = measured ?? o.readsOf(column);
	/** Tells whether the measure counts an item: one in its currency or unit alone, if it names one. */
	const inMeasure = (cells: Record<string, unknown>) =>
		(currency === undefined
			|| currencyIn(column, cells, columnOptions) === currency)
		&& (unit === undefined || unitName(reads.units?.(cells)) === unit);
	return {
		by: group,
		label: o.labelOf(group),
		...(bucket && { period: bucket }),
		...(fieldOptions.chart && { chart: fieldOptions.chart }),
		measure: byCount ? 'count' : writtenMeasure(measure),
		list: g.rows.map((r) => {
			const members = (r.cells[GROUP_ROWS] as Record<string, unknown>[]).map(
				(cells, i) => ({ key: i, cells })
			);
			// One currency's measure sums the members in that currency alone, as the chart does.
			const summed = members.filter((m) => inMeasure(m.cells));
			const v = r.cells[group];
			// A period's group holds its label (see groupRows); the rows with no date, null.
			const periodLabel = typeof v === 'string' ? v : '';
			const label = bucket
				? periodLabel
				: formatValue(group, v, r.cells, format, groupOptions).text;
			const count = r.cells[GROUP_COUNT] as number;
			const sum = byCount ? undefined : aggregate(summed, column, 'sum', reads);
			// An amount in several currencies is one sum per currency, as shown on the page.
			const total =
				sum === undefined
					? undefined
					: totalText(
							column,
							'sum',
							sum,
							summed,
							reads,
							commonFields(summed),
							format,
							columnOptions
						);
			return {
				label,
				items: count,
				measure: byCount
					? {
							value: count,
							text: formatValue('count', count, undefined, format).text
						}
					: {
							value: total?.mixed ?? sum ?? null,
							text: total?.text ?? '—',
							...o.countsIn(column, measured ? shown : summed),
							...leftOutBy(summed, column, 'sum', reads)
						},
				totals: o.totalsOver(members)
			};
		})
	};
}
