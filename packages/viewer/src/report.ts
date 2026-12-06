// Reports what the page counts, as data: each table's items, the items the filters its options set keep, the totals
// its options ask for and its groups with the chart's measure. Computed by the same steps a table
// takes (see ColumnModel, RowView, GroupedTable) through the same functions (table-columns.ts,
// table-figures.ts), so an agent that quotes these numbers quotes what the page shows.
// report.svelte.spec.ts holds the two together.
import { applyFilters } from '@arbitrary-ui/core/infer/filters';
import {
	tryFormula,
	type FormulaProblem,
	type FormulaTrial
} from '@arbitrary-ui/core/infer/formula/table';
import {
	EACH,
	measureParts,
	writtenMeasure,
	type FieldOptions,
	type AuiOptions,
	type Path,
	type ItemNotes
} from '@arbitrary-ui/core/infer/aui';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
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
	type OptionsAt,
	type TablePlace
} from '@arbitrary-ui/core/infer/shown-table';
import {
	aggregate,
	commonFields,
	GROUP_COUNT,
	GROUP_ROWS,
	type Aggregate
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import {
	optionsForColumn,
	isDateColumn,
	kindFromFirst,
	mixedChipColumns,
	SAMPLE_ROWS
} from './render/table/table-columns';
import {
	aggregatedColumns,
	groupBucket,
	groupedRows,
	filtersFromOptions,
	totalText
} from './render/table/table-figures';
import { everyRowPattern } from './render/view-edits';
/** Holds a number twice: the plain number, and as shown. */
export interface Figure {
	value: unknown;
	text: string;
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

export interface ReportTable {
	/** Says where the table sits: `$` for the document, `$.orders` for a list inside it. */
	path: string;
	items: number;
	/** Counts the items the filters the options set keep; what the totals and groups count. */
	shown: number;
	/** Lists the columns the options filter, and how (as the options write it). */
	filters: { column: string; filter: unknown }[];
	/** Lists what went wrong with the `compute` option's formulas: a mistake in one, or items it failed for. */
	formulaProblems?: FormulaProblem[];
	/** Holds the notes on the table's items, by each item's key, as the options write them. */
	notes?: ItemNotes;
	totals: ReportTotal[];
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
		measure: string | { column: string; currency: string };
		list: ReportGroup[];
	};
}

/**
 * Lists every table the page shows at the top of the document's nesting (a table inside a table's rows
 * is the reader's to open, one row at a time, and is not reported), with what it counts.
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
	return eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, place, optionsAt) =>
			tableReport(v, place.key, place.parent, place.path, optionsAt, format)
	);
}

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
		ids: Map<string, unknown>
	) => T | undefined
): T[] {
	const { doc, ids, optionsAt } = readAsShown(
		value,
		auiOptions,
		schemaOptions,
		at
	);
	const out: T[] = [];
	const walk = (v: unknown, place: TablePlace) => {
		if (!mayHoldTables(v, place)) return;
		const found = visit(v, place, optionsAt, ids);
		if (found !== undefined) return void out.push(found);
		for (const [, x, inner] of innerPlaces(v, place)) walk(x, inner);
	};
	walk(doc, topPlace(at));
	return out;
}

/** Holds a formula tried on one table: where the table sits, and what the formula gives there. */
export type TableTrial = { path: string } & FormulaTrial;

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
	at: Path = []
): TableTrial[] {
	const clock = { timeZone: format.timeZone };
	return eachTable(
		value,
		auiOptions,
		schemaOptions,
		at,
		(v, place, optionsAt, ids) => {
			const drawn = shownTable(
				v,
				place.key,
				place.parent,
				place.path,
				optionsAt,
				clock
			);
			if (!drawn) return undefined;
			return {
				path: everyRowPattern(place.path),
				...tryFormula(
					drawn.rows,
					drawn.columns.filter((c) => !isIdColumn(c, ids)),
					formula,
					(c) => optionsAt([...place.path, EACH, c]),
					clock
				)
			};
		}
	);
}

