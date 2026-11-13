// The columns hints add to a table (fields pulled up from nested objects and lists, time spans,
// converted money) written into the data as real fields, for software that can't read the
// nesting. Computed by the code that fills the table, so the copy holds what the table shows.
import { structureViewOf } from '../plugins';
import {
	addConvertedColumns,
	withConversions,
	type Conversion
} from './convert';
import { rowLists } from './diff';
import { isPlainObject } from './guards';
import {
	EACH,
	layered,
	resolveHint,
	type Hint,
	type Hints,
	type Path
} from './hints';
import { maskValue } from './mask';
import { normalize } from './normalize';
import {
	addProjectedColumns,
	hintedProjections,
	withProjections
} from './project';
import { normalizeRefs } from './refs';
import { shapeFor, type ColumnKey, type RowKey } from './shape';

/** The fields one table gained, and where each goes in its rows. */
export interface AddedFields {
	/** The table's place in the document. */
	path: Path;
	/** The new fields, in the table's column order. */
	fields: ColumnKey[];
	/** Each of the data's own columns, with the new fields that follow it. */
	after: Map<string, ColumnKey[]>;
}

export interface WithAddedFields {
	/** The document with the new fields in every row of their tables. */
	value: unknown;
	/** The tables that gained fields, outer before inner. */
	added: AddedFields[];
}

/** Past this, nesting is copied as it is: no table sits this deep. */
const MAX_DEPTH = 500;

/**
 * `value` read as the viewer reads it (masks applied, wrappers unwrapped) with each column the
 * hints add to a table written into that table's rows, right after the field it comes from. The
 * rows' own fields stay. A cell the table shows empty is `null`, so every row has every field.
 * `under` is a schema's hints and a YAML file's comments, which `hints` override.
 */
export function withAddedFields(
	value: unknown,
	hints: Hints,
	under?: Hints
): WithAddedFields {
	const doc = normalizeRefs(normalize(maskValue(value, hints))).value;
	const added: AddedFields[] = [];
	const hintAt = (path: Path) =>
		path.length === 0
			? layered(under?.['$'], hints['$'])
			: layered(resolveHint(under, path), resolveHint(hints, path));

	const walk = (
		v: unknown,
		path: (string | number)[],
		key: string | undefined,
		parent: unknown,
		depth: number
	): unknown => {
		if (depth > MAX_DEPTH || (!Array.isArray(v) && !isPlainObject(v))) return v;
		const table = tableFields(v, key, parent, path, hintAt);
		let changed = false;
		const child = (x: unknown, k: string | number) => {
			const y = walk(
				x,
				[...path, k],
				typeof k === 'string' ? k : undefined,
				v,
				depth + 1
			);
			if (y !== x) changed = true;
			return y;
		};
		let out: unknown[] | Record<string, unknown>;
		if (Array.isArray(v)) out = v.map(child);
		else {
			const o: Record<string, unknown> = {};
			for (const [k, x] of Object.entries(v)) setOwn(o, k, child(x, k));
			out = o;
		}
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
	const out = walk(doc, [], undefined, undefined, 0);
	// Outer tables first, as a reader meets them.
	added.sort((a, b) => a.path.length - b.path.length);
	return { value: out, added };
}

/** The values a table adds to each row, when the value at `path` shows as one and gains any. */
function tableFields(
	value: unknown,
	key: string | undefined,
	parent: unknown,
	path: Path,
	hintAt: (path: Path) => Hint | undefined
):
	| { fields: AddedFields; rows: Map<RowKey, Record<string, unknown>> }
	| undefined {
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

	const base = shape.columns;
	const projections = hintedProjections(hint, base);
	const projected = addProjectedColumns(shape.rows, projections);
	const ordered = withProjections(base, projections);
	const conversions = new Map<string, Conversion>();
	for (const c of ordered) {
		const convert = hintAt([...path, EACH, c])?.convert;
		if (convert) conversions.set(c, convert);
	}
	const converted = addConvertedColumns(projected.rows, conversions);
	const columns = withConversions(ordered, converted.columns);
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
	for (const r of converted.rows) {
		const values: Record<string, unknown> = {};
		for (const f of fields) values[f] = r.cells[f] ?? null;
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
 * `item`'s fields in their order, each followed by the new fields `after` puts there; new fields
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
		for (const f of after.get(k) ?? []) setOwn(out, f, values[f]);
	}
	for (const [f, v] of Object.entries(values))
		if (!Object.hasOwn(out, f)) setOwn(out, f, v);
	return out;
}

/** A `__proto__` key stays a field, where assigning it would set the prototype. */
function setOwn(o: object, k: string | number, value: unknown) {
	Object.defineProperty(o, k, {
		value,
		enumerable: true,
		writable: true,
		configurable: true
	});
}
