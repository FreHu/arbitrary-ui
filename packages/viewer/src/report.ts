// What the page counts, as data: each table's rows, the rows its hinted filters keep, the totals
// its hints ask for and its groups with the chart's measure. Computed by the same steps a table
// takes (see ColumnModel, RowView, GroupedTable) over the same core functions, so an agent that
// quotes these numbers quotes what the page shows. report.svelte.spec.ts holds the two together.
import { structureViewOf } from '@arbitrary-ui/core/plugins';
import {
	bucketKey,
	bucketLabel,
	pickBucket
} from '@arbitrary-ui/core/infer/buckets';
import {
	addConvertedColumns,
	withConversions,
	type Conversion
} from '@arbitrary-ui/core/infer/convert';
import { rowLists } from '@arbitrary-ui/core/infer/diff';
import {
	applyFilters,
	columnValueKeys,
	filterFromHint,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import { isEmpty, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import {
	EACH,
	layered,
	pathPattern,
	resolveHint,
	type Hint,
	type Hints,
	type Path
} from '@arbitrary-ui/core/infer/hints';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import { maskValue } from '@arbitrary-ui/core/infer/mask';
import { normalize } from '@arbitrary-ui/core/infer/normalize';
import {
	addProjectedColumns,
	hintedProjections,
	isDurationPath,
	withProjections
} from '@arbitrary-ui/core/infer/project';
import { normalizeRefs } from '@arbitrary-ui/core/infer/refs';
import {
	shapeFor,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	columnKind,
	commonFields,
	GROUP_COUNT,
	GROUP_ROWS,
	groupRows,
	type Aggregate,
	type ColumnKind
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	toDate,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { columnHint, mixedChipColumns } from './render/table-columns';

/** A number as the data holds it, and as the page writes it. */
export interface Figure {
	value: unknown;
	text: string;
}

export interface ReportTotal extends Figure {
	column: string;
	label: string;
	aggregate: Aggregate;
	/** A money total over rows in more than one currency: the page marks it, it is not one amount. */
	mixedCurrencies?: true;
}

export interface ReportGroup {
	/** The group's value as the page heads it: the value, or its period ("March 2026"). */
	label: string;
	rows: number;
	/** The chart's bar or slice for this group: the measure's sum, or the row count. */
	measure: Figure;
	totals: ReportTotal[];
}

export interface ReportTable {
	/** Where the table sits: `$` for the document, `$.orders` for a list inside it. */
	path: string;
	rows: number;
	/** Rows the hinted filters keep; what the totals and groups count. */
	shown: number;
	/** The columns the hints filter, and how (as the hints write it). */
	filters: { column: string; filter: unknown }[];
	totals: ReportTotal[];
	groups?: {
		by: string;
		label: string;
		/** A date column groups by period: the one hinted, or the one the page picks from the dates' span. */
		period?: string;
		chart?: string;
		/** What each group's `measure` is: `count`, or the column summed. */
		measure: string;
		list: ReportGroup[];
	};
}

/** Past this, nesting is not searched for tables: none sits this deep. */
const MAX_DEPTH = 500;

/**
 * Every table the page shows at the top of the document's nesting (a table inside a table's rows
 * is the reader's to open, one row at a time, and is not reported), with what it counts.
 * `value` is the document as read; `hints` and `schemaHints` as the page has them; `at`, where
 * `value` sits in the document it was selected from (`--select`), so hints by path still apply.
 */
export function reportOf(
	value: unknown,
	hints: Hints,
	format: FormatOptions,
	schemaHints?: Hints,
	at: Path = []
): ReportTable[] {
	const doc = normalizeRefs(normalize(maskValue(value, hints))).value;
	const hintAt = (path: Path) =>
		path.length === 0
			? layered(schemaHints?.['$'], hints['$'])
			: layered(resolveHint(schemaHints, path), resolveHint(hints, path));
	const out: ReportTable[] = [];
	const walk = (
		v: unknown,
		path: (string | number)[],
		key: string | undefined,
		parent: unknown,
		depth: number
	) => {
		if (depth > MAX_DEPTH || (!Array.isArray(v) && !isPlainObject(v))) return;
		const table = tableReport(v, key, parent, path, hintAt, format);
		if (table) return void out.push(table);
		const entries: [string | number, unknown][] = Array.isArray(v)
			? v.map((x, i) => [i, x])
			: Object.entries(v);
		for (const [k, x] of entries)
			walk(
				x,
				[...path, k],
				typeof k === 'string' ? k : undefined,
				v,
				depth + 1
			);
	};
	const last = at.at(-1);
	walk(doc, [...at], typeof last === 'string' ? last : undefined, undefined, 0);
	return out;
}

function tableReport(
	value: unknown,
	key: string | undefined,
	parent: unknown,
	path: Path,
	hintAt: (path: Path) => Hint | undefined,
	format: FormatOptions
): ReportTable | undefined {
	const hint = hintAt(path);
	// Drawn some other way, the table isn't shown: a plugin's view in its place, a comparison.
	const plugged = structureViewOf(value, {
		key,
		parent,
		hint
	});
	if (plugged && plugged.view.placement !== 'above') return undefined;
	if (hint?.view === 'diff' && rowLists(value)) return undefined;
	const shape = shapeFor(value, key, hint?.view);
	if (shape.kind !== 'table' || shape.pivot) return undefined;

	// The columns as ColumnModel builds them: pulled-up fields, then converted money.
	const projections = hintedProjections(hint, shape.columns);
	const projected = addProjectedColumns(shape.rows, projections);
	const ordered = withProjections(shape.columns, projections);
	const resolve = (c: ColumnKey) => hintAt([...path, EACH, c]);
	const base = new Map<string, Hint | undefined>(
		ordered.map((c) => {
			const h = resolve(c);
			return [c, isDurationPath(c) ? { format: 'duration' as const, ...h } : h];
		})
	);
	const conversions = new Map<string, Conversion>();
	for (const c of ordered) {
		const convert = base.get(c)?.convert;
		if (convert) conversions.set(c, convert);
	}
	const converted = addConvertedColumns(projected.rows, conversions);
	const rows = converted.rows;
	const columns = withConversions(ordered, converted.columns);
	const convertedFrom = new Map(
		[...converted.columns].map(([src, k]) => [k, src])
	);
	const mixedChips = mixedChipColumns(
		shape.rows.slice(0, 200),
		ordered,
		(c) => base.get(c),
		format
	);
	const hintOf = new Map(
		columns.map((c) => [
			c as string,
			columnHint(c, {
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
	const kindOf = (c: ColumnKey): ColumnKind => {
		const r = rows.slice(0, 200).find((r) => !isEmpty(r.cells[c]));
		return columnKind(
			r && formatValue(c, r.cells[c], r.cells, format, hintOf.get(c)).kind
		);
	};
	const labelOf = (c: string) => keyLabel(c, format, hintOf.get(c)?.label);

	// The filters the hints open the table with, as RowView reads them.
	const filters = new Map<string, ColumnFilter>();
	const hintedFilters: ReportTable['filters'] = [];
	for (const c of columns) {
		const h = hintOf.get(c)?.filter;
		const f = h && filterFromHint(h, kindOf(c), () => columnValueKeys(rows, c));
		if (!f) continue;
		filters.set(c, f);
		hintedFilters.push({ column: c, filter: h });
	}
	const shown = applyFilters(rows, filters, format.timeZone);

	// A total moves to the converted column: on the mixed source it means nothing.
	const aggregateOf = (c: ColumnKey) =>
		converted.columns.has(c) ? undefined : hintOf.get(c)?.aggregate;
	const aggs = columns.flatMap((c) => {
		const fn = aggregateOf(c);
		return fn ? [[c, fn] as [ColumnKey, Aggregate]] : [];
	});
	const totalsOver = (of: Row[]) =>
		aggs.flatMap(([c, fn]) => {
			const v = aggregate(of, c, fn);
			return v === undefined ? [] : [total(c, fn, v, of)];
		});
	const total = (
		c: ColumnKey,
		fn: Aggregate,
		v: unknown,
		of: Row[]
	): ReportTotal => {
		const label = labelOf(c);
		if (fn === 'count' || fn === 'distinct')
			return {
				column: c,
				label,
				aggregate: fn,
				value: v,
				text: formatValue('count', v, undefined, format).text
			};
		const hint = hintOf.get(c);
		const f = formatValue(c, v, commonFields(of), format, hint);
		// As RowView: formatted with the first row's currency it reads differently only when the
		// rows don't share one.
		const first = of[0] && formatValue(c, v, of[0].cells, format, hint);
		const mixed = f.kind === 'money' && first?.text !== f.text;
		return {
			column: c,
			label,
			aggregate: fn,
			value: v,
			text: f.text,
			...(mixed && { mixedCurrencies: true as const })
		};
	};

	const table: ReportTable = {
		path: pathPattern(path.map((p) => (typeof p === 'number' ? EACH : p))),
		rows: rows.length,
		shown: shown.length,
		filters: hintedFilters,
		totals: totalsOver(shown)
	};
	const group = hint?.groupBy;
	if (group && columns.includes(group))
		table.groups = groupsOf(group, hint, shown, aggs, {
			hintOf: (c) => hintOf.get(c),
			labelOf,
			totalsOver,
			format
		});
	return table;
}

/** The groups as GroupedTable makes them, with what its chart draws for each. */
function groupsOf(
	group: ColumnKey,
	hint: Hint,
	shown: Row[],
	aggs: [ColumnKey, Aggregate][],
	o: {
		hintOf: (c: string) => Hint | undefined;
		labelOf: (c: string) => string;
		totalsOver: (of: Row[]) => ReportTotal[];
		format: FormatOptions;
	}
): ReportTable['groups'] {
	const { format } = o;
	// A date column groups by period: by exact timestamp, every row is its own group.
	const isDate = isDateColumn(shown, group, o.hintOf(group), format);
	const bucket =
		hint.period === 'exact' || !isDate
			? undefined
			: (hint.period
				?? pickBucket(shown.flatMap((r) => toDate(r.cells[group]) ?? [])));
	const g = groupRows(
		shown,
		group,
		aggs,
		bucket && {
			key: (v) => {
				const d = toDate(v);
				return d && bucketKey(d, bucket, format.timeZone);
			},
			label: (k) => bucketLabel(k, bucket, format.locale)
		}
	);
	const measure = hint.measure ?? GROUP_COUNT;
	const byCount = measure === GROUP_COUNT;
	return {
		by: group,
		label: o.labelOf(group),
		...(bucket && { period: bucket }),
		...(hint.chart && { chart: hint.chart }),
		measure: byCount ? 'count' : measure,
		list: g.rows.map((r) => {
			const members = (r.cells[GROUP_ROWS] as Record<string, unknown>[]).map(
				(cells, i) => ({ key: i, cells })
			);
			const v = r.cells[group];
			// A period's group holds its label (see groupRows); the rows with no date, null.
			const periodLabel = typeof v === 'string' ? v : '';
			const label = bucket
				? periodLabel
				: formatValue(group, v, r.cells, format, o.hintOf(group)).text;
			const count = r.cells[GROUP_COUNT] as number;
			const sum = byCount ? count : aggregate(members, measure, 'sum');
			return {
				label,
				rows: count,
				measure: {
					value: sum ?? null,
					text: byCount
						? formatValue('count', count, undefined, format).text
						: formatValue(
								measure,
								sum,
								commonFields(members),
								format,
								o.hintOf(measure)
							).text
				},
				totals: o.totalsOver(members)
			};
		})
	};
}

/** A column whose first values format as dates (ColumnModel's isDateColumn). */
function isDateColumn(
	rows: Row[],
	c: ColumnKey,
	hint: Hint | undefined,
	format: FormatOptions
): boolean {
	let seen = 0;
	for (const r of rows) {
		const v = r.cells[c];
		if (isEmpty(v)) continue;
		if (formatValue(c, v, r.cells, format, hint).kind !== 'date') return false;
		if (++seen >= 5) break;
	}
	return seen > 0;
}
