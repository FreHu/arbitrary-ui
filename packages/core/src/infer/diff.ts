import { isPlainObject } from './guards';
import { sameUnder, type CompareRules } from './compare';
import { titleRank, uniqueIn } from './shape';

/**
 * Compares two lists of rows as a table diff does it: rows matched by a key column, not by
 * position, so a reordered file isn't a changed one. Each row is added, removed, changed (with
 * the cells that changed) or the same; columns only one side has are added or removed, not a
 * change on every row.
 */
export type RowStatus = 'added' | 'removed' | 'changed' | 'same';

export interface RowDiff {
	status: RowStatus;
	/** Holds the key column's value, or the position when rows match by position. */
	key: string | number;
	before?: Record<string, unknown>;
	after?: Record<string, unknown>;
	/** Lists the columns both sides have whose values differ. */
	changed: string[];
	/**
	 * Lists the cells whose values differ but that a rule lets pass (a tolerance, letter case): not
	 * changed, but shown as such, so a rule never hides a difference without a trace.
	 */
	passed: string[];
}

export interface TableDiff {
	/** Names the column rows match by; undefined when they match by position. */
	key: string | undefined;
	columns: { name: string; side: 'both' | 'added' | 'removed' }[];
	/** Lists the columns the rules leave out of the comparison: shown, never a change. */
	notCompared: string[];
	rows: RowDiff[];
	counts: Record<RowStatus, number>;
}

type Rows = Record<string, unknown>[];

const columnsOf = (rows: Rows) => {
	const seen = new Set<string>();
	for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
	return [...seen];
};

/** Decides whether a column's values tell rows apart in both lists: filled, text or numbers, unique. */
const keysBoth = (before: Rows, after: Rows, c: string): boolean =>
	!before.some((r) => r[c] === '')
	&& !after.some((r) => r[c] === '')
	&& uniqueIn([before, after], c) !== undefined;

/** Ranks what makes a column a good key: an ID or code beats a handle beats a name, which can change. */
const KEY_RANK: Record<number, number> = {
	2: 4,
	3: 3,
	4: 2,
	5: 1
};

/** Lists the columns rows could match by, best first: unique in both lists, ID-like names first. */
export function keyCandidates(before: Rows, after: Rows): string[] {
	const both = columnsOf(before).filter((c) => columnsOf(after).includes(c));
	return both
		.filter((c) => keysBoth(before, after, c))
		.map((c, i) => ({
			c,
			i,
			rank: KEY_RANK[titleRank(c)] ?? 0
		}))
		.sort((a, b) => b.rank - a.rank || a.i - b.i)
		.map((x) => x.c);
}

/**
 * `key` picks the column rows match by; `null` matches by position; left out, the rules' `by`
 * when both lists have it unique, else the best candidate. Cells compare under `rules` (paths
 * from a row: `["price"]`); without them as their JSON, so 1 and 1.0 are one number, `{a, b}` and
 * `{b, a}` aren't.
 */
export function diffRows(
	before: Rows,
	after: Rows,
	key?: string | null,
	rules?: CompareRules
): TableDiff {
	const by = rules?.([]).by;
	const k =
		key === null
			? undefined
			: (key ?? preferredKey(keyCandidates(before, after), by));
	const beforeCols = columnsOf(before);
	const afterCols = columnsOf(after);
	const notCompared = rules
		? afterCols.filter((c) => !rules([c]).compared)
		: [];
	const shared = beforeCols.filter(
		(c) => afterCols.includes(c) && !notCompared.includes(c)
	);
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
		if (!b)
			return {
				status: 'added',
				key: id,
				after: r,
				changed: [],
				passed: []
			};
		const changed = shared.filter((c) => !sameUnder(b[c], r[c], rules, [c]));
		const passed = rules
			? shared.filter(
					(c) => !changed.includes(c) && !sameUnder(b[c], r[c], undefined)
				)
			: [];
		return {
			status: changed.length ? 'changed' : 'same',
			key: id,
			before: b,
			after: r,
			changed,
			passed
		};
	});
	for (const [id, b] of old)
		rows.push({
			status: 'removed',
			key: id,
			before: b,
			changed: [],
			passed: []
		});
	const counts = {
		added: 0,
		removed: 0,
		changed: 0,
		same: 0
	};
	for (const r of rows) counts[r.status]++;
	return {
		key: k,
		columns,
		notCompared,
		rows,
		counts
	};
}

/** Picks the options' `by` when it is one of the candidates, else the best of them. */
export const preferredKey = (candidates: string[], by: string | undefined) =>
	by !== undefined && candidates.includes(by) ? by : candidates[0];

/** Builds two lists of rows, as two files of them opened together are. */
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
