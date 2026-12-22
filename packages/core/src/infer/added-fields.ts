// Writes the columns options add to a table (fields from nested objects and lists, time spans,
// converted money) into the data as real fields, for software that can't read the
// nesting. Computed by the code that fills the table, so the copy holds what the table shows.
import { isPlainObject } from './guards';
import { EACH, matches, parsePattern, type AuiOptions, type Path } from './aui';
import { setOwn } from './record';
import { keepWritten } from './values/written-digits';
import type { ColumnKey, RowKey } from './shape';
import {
	innerPlaces,
	mayHoldTables,
	readAsShown,
	shownTable,
	topPlace,
	type OptionsAt,
	type TablePlace
} from './shown-table';

/** Holds the fields one table gained, and where each goes in its rows. */
export interface AddedFields {
	/** Gives the table's place in the document. */
	path: Path;
	/** Lists the new fields, in the table's column order. */
	fields: ColumnKey[];
	/** Maps each of the data's own columns to the new fields that follow it. */
	after: Map<string, ColumnKey[]>;
}

/** Says which columns to remove from each table when writing a copy. */
export interface DropOptions {
	/** Drops columns whose resolved option sets `hidden: true`. */
	hidden?: boolean;
	/** Drops these column names from tables. */
	drop?: readonly string[];
	/** Keeps only these column names in tables (applied before `drop` and `hidden`). */
	pick?: readonly string[];
	/** Limits `drop` and `pick` to tables matching these path patterns (e.g. `$`, `$.orders`, `$.orders[].lines`). Default: outermost table(s). */
	tables?: readonly string[];
}

/** Holds the fields dropped from one table. */
export interface DroppedFields {
	/** Gives the table's place in the document. */
	path: Path;
	/** Lists the dropped fields, in the table's column order. */
	fields: ColumnKey[];
}

export interface WithAddedFields {
	/** Holds the document with the new fields added (and dropped ones removed) in every row of their tables. */
	value: unknown;
	/** Lists the tables that gained fields, outer before inner. */
	added: AddedFields[];
	/** Lists the tables that lost fields, outer before inner. */
	dropped: DroppedFields[];
}

/**
 * Reads `value` as the viewer reads it (masks applied, wrappers unwrapped) and writes each column the
 * options add to a table into that table's rows, right after the field it comes from. When `dropOpts`
 * is given, also removes columns excluded by `pick`, `drop`, or `hidden: true`.
 * `under` is a schema's options and a YAML file's comments, which `options` override.
 */
export function withAddedFields(
	value: unknown,
	auiOptions: AuiOptions,
	under?: AuiOptions,
	dropOpts?: DropOptions
): WithAddedFields {
	const { doc, optionsAt } = readAsShown(value, auiOptions, under);
	const tablePatterns = dropOpts?.tables?.length
		? dropOpts.tables.map((raw) => {
				const segments = parsePattern(raw);
				if (segments === undefined)
					throw new Error(
						`Invalid table path "${raw}" (use $, $.orders, $.orders[].lines, ...).`
					);
				return segments;
			})
		: undefined;
	const added: AddedFields[] = [];
	const dropped: DroppedFields[] = [];

	const walk = (
		v: unknown,
		place: TablePlace,
		allowNameDrop: boolean
	): unknown => {
		// Past this, nesting is copied as it is.
		if (!mayHoldTables(v, place)) return v;
		const explicitMatch = tablePatterns
			? tablePatterns.some((segments) => matches(segments, place.path))
			: false;
		const table = tableFields(
			v,
			place,
			optionsAt,
			dropOpts,
			tablePatterns ? explicitMatch : allowNameDrop,
			explicitMatch
		);
		const childAllowNameDrop = allowNameDrop && !table.isTable;
		let changed = false;
		const inner = innerPlaces(v, place).map(([k, x, at]) => {
			const y = walk(x, at, childAllowNameDrop);
			if (y !== x) changed = true;
			return [k, y] as const;
		});
		let out: unknown[] | Record<string, unknown>;
		if (Array.isArray(v)) out = inner.map(([, y]) => y);
		else {
			const o: Record<string, unknown> = {};
			for (const [k, y] of inner) setOwn(o, String(k), y);
			out = o;
		}
		keepWritten(v, out);
		if (table.fields || table.dropped) {
			if (table.fields) added.push(table.fields);
			if (table.dropped) dropped.push(table.dropped);
			const rows = out as Record<RowKey, unknown>;
			const dropSet = table.dropped
				? new Set<string>(table.dropped.fields)
				: undefined;
			for (const [rowKey, values] of table.rows) {
				const item = rows[rowKey];
				if (!isPlainObject(item)) continue;
				setOwn(
					rows,
					rowKey,
					withFields(
						item,
						values,
						table.fields?.after ?? new Map<string, ColumnKey[]>(),
						dropSet
					)
				);
			}
			return out;
		}
		return changed ? out : v;
	};
	const out = walk(doc, topPlace(), true);
	// Outer tables first, as a reader meets them.
	added.sort((a, b) => a.path.length - b.path.length);
	dropped.sort((a, b) => a.path.length - b.path.length);
	return { value: out, added, dropped };
}

