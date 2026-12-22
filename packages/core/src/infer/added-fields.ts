// Writes the columns options add to a table (fields from nested objects and lists, time spans,
// converted money) into the data as real fields, for software that can't read the
// nesting. Computed by the code that fills the table, so the copy holds what the table shows.
import { isPlainObject } from './guards';
import type { AuiOptions, Path } from './aui';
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

export interface WithAddedFields {
	/** Holds the document with the new fields in every row of their tables. */
	value: unknown;
	/** Lists the tables that gained fields, outer before inner. */
	added: AddedFields[];
	/** Gives the options at a place in `value`. */
	optionsAt: OptionsAt;
}

/**
 * Reads `value` as the viewer reads it (masks applied, wrappers unwrapped) and writes each column the
 * options add to a table into that table's rows, right after the field it comes from. The
 * rows' own fields stay. A cell the table shows empty is `null`, so every row has every field.
 * `under` is a schema's options and a YAML file's comments, which `options` override.
 */
export function withAddedFields(
	value: unknown,
	auiOptions: AuiOptions,
	under?: AuiOptions
): WithAddedFields {
	const { doc, optionsAt } = readAsShown(value, auiOptions, under);
	const added: AddedFields[] = [];

	const walk = (v: unknown, place: TablePlace): unknown => {
		// Past this, nesting is copied as it is.
		if (!mayHoldTables(v, place)) return v;
		const table = tableFields(v, place, optionsAt);
		let changed = false;
		const inner = innerPlaces(v, place).map(([k, x, at]) => {
			const y = walk(x, at);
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
		if (table) {
			added.push(table.fields);
			const rows = out as Record<RowKey, unknown>;
			for (const [rowKey, values] of table.rows) {
				const item = rows[rowKey];
				if (!isPlainObject(item)) continue;
				setOwn(rows, rowKey, withFields(item, values, table.fields.after));
			}
			return out;
		}
		return changed ? out : v;
	};
	const out = walk(doc, topPlace());
	// Outer tables first, as a reader meets them.
	added.sort((a, b) => a.path.length - b.path.length);
	return { value: out, added, optionsAt };
}

/** Returns the values a table adds to each row, when the value at `path` shows as one and gains any. */
function tableFields(
	value: unknown,
	{ path, key, parent }: TablePlace,
	optionsAt: OptionsAt
):
	| { fields: AddedFields; rows: Map<RowKey, Record<string, unknown>> }
	| undefined {
	const table = shownTable(value, key, parent, path, optionsAt);
	if (!table) return undefined;
	const base = table.shape.columns;
	const columns = table.columns;
	const fields = columns.filter((c) => !base.includes(c));
	if (!fields.length) return undefined;

	const after = new Map<string, ColumnKey[]>();
	let anchor: string | undefined;
	for (const c of columns) {
		if (base.includes(c)) anchor = c;
		else if (anchor !== undefined)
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
		fields: {
			path,
			fields,
			after
		},
		rows
	};
}

/**
 * Returns `item`'s fields in their order, each followed by the new fields `after` puts there; new fields
 * whose column this row lacks go last.
 */
export function withFields(
	item: Record<string, unknown>,
	values: Record<string, unknown>,
	after: ReadonlyMap<string, readonly string[]>
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(item)) {
		setOwn(out, k, v);
		for (const f of after.get(k) ?? [])
			if (Object.hasOwn(values, f)) setOwn(out, f, values[f]);
	}
	for (const [f, v] of Object.entries(values))
		if (!Object.hasOwn(out, f)) setOwn(out, f, v);
	keepWritten(item, out);
	keepWritten(values, out);
	return out;
}
