import { t } from '../i18n/language.svelte';
import { columnKey, isPrimitive, type ColumnKey, type Row } from './shape';
import { amountOf, extent, isEmpty, isPlainObject, valueAt } from './guards';
import { sumOfAmounts } from './exact-sum';
import { toDate } from './dates';
import { CURRENCY_KEYS, currencyOf } from './money';

/**
 * Lists the dotted paths of primitive fields inside a column's object values, e.g. `customer.name`,
 * `customer.address.city`, and a nested list's fields as a joined column (`message.content[].text`).
 * Sampled from the first rows; a few levels down, not the whole tree.
 */
export function leafPaths(
	rows: Row[],
	column: string,
	maxDepth = 3,
	limit = 30
): ColumnKey[] {
	const out = new Set<string>();
	const walk = (v: unknown, prefix: string, depth: number) => {
		if (depth > maxDepth) return;
		if (Array.isArray(v)) {
			// A list inside an object: its items' primitive fields become one joined column each.
			for (const item of v.slice(0, 20)) {
				if (!isPlainObject(item)) continue;
				for (const [k, x] of Object.entries(item)) {
					if (isPrimitive(x)) out.add(`${prefix}[].${k}`);
				}
			}
			return;
		}
		if (!isPlainObject(v)) return;
		for (const [k, x] of Object.entries(v)) {
			const p = `${prefix}.${k}`;
			if (isPlainObject(x) || Array.isArray(x)) walk(x, p, depth + 1);
			else if (isPrimitive(x)) out.add(p);
		}
	};
	for (const r of rows.slice(0, 200)) {
		// A column that is itself a list is listPaths' to lend; an array inside an object is ours.
		const value = r.cells[column];
		if (!Array.isArray(value)) walk(value, column, 1);
		if (out.size >= limit) break;
	}
	return [...out].slice(0, limit).map(columnKey);
}

/** Names the column a projection is read from: `customer.name` → `customer`, if the table has it. */
export function projectionRoot(
	path: string,
	columns: readonly string[]
): string | undefined {
	const list = listProjection(path);
	if (list) {
		const root = list.list[0];
		return columns.includes(root) ? root : undefined;
	}
	const span = timeProjection(path);
	if (span) {
		const from = span.of === 'since' ? span.column : span.from;
		const to = span.of === 'since' ? span.column : span.to;
		return columns.includes(from) && columns.includes(to) ? from : undefined;
	}
	const root = path.split('.')[0];
	return path.includes('.') && columns.includes(root) ? root : undefined;
}

/**
 * Describes a projection through a list: `lineItems[].name` joins the items' names, `lineItems[].total:sum`
 * adds up their totals, `lineItems[]:count` counts them. The list may sit deeper
 * (`order.lines[].sku`), and the field too (`lines[].product.name`).
 */
export interface ListProjection {
	/** Gives the path to the list, from the row. */
	list: string[];
	/** Gives the path to the field in each item; empty for a count. */
	field: string[];
	/** Picks what to compute; `span` is from the earliest date in the items to the latest, in milliseconds. */
	of: 'list' | 'sum' | 'count' | 'span';
}

const LIST_PATH = /^([^[\]:]+)\[\](?:\.([^[\]:]+))?(?::(sum|count|span))?$/;

export function listProjection(path: string): ListProjection | undefined {
	const m = LIST_PATH.exec(path);
	if (!m) return undefined;
	const [, list, field, agg] = m;
	if (agg === 'count')
		return field
			? undefined
			: {
					list: list.split('.'),
					field: [],
					of: 'count'
				};
	if (!field) return undefined;
	return {
		list: list.split('.'),
		field: field.split('.'),
		of: agg === 'sum' || agg === 'span' ? agg : 'list'
	};
}

/**
 * Measures time between dates, in milliseconds: `at:since` is each row's time since the previous one in
 * time order (an event log's gaps, whatever the table is sorted by), `placedAt→deliveredAt`
 * the time from one column to another in the same row.
 */
export type TimeProjection =
	{ of: 'since'; column: string } | { of: 'between'; from: string; to: string };

const ARROW = '→';

export function timeProjection(path: string): TimeProjection | undefined {
	if (path.endsWith(':since') && !path.includes('[]'))
		return { of: 'since', column: path.slice(0, -':since'.length) };
	const parts = path.split(ARROW);
	if (parts.length === 2 && parts[0] && parts[1])
		return {
			of: 'between',
			from: parts[0],
			to: parts[1]
		};
}

export const sinceKey = (column: string) => columnKey(`${column}:since`);
export const betweenKey = (from: string, to: string) =>
	columnKey(`${from}${ARROW}${to}`);

/** Tells whether a derived column holds a time span in milliseconds, so it formats as a duration. */
export function isDurationPath(path: string): boolean {
	return !!timeProjection(path) || listProjection(path)?.of === 'span';
}

