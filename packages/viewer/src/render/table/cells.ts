// Finds what a table cell points at, where it sits in the document, and the key its value formats by.
import type {
	Ellipsis,
	FieldOptions,
	Path
} from '@arbitrary-ui/core/infer/aui';
import { middleTail } from '@arbitrary-ui/core/infer/values/identifiers';
import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
import {
	columnKey,
	KEY_COLUMN,
	NOTE_COLUMN,
	summarize,
	VALUE_COLUMN,
	type ColumnKey,
	type PivotKind,
	type RowKey
} from '@arbitrary-ui/core/infer/shape';
import { pathStartsWith, type LocalFile } from '../context';
import { resolveAnyRef } from '../ref-files.svelte';

const REF_COLUMN = columnKey('$ref');

/**
 * Finds what a reference cell points at, in this document or in a file `localFile` reads; it opens in
 * the row below.
 * A reference is `{ "$ref": … }`, or the string in a `$ref` column (one beside other fields).
 * `locale` writes the counts in a name.
 */
export function cellRef(
	v: unknown,
	column: ColumnKey,
	root: unknown,
	ids: Map<string, unknown>,
	locale: string | undefined,
	localFile?: LocalFile
): { name: string; value: unknown; path?: Path } | undefined {
	const ref =
		refOf(v)
		?? (column === REF_COLUMN && typeof v === 'string' ? v : undefined);
	if (ref === undefined) return undefined;
	const target = resolveAnyRef(ref, root, ids, localFile);
	if (!target.found) return undefined;
	// A .NET id says nothing (`#3`); the object it names does.
	return {
		name: ids.has(ref)
			? summarize(target.value, undefined, locale)
			: target.label,
		value: target.value,
		path: target.path
	};
}

/** Finds where a cell's value sits in the document; a column the data doesn't have lands on the row. */
export function cellPath(table: Path, row: RowKey, c: ColumnKey): Path {
	if (c === KEY_COLUMN || c === VALUE_COLUMN) return [...table, row];
	return [...table, row, c];
}

/** Finds where a cell sits in the document, by its row and column; undefined where it sits nowhere. */
export type PlaceOf = (row: RowKey, c: ColumnKey) => Path | undefined;

/**
 * Says where the rows a table's cells hold came from, for a table whose rows are made from other rows:
 * a grouped table, a group per row, its items in a cell.
 */
export interface Gathered {
	/** Finds the row and column whose cell holds the row at `at`. */
	holderOf: (at: Path) => { row: RowKey; column: ColumnKey } | undefined;
	/** Says what the table of the rows that `row`'s `column` holds takes from the table they are of. */
	itemsOf: (row: RowKey, column: ColumnKey) => GatheredItems | undefined;
}

/** Holds what rows taken from another table can't find by their own path. */
export interface GatheredItems {
	/** Finds where their cells sit. */
	placeOf: PlaceOf;
	/** Holds the options of the columns the data hasn't, a formula's and a converted one's. */
	options: Record<string, FieldOptions>;
}

/**
 * Finds the row and column whose cell sits at `at` or holds it, where `placeOf` says where cells sit:
 * the longest place `at` runs through.
 */
export function placedAt(
	rows: readonly { key: RowKey }[],
	columns: readonly ColumnKey[],
	placeOf: PlaceOf,
	at: Path
): { row: RowKey; column: ColumnKey; place: Path } | undefined {
	let found: { row: RowKey; column: ColumnKey; place: Path } | undefined;
	for (const r of rows)
		for (const c of columns) {
			const place = placeOf(r.key, c);
			if (
				place
				&& place.length > (found?.place.length ?? -1)
				&& pathStartsWith(at, place)
			)
				found = { row: r.key, column: c, place };
		}
	return found;
}

/**
 * Makes the finder of where a pivot's cell sits in the document: under the pivot's path, the
 * side's own place for that line (pivotShape's `places`). The key column has none.
 */
export function placeInPivot(
	places: Map<string, Partial<Record<ColumnKey, Path>>> | undefined,
	table: Path
) {
	return (row: RowKey, c: ColumnKey): Path | undefined => {
		const at = places?.get(String(row))?.[c];
		return at && [...table, ...at];
	};
}

/** Finds the key a cell's value formats by: a pivot's row key names the field there. */
export function formatKey(
	pivot: PivotKind | false,
	row: RowKey,
	c: ColumnKey
): string | undefined {
	if (c === NOTE_COLUMN) return undefined;
	if (pivot && c !== KEY_COLUMN) return String(row);
	return c === VALUE_COLUMN ? undefined : c;
}

/**
 * Counts the characters a value too wide for its column keeps after the "…": a path's, an address's
 * or an ID's end unless the `ellipsis` option says otherwise, none for `end`; undefined where the
 * value wraps instead (`none`, a value that isn't a plain one or an address, a link, text that
 * isn't clamped or is open).
 */
export function cellTail(
	f: { kind: string; href?: unknown; text: string },
	ellipsis: Ellipsis | undefined,
	clamp: boolean,
	open: boolean
): number | undefined {
	const cuts =
		f.kind === 'link'
		|| (!f.href
			&& (f.kind === 'plain' || f.kind === 'ip' || f.kind === 'text'));
	if (!clamp || open || !cuts) return undefined;
	if (ellipsis === 'none') return undefined;
	if (ellipsis === 'end') return 0;
	return middleTail(f.text, ellipsis === 'middle');
}
