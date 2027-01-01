import {
	carryWritten,
	copyKeepingWritten,
	writtenAt
} from './values/written-digits';
import {
	columnKey,
	isPrimitive,
	REST,
	type ColumnKey,
	type Row
} from './shape';
import { isEmpty, isPlainObject, valueAt } from './guards';
import { filledSample } from './sample.svelte';
import { CURRENCY_KEYS, currencyOf, rowCurrency } from './values/money';
import { setOwn } from './record';

/**
 * Lists the dotted paths of primitive fields inside a column's object values, e.g. `customer.name`,
 * `customer.address.city`, and a nested list's fields as a joined column (`message.content[].text`).
 * Sampled from the first rows that fill it; a few levels down, not the whole tree.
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
	for (const r of filledSample(rows, column)) {
		// A column that is itself a list is listPaths' to lend; an array inside an object is ours.
		const value = r.cells[column];
		if (!Array.isArray(value)) walk(value, column, 1);
		if (out.size >= limit) break;
	}
	return [...out].slice(0, limit).map(columnKey);
}

/** Names the column a addedColumn is read from: `customer.name` → `customer`, if the table has it. */
export function addedColumnSource(
	path: string,
	columns: readonly string[]
): string | undefined {
	const list = listPathOf(path);
	if (list) {
		const root = list.list[0];
		return columns.includes(root) ? root : undefined;
	}
	// The longest column the path starts with: a column's name may hold a dot (`v1.2`).
	let source: string | undefined;
	for (const c of columns)
		if (path.startsWith(`${c}.`) && c.length > (source?.length ?? -1))
			source = c;
	return source;
}

/**
 * Splits a dotted path into the keys it names in `value`, where a key may hold a dot itself: in a
 * keyed table `scores.2.1.score` is `scores`, `2.1`, `score`. A key `value` has wins over splitting
 * it, the longest first; undefined when no split names a value there.
 */
function keysIn(
	value: unknown,
	parts: readonly string[],
	from = 0
): string[] | undefined {
	if (from === parts.length) return [];
	if (!isPlainObject(value)) return undefined;
	for (let end = parts.length; end > from; end--) {
		const key = parts.slice(from, end).join('.');
		if (!Object.hasOwn(value, key)) continue;
		const rest = keysIn(value[key], parts, end);
		if (rest) return [key, ...rest];
	}
	return undefined;
}

/**
 * Splits an added column's dotted path (`scores.2.1.score`) into the keys it names below `column`
 * (`2.1`, `score`), as the first of `rows` holding it has them; at every dot when none does.
 */
export function addedKeys(
	rows: readonly Row[],
	column: string,
	path: string
): string[] {
	const parts = path.slice(column.length + 1).split('.');
	for (const r of filledSample(rows, column)) {
		const keys = keysIn(r.cells[column], parts);
		if (keys) return keys;
	}
	return parts;
}

/**
 * Describes a column of a list's items' field, joined: `lineItems[].name`. The list may sit deeper
 * (`order.lines[].sku`), and the field too (`lines[].product.name`). What a formula works out from a
 * list (its total, its count) is a formula's: added-formulas.ts.
 */
export interface ListPath {
	/** Gives the path to the list, from the row. */
	list: string[];
	/** Gives the path to the field in each item. */
	field: string[];
}

const LIST_PATH = /^([^[\]:]+)\[\]\.([^[\]:]+)$/;

export function listPathOf(path: string): ListPath | undefined {
	const m = LIST_PATH.exec(path);
	if (!m) return undefined;
	return { list: m[1].split('.'), field: m[2].split('.') };
}

/** Builds a list addedColumn's heading: `Line Items · Name`. */
export function listLabel(p: ListPath, name: (key: string) => string): string {
	return [p.list.at(-1)!, ...p.field].map(name).join(' · ');
}

/** Separates a list addedColumn's values so they read as a list and split back on ", ". */
const LIST_SEPARATOR = ', ';

