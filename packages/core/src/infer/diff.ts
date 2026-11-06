import { isPlainObject } from './guards';
import { stringify } from './json';
import { titleRank } from './shape';

/**
 * Two lists of rows compared as a table diff does it: rows matched by a key column, not by
 * position, so a reordered file isn't a changed one. Each row is added, removed, changed (with
 * the cells that changed) or the same; columns only one side has are added or removed, not a
 * change on every row.
 */
export type RowStatus = 'added' | 'removed' | 'changed' | 'same';

export interface RowDiff {
	status: RowStatus;
	/** The key column's value, or the position when rows match by position. */
	key: string | number;
	before?: Record<string, unknown>;
	after?: Record<string, unknown>;
	/** Columns both sides have whose values differ. */
	changed: string[];
}

export interface TableDiff {
	/** The column rows match by; undefined when they match by position. */
	key: string | undefined;
	columns: { name: string; side: 'both' | 'added' | 'removed' }[];
	rows: RowDiff[];
	counts: Record<RowStatus, number>;
}

type Rows = Record<string, unknown>[];

const columnsOf = (rows: Rows) => {
	const seen = new Set<string>();
	for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
	return [...seen];
};

/** A column whose values tell rows apart in both lists: filled, text or numbers, unique. */
function uniqueIn(rows: Rows, c: string): boolean {
	const seen = new Set<unknown>();
	return rows.every((r) => {
		const v = r[c];
		if (
			(typeof v !== 'string' && typeof v !== 'number')
			|| v === ''
			|| seen.has(v)
		)
			return false;
		seen.add(v);
		return true;
	});
}

/** What makes a column a good key: an ID or code beats a handle beats a name, which can change. */
const KEY_RANK: Record<number, number> = { 2: 4, 3: 3, 4: 2, 5: 1 };

/** The columns rows could match by, best first: unique in both lists, ID-like names first. */
export function keyCandidates(before: Rows, after: Rows): string[] {
	const both = columnsOf(before).filter((c) => columnsOf(after).includes(c));
	return both
		.filter((c) => uniqueIn(before, c) && uniqueIn(after, c))
		.map((c, i) => ({ c, i, rank: KEY_RANK[titleRank(c)] ?? 0 }))
		.sort((a, b) => b.rank - a.rank || a.i - b.i)
		.map((x) => x.c);
}

/** Values compare as their JSON: 1 and 1.0 are one number, `{a, b}` and `{b, a}` aren't. */
const same = (a: unknown, b: unknown) =>
	a === b
	|| (a !== undefined && b !== undefined && stringify(a) === stringify(b));

/** `key` picks the column rows match by; `null` matches by position; left out, the best candidate. */
export function diffRows(
	before: Rows,
	after: Rows,
	key?: string | null
): TableDiff {
	const k = key === null ? undefined : (key ?? keyCandidates(before, after)[0]);
	const beforeCols = columnsOf(before);
	const afterCols = columnsOf(after);
	const shared = beforeCols.filter((c) => afterCols.includes(c));
	const columns: TableDiff['columns'] = [
		...afterCols.map((name) => ({
			name,
			side: beforeCols.includes(name) ? ('both' as const) : ('added' as const)
		})),
		...beforeCols
			.filter((c) => !afterCols.includes(c))
			.map((name) => ({ name, side: 'removed' as const }))
	];
	const keyOf = (r: Record<string, unknown>, i: number) =>
		k === undefined ? i : (r[k] as string | number);
	const old = new Map(before.map((r, i) => [keyOf(r, i), r]));
	const rows: RowDiff[] = after.map((r, i) => {
		const id = keyOf(r, i);
		const b = old.get(id);
		old.delete(id);
		if (!b) return { status: 'added', key: id, after: r, changed: [] };
		const changed = shared.filter((c) => !same(b[c], r[c]));
		return {
			status: changed.length ? 'changed' : 'same',
			key: id,
			before: b,
			after: r,
			changed
		};
	});
	for (const [id, b] of old)
		rows.push({ status: 'removed', key: id, before: b, changed: [] });
	const counts = { added: 0, removed: 0, changed: 0, same: 0 };
	for (const r of rows) counts[r.status]++;
	return { key: k, columns, rows, counts };
}

/** Two lists of rows, as two files of them opened together are. */
export function rowLists(
	value: unknown
): [string, Rows, string, Rows] | undefined {
	if (!isPlainObject(value)) return undefined;
	const entries = Object.entries(value);
	if (entries.length !== 2) return undefined;
	const lists = entries.filter(
		([, v]) => Array.isArray(v) && v.length > 0 && v.every(isPlainObject)
	);
	if (lists.length !== 2) return undefined;
	const [[a, before], [b, after]] = lists as [string, Rows][];
	return [a, before, b, after];
}