function tableReport(
	value: unknown,
	key: string | undefined,
	parent: unknown,
	path: Path,
	optionsAt: OptionsAt,
	format: FormatOptions
): ReportTable | undefined {
	const drawn = shownTable(value, key, parent, path, optionsAt, {
		timeZone: format.timeZone
	});
	if (!drawn) return undefined;
	const { shape, fieldOptions, ordered, conversions, rows, columns } = drawn;
	const resolve = (c: ColumnKey) => optionsAt([...path, EACH, c]);
	const base = new Map<string, FieldOptions | undefined>(
		[...ordered, ...[...drawn.computed.keys()].map(columnKey)].map((c) => {
			const h = resolve(c);
			return [
				c,
				drawn.computed.get(c) === 'duration'
					? {
							format: 'duration' as const,
							sourceUnit: 'ms' as const,
							...h
						}
					: h
			];
		})
	);
	const convertedFrom = new Map(
		[...drawn.converted].map(([src, k]) => [k, src])
	);
	const mixedChips = mixedChipColumns(
		shape.rows.slice(0, SAMPLE_ROWS),
		ordered,
		(c) => base.get(c),
		format
	);
	const optionsOf = new Map(
		columns.map((c) => [
			c as string,
			optionsForColumn(c, {
				pivot: false,
				format,
				base: (x) => base.get(x),
				resolve,
				mixedChips,
				dateStyle: () => undefined,
				convertedFrom,
				conversions
			})
		])
	);
	const labelOf = (c: string) => keyLabel(c, format, optionsOf.get(c)?.label);

	const filters = filtersFromOptions(
		columns,
		rows,
		(c) => optionsOf.get(c),
		(c) => kindFromFirst(rows, c, format, optionsOf.get(c))
	);
	const shown = applyFilters(rows, filters, format.timeZone);

	// A total moves to the converted column: on the mixed source it means nothing.
	const aggs = aggregatedColumns(columns, (c) =>
		drawn.converted.has(c) ? undefined : optionsOf.get(c)?.aggregate
	);
	const totalsOver = (of: Row[]) => {
		const shared = commonFields(of);
		return aggs.flatMap(([c, fn]): ReportTotal[] => {
			const v = aggregate(of, c, fn);
			if (v === undefined) return [];
			const { text, mixed } = totalText(
				c,
				fn,
				v,
				of,
				shared,
				format,
				optionsOf.get(c)
			);
			return [
				{
					column: c,
					label: labelOf(c),
					aggregate: fn,
					// Over several currencies, each currency's total by its code: they don't add up.
					value: mixed ?? v,
					text
				}
			];
		});
	};

	const table: ReportTable = {
		path: everyRowPattern(path),
		items: rows.length,
		shown: shown.length,
		filters: [...filters.keys()].map((c) => ({
			column: c,
			filter: optionsOf.get(c)?.filter
		})),
		totals: totalsOver(shown),
		...(drawn.formulaProblems.length && {
			formulaProblems: drawn.formulaProblems
		}),
		...(fieldOptions?.notes && { notes: fieldOptions.notes })
	};
	const group = fieldOptions?.groupBy;
	if (group && columns.includes(group))
		table.groups = groupsOf(group, fieldOptions, shown, aggs, {
			optionsOf: (c) => optionsOf.get(c),
			labelOf,
			totalsOver,
			format
		});
	return table;
}

/** Builds the groups as GroupedTable makes them, with what its chart draws for each. */
function groupsOf(
	group: ColumnKey,
	fieldOptions: FieldOptions,
	shown: Row[],
	aggs: [ColumnKey, Aggregate][],
	o: {
		optionsOf: (c: string) => FieldOptions | undefined;
		labelOf: (c: string) => string;
		totalsOver: (of: Row[]) => ReportTotal[];
		format: FormatOptions;
	}
): ReportTable['groups'] {
	const { format } = o;
	const bucket = groupBucket(
		shown,
		group,
		fieldOptions.period,
		isDateColumn(shown, group, format, o.optionsOf(group))
	);
	const g = groupedRows(shown, group, aggs, bucket, format);
	const measure = fieldOptions.measure ?? GROUP_COUNT;
	const byCount = measure === GROUP_COUNT;
	const { column, currency } = measureParts(measure);
	const columnOptions = o.optionsOf(column);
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
			const summed =
				currency === undefined
					? members
					: members.filter(
							(m) => currencyIn(column, m.cells, columnOptions) === currency
						);
			const v = r.cells[group];
			// A period's group holds its label (see groupRows); the rows with no date, null.
			const periodLabel = typeof v === 'string' ? v : '';
			const label = bucket
				? periodLabel
				: formatValue(group, v, r.cells, format, o.optionsOf(group)).text;
			const count = r.cells[GROUP_COUNT] as number;
			const sum = byCount ? undefined : aggregate(summed, column, 'sum');
			// An amount in several currencies is one sum per currency, as shown on the page.
			const total =
				sum === undefined
					? undefined
					: totalText(
							column,
							'sum',
							sum,
							summed,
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
							text:
								total?.text
								?? formatValue(
									column,
									sum,
									commonFields(summed),
									format,
									columnOptions
								).text
						},
				totals: o.totalsOver(members)
			};
		})
	};
}