/**
 * Returns the added and dropped fields of the table at `path`. `drop` and `pick` apply only when
 * `allowNameDrop` is true (outermost table by default, or tables matching `dropOpts.tables`);
 * `hidden` applies at every table because `.aui.json` scopes it by path.
 */
function tableFields(
	value: unknown,
	{ path, key, parent }: TablePlace,
	optionsAt: OptionsAt,
	dropOpts: DropOptions | undefined,
	allowNameDrop: boolean,
	explicitMatch: boolean
): {
	isTable: boolean;
	fields?: AddedFields;
	dropped?: DroppedFields;
	rows: Map<RowKey, Record<string, unknown>>;
} {
	const table = shownTable(value, key, parent, path, optionsAt);
	if (!table) {
		const fallback =
			explicitMatch
			&& Array.isArray(value)
			&& value.length > 0
			&& value.every(isPlainObject)
				? plainArrayDrop(value, path, optionsAt, dropOpts)
				: undefined;
		return { isTable: false, rows: new Map(), ...fallback };
	}
	const base = table.shape.columns;
	const columns = table.columns;
	const pickSet =
		allowNameDrop && dropOpts?.pick?.length
			? new Set(dropOpts.pick)
			: undefined;
	const dropSet =
		allowNameDrop && dropOpts?.drop?.length
			? new Set(dropOpts.drop)
			: undefined;
	const hasDropRule = Boolean(dropOpts?.hidden || pickSet || dropSet);
	const isDropped = (c: ColumnKey) => {
		if (!hasDropRule) return false;
		if (pickSet && !pickSet.has(c)) return true;
		if (dropSet?.has(c)) return true;
		return !!dropOpts?.hidden && optionsAt([...path, EACH, c])?.hidden === true;
	};
	const droppedCols = hasDropRule ? columns.filter(isDropped) : [];
	const fields = columns.filter((c) => !base.includes(c) && !isDropped(c));
	if (!fields.length && !droppedCols.length)
		return { isTable: true, rows: new Map() };

	const after = new Map<string, ColumnKey[]>();
	let anchor: string | undefined;
	for (const c of columns) {
		if (base.includes(c)) anchor = c;
		else if (anchor !== undefined && fields.includes(c))
			after.set(anchor, [...(after.get(anchor) ?? []), c]);
	}
	const rows = new Map<RowKey, Record<string, unknown>>();
	for (const r of table.rows) {
		const values: Record<string, unknown> = {};
		for (const f of fields) values[f] = r.cells[f] ?? null;
		keepWritten(r.cells, values);
		rows.set(r.key, values);
	}
	return {
		isTable: true,
		fields: fields.length ? { path, fields, after } : undefined,
		dropped: droppedCols.length ? { path, fields: droppedCols } : undefined,
		rows
	};
}

/**
 * Drops columns from a plain-object array explicitly named by `dropOpts.tables` even when
 * `shownTable` skips it (for example a single-item `lineItems` array inside one order row).
 */
function plainArrayDrop(
	value: Record<string, unknown>[],
	path: Path,
	optionsAt: OptionsAt,
	dropOpts: DropOptions | undefined
):
	| { dropped: DroppedFields; rows: Map<RowKey, Record<string, unknown>> }
	| undefined {
	const pickSet = dropOpts?.pick?.length ? new Set(dropOpts.pick) : undefined;
	const dropSet = dropOpts?.drop?.length ? new Set(dropOpts.drop) : undefined;
	if (!pickSet && !dropSet && !dropOpts?.hidden) return undefined;
	const columns = [...new Set(value.flatMap((item) => Object.keys(item)))];
	const droppedCols = columns
		.filter(
			(c) =>
				(pickSet ? !pickSet.has(c) : false)
				|| !!dropSet?.has(c)
				|| (!!dropOpts?.hidden
					&& optionsAt([...path, EACH, c])?.hidden === true)
		)
		.map((c) => c as ColumnKey);
	if (!droppedCols.length) return undefined;
	return {
		dropped: { path, fields: droppedCols },
		rows: new Map(value.map((_, i) => [i, {}]))
	};
}

/**
 * Returns `item`'s fields in their order (less any in `drop`), each followed by the new fields
 * `after` puts there; new fields whose column this row lacks (or was dropped) go last.
 */
export function withFields(
	item: Record<string, unknown>,
	values: Record<string, unknown>,
	after: ReadonlyMap<string, readonly string[]>,
	drop?: ReadonlySet<string>
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(item)) {
		if (!drop?.has(k)) setOwn(out, k, v);
		for (const f of after.get(k) ?? []) setOwn(out, f, values[f]);
	}
	for (const [f, v] of Object.entries(values))
		if (!Object.hasOwn(out, f)) setOwn(out, f, v);
	keepWritten(item, out);
	keepWritten(values, out);
	return out;
}
