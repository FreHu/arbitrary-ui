import { isPlainObject } from './guards';
import { pathPattern, type ExpectedChange, type ExpectedChanges } from './aui';
import { stringify } from './json';
import { sameUnder, type CompareRules } from './compare';
import { writtenPair } from './values/written-digits';
import { titleRank, uniqueIn } from './shape';

/**
 * Compares two lists of rows for a table diff: rows matched by a key column, not by
 * position, so a reordered file isn't a changed one. Each row is added, removed, changed (with
 * the cells that changed) or the same; columns only one side has are added or removed, not a
 * change on every row.
 */
export type RowStatus = 'added' | 'removed' | 'changed' | 'expected' | 'same';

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
	/** Lists the cells that changed exactly as an expected change says: shown, not counted as changed. */
	expected: string[];
}

/** Holds an expected change that didn't happen: the value is still what it was expected to change from. */
export interface MissedChange extends ExpectedChange {
	key: string | number;
	field: string;
	/** Holds the value it has now. */
	now: unknown;
}

export interface TableDiff {
	/** Names the column rows match by; undefined when they match by position. */
	key: string | undefined;
	columns: { name: string; side: 'both' | 'added' | 'removed' }[];
	/** Lists the columns the rules leave out of the comparison: shown, never a change. */
	notCompared: string[];
	rows: RowDiff[];
	counts: Record<RowStatus, number>;
	/** Lists the expected changes whose value didn't change as expected. */
	missed: MissedChange[];
}

type Rows = Record<string, unknown>[];

const columnsOf = (rows: Rows) => {
	const seen = new Set<string>();
	for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
	return [...seen];
};

/**
 * Decides whether a column's values tell rows apart in both lists: filled, text or numbers, unique.
 * One list given as both sides (notes kept by item) is read once.
 */
const keysBoth = (before: Rows, after: Rows, c: string): boolean => {
	const lists = before === after ? [before] : [before, after];
	return (
		lists.every((l) => !l.some((r) => r[c] === ''))
		&& uniqueIn(lists, c) !== undefined
	);
};

/** Ranks what makes a column a good key: an ID or code beats a handle beats a name, which can change. */
const KEY_RANK: Record<number, number> = {
	2: 4,
	3: 3,
	4: 2,
	5: 1
};

/** Lists the columns rows could match by, best first: unique in both lists, ID-like names first. */
export function keyCandidates(before: Rows, after: Rows): string[] {
	const afterColumns = new Set(before === after ? [] : columnsOf(after));
	const both = columnsOf(before).filter(
		(c) => before === after || afterColumns.has(c)
	);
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
	rules?: CompareRules,
	expected?: ExpectedChanges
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
	const missed: MissedChange[] = [];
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
				passed: [],
				expected: []
			};
		const changed = shared.filter(
			(c) => !sameUnder(b[c], r[c], rules, [c], false, writtenPair(b, c, r))
		);
		const passed = rules
			? shared.filter(
					(c) =>
						!changed.includes(c)
						&& !sameUnder(
							b[c],
							r[c],
							undefined,
							[],
							false,
							writtenPair(b, c, r)
						)
				)
			: [];
		const looked = expectedIn(expected?.[String(id)], b, r, shared);
		for (const c of looked.met) changed.splice(changed.indexOf(c), 1);
		missed.push(...looked.missed.map((m) => ({ ...m, key: id })));
		return {
			status: statusOf(changed, looked.met),
			key: id,
			before: b,
			after: r,
			changed,
			passed,
			expected: looked.met
		};
	});
	for (const [id, b] of old)
		rows.push({
			status: 'removed',
			key: id,
			before: b,
			changed: [],
			passed: [],
			expected: []
		});
	const counts = {
		added: 0,
		removed: 0,
		changed: 0,
		expected: 0,
		same: 0
	};
	for (const r of rows) counts[r.status]++;
	return {
		key: k,
		columns,
		notCompared,
		rows,
		counts,
		missed
	};
}

/**
 * Tells whether a cell holds what an expected change names: a simple value by its text, so `3000` in the
 * aui file names a CSV's "3000" too; anything else by its JSON.
 */
export const sameCellValue = (a: unknown, b: unknown) =>
	isSimple(a) && isSimple(b)
		? String(a) === String(b)
		: stringify(a) === stringify(b);

const isSimple = (v: unknown) =>
	v === null || ['string', 'number', 'boolean'].includes(typeof v);

/** Says what an item both lists hold is: changed where any cell is, else expected where any changed as expected. */
function statusOf(changed: string[], expected: string[]): RowStatus {
	if (changed.length) return 'changed';
	return expected.length ? 'expected' : 'same';
}

/**
 * Sorts an item's expected changes: those that happened exactly (`met`), and those whose value is still
 * what it was to change from but changed to something else, or not at all (`missed`). One whose value
 * no longer starts there is for an earlier run, and says nothing.
 */
function expectedIn(
	expected: Record<string, ExpectedChange> | undefined,
	before: Record<string, unknown>,
	after: Record<string, unknown>,
	shared: string[]
): { met: string[]; missed: Omit<MissedChange, 'key'>[] } {
	const met: string[] = [];
	const missed: Omit<MissedChange, 'key'>[] = [];
	for (const [field, e] of Object.entries(expected ?? {})) {
		if (!shared.includes(field) || !sameCellValue(before[field], e.from))
			continue;
		if (sameCellValue(after[field], e.to)) met.push(field);
		else missed.push({ ...e, field, now: after[field] });
	}
	return { met, missed };
}

/** Picks the options' `by` when it is one of the candidates, else the best of them. */
export const preferredKey = (candidates: string[], by: string | undefined) =>
	by !== undefined && candidates.includes(by) ? by : candidates[0];

/** Builds two lists of rows, as two files of them opened together are. */
/**
 * Finds the two texts a text diff compares: an object of exactly two strings, keyed as the files
 * they were read from, first before, then after.
 */
export function textPair(
	value: unknown
): { before: [string, string]; after: [string, string] } | undefined {
	if (!isPlainObject(value)) return undefined;
	const entries = Object.entries(value);
	if (entries.length !== 2 || !entries.every(([, v]) => typeof v === 'string'))
		return undefined;
	const [before, after] = entries as [string, string][];
	return { before, after };
}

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

/**
 * Names a value in files opened together as written in an expected change: its place, the path of what
 * holds it (`$.order.shipping`, `$` at the top), and its field. A list's index is its place too.
 */
export function placeOf(path: readonly (string | number)[]): {
	key: string;
	field: string;
} {
	const at = path.map((p) =>
		typeof p === 'string' && /^\d+$/.test(p) ? Number(p) : p
	);
	return { key: pathPattern(at.slice(0, -1)), field: String(at.at(-1)) };
}