export function timeLabel(
	p: TimeProjection,
	name: (key: string) => string
): string {
	return p.of === 'since'
		? t('column.sincePrevious', { column: name(p.column) })
		: `${name(p.from)} ${ARROW} ${name(p.to)}`;
}

const ms = (v: unknown) => toDate(v)?.getTime();

/** Fills the time projections into rows already copied for the other projections. */
function projectTimes(
	rows: Row[],
	out: Row[],
	paths: readonly (readonly [string, TimeProjection])[]
) {
	for (const [p, t] of paths) {
		if (t.of === 'between') {
			out.forEach((r, i) => {
				const a = ms(rows[i].cells[t.from]);
				const b = ms(rows[i].cells[t.to]);
				r.cells[p] = a === undefined || b === undefined ? undefined : b - a;
			});
			continue;
		}
		// In time order, each row's gap to the one before; the earliest has none.
		const order = rows
			.map((r, i) => [i, ms(r.cells[t.column])] as const)
			.filter((x): x is readonly [number, number] => x[1] !== undefined)
			.sort((a, b) => a[1] - b[1]);
		for (const r of out) r.cells[p] = undefined;
		for (let k = 1; k < order.length; k++)
			out[order[k][0]].cells[p] = order[k][1] - order[k - 1][1];
	}
}

/** Builds a list projection's heading: `Line Items · Name`, `Line Items · Σ Total`, `Line Items · Count`. */
export function listLabel(
	p: ListProjection,
	name: (key: string) => string
): string {
	const list = name(p.list.at(-1)!);
	if (p.of === 'count') return t('column.listCount', { list });
	const field = p.field.map(name).join(' · ');
	if (p.of === 'span') return t('column.listSpan', { list, field });
	return `${list} · ${p.of === 'sum' ? `Σ ${field}` : field}`;
}

/** Separates a list projection's values so they read as a list and split back on ", ". */
const LIST_SEPARATOR = ', ';

/** Finds a single unambiguous currency on the row itself or one of its direct object fields (`payment.currency`). */
function rowCurrency(cells: Record<string, unknown>): string | undefined {
	const direct = currencyOf(cells);
	if (direct) return direct;
	const found = new Set<string>();
	for (const v of Object.values(cells)) {
		if (!isPlainObject(v)) continue;
		const c = currencyOf(v);
		if (c) found.add(c);
		if (found.size > 1) return undefined;
	}
	return found.size === 1 ? [...found][0] : undefined;
}

/**
 * Picks the parent object for a list projection's formatting: the items' own currency when they share
 * one, none when items mix currencies, else the row's own currency (`currency` or `payment.currency`).
 */
function listParent(
	cells: Record<string, unknown>,
	items: unknown[],
	fieldParent: string[]
): unknown {
	const itemParents = items
		.filter(isPlainObject)
		.map((it) => valueAt(it, fieldParent))
		.filter(isPlainObject);
	const first = itemParents[0];
	const itemCurrencies = new Set(
		itemParents.map((p) => currencyOf(p)).filter((c): c is string => !!c)
	);
	if (itemCurrencies.size > 1) {
		if (!first) return undefined;
		const copy = { ...first };
		for (const k of CURRENCY_KEYS) delete copy[k];
		return copy;
	}
	if (itemCurrencies.size === 1) {
		const [c] = itemCurrencies;
		return first && currencyOf(first) === c ? first : { ...first, currency: c };
	}
	const fallback = rowCurrency(cells);
	if (!fallback) return first;
	return first ? { ...first, currency: fallback } : { currency: fallback };
}

function projectList(
	cells: Record<string, unknown>,
	p: ListProjection
): { value: unknown; parent: unknown; items?: unknown[] } {
	const items = valueAt(cells, p.list);
	if (!Array.isArray(items)) return { value: undefined, parent: undefined };
	if (p.of === 'count') return { value: items.length, parent: undefined };
	const values = items.map((it) => valueAt(it, p.field));
	const parent = listParent(cells, items, p.field.slice(0, -1));
	if (p.of === 'span') {
		const times = values.map(ms).filter((t) => t !== undefined);
		if (times.length < 2) return { value: undefined, parent: undefined };
		const { min, max } = extent(times)!;
		return { value: max - min, parent: undefined };
	}
	if (p.of === 'sum') {
		// The decimals as written, amounts written as text too, as a column's total (exactSum).
		return { value: sumOfAmounts(values), parent };
	}
	const shown = values.filter((v) => !isEmpty(v));
	return {
		value: shown.length ? shown.map(String).join(LIST_SEPARATOR) : undefined,
		parent,
		items: shown
	};
}