/**
 * Picks the parent object for a list addedColumn's formatting: the items' own currency when they share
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

function listCell(
	cells: Record<string, unknown>,
	p: ListPath
): { value: unknown; parent: unknown; items?: unknown[] } {
	const items = valueAt(cells, p.list);
	if (!Array.isArray(items)) return { value: undefined, parent: undefined };
	const holder = p.field.slice(0, -1);
	const last = p.field.at(-1)!;
	const values = items.map((it) => valueAt(it, p.field));
	const texts = items.map(
		(it, i) => writtenAt(valueAt(it, holder), last) ?? String(values[i])
	);
	const parent = listParent(cells, items, holder);
	const shown = values.filter((v) => !isEmpty(v));
	const text = texts.filter((_, i) => !isEmpty(values[i]));
	return {
		value: text.length ? text.join(LIST_SEPARATOR) : undefined,
		parent,
		items: shown
	};
}

/**
 * Lists the fields a column of lists can lend the table, each a column of the items' values joined.
 * Sampled from the first rows that fill it. Its totals, counts and spans are formulas (added-formulas.ts).
 */
export function listPaths(
	rows: Row[],
	column: string,
	limit = 30
): ColumnKey[] {
	const fields = new Set<string>();
	for (const r of filledSample(rows, column)) {
		const items = r.cells[column];
		if (!Array.isArray(items)) continue;
		for (const it of items.slice(0, 20)) {
			if (!isPlainObject(it)) continue;
			for (const [k, v] of Object.entries(it))
				if (v === null || typeof v !== 'object') fields.add(k);
		}
		if (fields.size >= limit) break;
	}
	return [...fields].slice(0, limit).map((k) => columnKey(`${column}[].${k}`));
}

/**
 * Adds one column per added path, holding the nested value; the source column stays.
 * `parents` maps each added cell to the object it came from, so formatting can use that
 * object's siblings (an added `payment.amount` finds `payment.currency`).
 * `items` keeps a joined list's values one by one, so each can be shown the way its field is
 * (a date in the reader's format), while the cell holds the joined text to sort and export.
 * Paths the rows already carry as real keys are left alone.
 */
export function fillAddedColumns(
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
	const missing = paths.filter(
		(p) => !rows.some((r) => Object.hasOwn(r.cells, p))
	);
	if (missing.length === 0)
		return {
			rows,
			parents,
			items
		};
	const split = missing.map((p) => [p, p.split('.'), listPathOf(p)] as const);
	const out = rows.map((r) => {
		const cells = copyKeepingWritten(r.cells);
		const map = new Map<string, unknown>();
		const lists = new Map<string, unknown[]>();
		for (const [p, parts, list] of split) {
			if (list) {
				const listed = listCell(r.cells, list);
				setOwn(cells, p, listed.value);
				if (isPlainObject(listed.parent)) map.set(p, listed.parent);
				if (listed.items) lists.set(p, listed.items);
				continue;
			}
			const keys = keysIn(r.cells, parts) ?? parts;
			const parent = valueAt(r.cells, keys.slice(0, -1));
			const v = isPlainObject(parent) ? parent[keys.at(-1)!] : undefined;
			setOwn(cells, p, v === undefined ? null : v);
			carryWritten(parent, keys.at(-1)!, cells, p);
			if (isPlainObject(parent)) map.set(p, parent);
		}
		parents.set(r.key, map);
		if (lists.size) items.set(r.key, lists);
		return { key: r.key, cells };
	});
	return {
		rows: out,
		parents,
		items
	};
}

/**
 * Lists the columns a table's `columns` option works out from others, with `extra` ones (the
 * reader's), each once: those the data lacks and can be read from one of its columns.
 */
export function addedColumnsFromOptions(
	fieldOptions: { columns?: readonly string[] } | undefined,
	base: readonly ColumnKey[],
	extra: readonly string[] = []
): ColumnKey[] {
	return [...new Set([...(fieldOptions?.columns ?? []), ...extra])]
		.map(columnKey)
		.filter(
			(p) => p !== REST && !base.includes(p) && addedColumnSource(p, base)
		);
}

/** Orders the source columns with each addedColumn right after its root column. */
export function withAddedColumns(
	base: ColumnKey[],
	addedColumns: ColumnKey[]
): ColumnKey[] {
	return base
		.filter((c) => !addedColumns.includes(c))
		.flatMap((c) => [
			c,
			...addedColumns.filter((p) => addedColumnSource(p, base) === c)
		]);
}
