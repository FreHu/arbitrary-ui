// Writes the columns options add to a table (fields from nested objects and lists, time spans,
// converted money) into the data as real fields, for software that can't read the
// nesting. Computed by the code that fills the table, so the copy holds what the table shows.
import { isPlainObject } from './guards';
import { EACH, pathPattern, type AuiOptions, type Path } from './aui';
import type { UnknownName } from './closest-name';
import type { FormulaProblem } from './formula/table';
import type { FormulaFault } from './formula/values';
import { keepHeader } from './header-columns';
import { setOwn } from './record';
import { keepWritten } from './values/written-digits';
import { leaving } from './formula/result';
import type { ColumnKey, RowKey } from './shape';
import {
	innerPlaces,
	mayHoldTables,
	readAsShown,
	shownTable,
	topPlace,
	type OptionsAt,
	type ShownTable,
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
	/** Names the unit a formula's numbers count in, by field, where that is known. */
	units: Map<string, string>;
}

/** Tells how one formula of the `compute` option went, over every table at its place (each order's lines). */
export interface FormulaOutcome {
	/** Gives the place, every item of a list as one. */
	path: Path;
	name: string;
	formula: string;
	/** Says why it can't run at all. */
	error?: FormulaProblem['error'];
	/** Lists the fields it reads that none of the tables there has; absent when it reads none. */
	unknown?: UnknownName[];
	/** Counts the tables' items. */
	items: number;
	/** Counts the items it failed for, whose field is `null`. */
	failed: number;
	/** Says why it failed for the first of them. */
	fault?: FormulaFault;
	/** Says its values depend on the time zone it ran in. */
	zoned?: true;
}

/** Turns a path's list positions into every item's. */
export const everyItem = (path: Path): Path =>
	path.map((p) => (typeof p === 'number' ? EACH : p));

export interface WithAddedFields {
	/** Holds the document with the new fields in every row of their tables. */
	value: unknown;
	/** Lists the tables that gained fields, outer before inner. */
	added: AddedFields[];
	/** Tells how each formula went: a copy has no chip above a table to say it. */
	formulas: FormulaOutcome[];
	/** Gives the options at a place in `value`. */
	optionsAt: OptionsAt;
}

/**
 * Reads `value` as the viewer reads it (masks applied, wrappers unwrapped) and writes each column the
 * options add to a table into that table's rows, right after the field it comes from. The
 * rows' own fields stay. A cell the table shows empty is `null`, so every row has every field. The
 * formulas run to the end, past the time a page gives them: a copy cut off would hold gaps for good.
 * `under` is a schema's options and a YAML file's comments, which `options` override.
 */
export function withAddedFields(
	value: unknown,
	auiOptions: AuiOptions,
	under?: AuiOptions
): WithAddedFields {
	const { doc, optionsAt } = readAsShown(value, auiOptions, under);
	const added: AddedFields[] = [];
	const outcomes = new Outcomes();

	const walk = (v: unknown, place: TablePlace): unknown => {
		// Past this, nesting is copied as it is.
		if (!mayHoldTables(v, place)) return v;
		const shown = shownTable(
			v,
			place.key,
			place.parent,
			place.path,
			optionsAt,
			{
				budgetMs: Infinity
			}
		);
		if (shown) outcomes.add(place.path, shown);
		const table = shown && tableFields(shown, place.path);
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
		keepHeader(v, out);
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
	return { value: out, added, formulas: outcomes.list, optionsAt };
}

/** Collects how the formulas went, the tables at one place as one: a field only some orders' lines have is known. */
class Outcomes {
	readonly #by = new Map<string, FormulaOutcome>();
	add(path: Path, table: ShownTable) {
		const at = everyItem(path);
		for (const [name, formula] of Object.entries(
			table.fieldOptions?.compute ?? {}
		)) {
			const problem = table.formulaProblems.find(
				(p) => p.name === name && !p.link
			);
			const key = pathPattern([...at, name]);
			const before = this.#by.get(key);
			const unknown = before
				? before.unknown?.filter((u) =>
						problem?.unknown?.some((p) => p.name === u.name)
					)
				: problem?.unknown;
			const error = before?.error ?? problem?.error;
			const fault = before?.fault ?? problem?.example?.fault;
			this.#by.set(key, {
				path: at,
				name,
				formula,
				...(error && { error }),
				...(unknown?.length && { unknown }),
				items: (before?.items ?? 0) + table.rows.length,
				failed: (before?.failed ?? 0) + (problem?.failed ?? 0),
				...(fault && { fault }),
				...((before?.zoned || table.types.get(name)?.zoned) && {
					zoned: true as const
				})
			});
		}
	}
	get list() {
		return [...this.#by.values()];
	}
}

/** Returns the values a table adds to each row, when it gains any. */
function tableFields(
	table: ShownTable,
	path: Path
):
	| { fields: AddedFields; rows: Map<RowKey, Record<string, unknown>> }
	| undefined {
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
		for (const f of fields)
			setOwn(
				values,
				f,
				leaving(r.cells[f], r.cells, table.types.get(f)?.options) ?? null
			);
		keepWritten(r.cells, values);
		rows.set(r.key, values);
	}
	return {
		fields: {
			path,
			fields,
			after,
			units: new Map(
				fields.flatMap((f) => {
					const counted = table.types.get(f)?.counted;
					// Where only some values are percentages, each of them says so.
					return counted && !counted.some ? [[f, counted.unit]] : [];
				})
			)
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