/**
 * Lists what a column of lists can lend the table: each primitive field of its items as a joined list,
 * numeric ones also as a sum, and the item count. Sampled from the first rows.
 */
export function listPaths(
	rows: Row[],
	column: string,
	limit = 30
): ColumnKey[] {
	// Per field: whether every value seen is an amount (a number, or digits in a string), and whether every one is a date string.
	const fields = new Map<string, { numeric: boolean; date: boolean }>();
	let lists = 0;
	for (const r of rows.slice(0, 200)) {
		const items = r.cells[column];
		if (!Array.isArray(items)) continue;
		lists++;
		for (const it of items.slice(0, 20)) {
			if (!isPlainObject(it)) continue;
			for (const [k, v] of Object.entries(it)) {
				if (v !== null && typeof v === 'object') continue;
				const seen = fields.get(k) ?? { numeric: true, date: true };
				if (v !== null) {
					seen.numeric &&= amountOf(v) !== undefined;
					seen.date &&= typeof v === 'string' && !!toDate(v);
				}
				fields.set(k, seen);
			}
		}
		if (fields.size >= limit) break;
	}
	if (!lists || !fields.size) return [];
	const out: string[] = [];
	for (const [k, { numeric, date }] of fields) {
		out.push(`${column}[].${k}`);
		if (numeric) out.push(`${column}[].${k}:sum`);
		if (date) out.push(`${column}[].${k}:span`);
	}
	out.push(`${column}[]:count`);
	return out.slice(0, limit).map(columnKey);
}

/**
 * Adds one column per projected path, holding the nested value; the source column stays.
 * `parents` maps each projected cell to the object it came from, so formatting can use that
 * object's siblings (a projected `payment.amount` finds `payment.currency`).
 * `items` keeps a joined list's values one by one, so each can be shown the way its field is
 * (a date in the reader's format), while the cell holds the joined text to sort and export.
 * Paths the rows already carry as real keys are left alone.
 */
export function addProjectedColumns(
	rows: Row[],
	paths: readonly string[]
): {
	rows: Row[];
	parents: Map<Row['key'], Map<string, unknown>>;
	items: Map<Row['key'], Map<string, unknown[]>>;
} {
	// Keyed by row key: later steps (currency conversion) copy rows, keys survive.
	const parents = new Map<Row['key'], Map<string, unknown>>();
	const items = new Map<Row['key'], Map<string, unknown[]>>();
	const missing = paths.filter((p) => !rows.some((r) => p in r.cells));
	if (missing.length === 0)
		return {
			rows,
			parents,
			items
		};
	// Time spans between rows need all of them at once, so they're filled in afterwards.
	const times = missing.flatMap((p) => {
		const t = timeProjection(p);
		return t ? [[p, t] as const] : [];
	});
	const split = missing
		.filter((p) => !timeProjection(p))
		.map((p) => [p, p.split('.'), listProjection(p)] as const);
	const out = rows.map((r) => {
		const cells = { ...r.cells };
		const map = new Map<string, unknown>();
		const lists = new Map<string, unknown[]>();
		for (const [p, parts, list] of split) {
			if (list) {
				const projectedList = projectList(r.cells, list);
				cells[p] = projectedList.value;
				if (isPlainObject(projectedList.parent))
					map.set(p, projectedList.parent);
				if (projectedList.items) lists.set(p, projectedList.items);
				continue;
			}
			const parent = valueAt(r.cells, parts.slice(0, -1));
			const v = isPlainObject(parent) ? parent[parts.at(-1)!] : undefined;
			cells[p] = v === undefined ? null : v;
			if (isPlainObject(parent)) map.set(p, parent);
		}
		parents.set(r.key, map);
		if (lists.size) items.set(r.key, lists);
		return { key: r.key, cells };
	});
	projectTimes(rows, out, times);
	return {
		rows: out,
		parents,
		items
	};
}

/**
 * Lists the fields a table's option pulls up as columns (`columns` and `add`), with `extra` ones (the
 * reader's), each once: those the data lacks and can be read from one of its columns.
 */
export function projectionsFromOptions(
	fieldOptions:
		{ columns?: readonly string[]; add?: readonly string[] } | undefined,
	base: readonly ColumnKey[],
	extra: readonly string[] = []
): ColumnKey[] {
	return [
		...new Set([
			...(fieldOptions?.columns ?? []),
			...(fieldOptions?.add ?? []),
			...extra
		])
	]
		.map(columnKey)
		.filter((p) => !base.includes(p) && projectionRoot(p, base));
}

/** Orders the source columns with each projection right after its root column. */
export function withProjections(
	base: ColumnKey[],
	projections: ColumnKey[]
): ColumnKey[] {
	return base
		.filter((c) => !projections.includes(c))
		.flatMap((c) => [
			c,
			...projections.filter((p) => projectionRoot(p, base) === c)
		]);
}
