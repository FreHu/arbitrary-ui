import { isPlainObject } from './guards';
import { pathPattern, type ExpectedChange, type ExpectedChanges } from './aui';
import { stringify } from './json';
import { sameUnder, type CompareRules } from './compare';
import { writtenPair } from './values/written-digits';
import {
	freeName,
	guessedKey,
	itemName,
	keyFault,
	keyIn,
	matchItems,
	type KeyFault,
	type Matched
} from './match-items';
import { titleRank } from './title-rank';

/**
 * Compares two lists of rows for a table diff: rows matched by a key column, not by
 * position, so a reordered file isn't a changed one. Each row is added, removed, changed (with
 * the cells that changed) or the same; columns only one side has are added or removed, not a
 * change on every row.
 */
export type RowStatus = 'added' | 'removed' | 'changed' | 'expected' | 'same';

export interface RowDiff {
	status: RowStatus;
	/**
	 * Tells the row from every other: the key column's value; for one without it, the values that name it
	 * (a handle and a position); else its place.
	 */
	key: string | number;
	/** Names the row to a reader: `sku A-1`, `handle lamp, position 3`, or `[4]`, its place. */
	label: string;
	/** Holds the row's place in the first list; unset for an added one. */
	place?: number;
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

/** Says why the column stated as the key isn't what rows match by. */
export type KeyProblem = { field: string; side: 'before' | 'after' } & (
	{ reason: 'missing' } | { reason: 'repeated'; value: string; count: number }
);

/**
 * Asks diffRows to match by what the rows hold, whatever key they have: each with one that holds the same,
 * else with the one other fields name, else by its place between the ones matched.
 */
export const BY_VALUES = Symbol('by values');

export interface TableDiff {
	/** Names the column rows match by; undefined when none does. Rows without a value in it match by what they hold. */
	key: string | undefined;
	matchedBy: 'key' | 'values' | 'position';
	/** Says why the rules' `by` isn't the key. */
	keyProblem?: KeyProblem;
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

/** Ranks what makes a column a good key: an ID or code beats a handle beats a name, which can change. */
const KEY_RANK: Record<number, number> = {
	2: 4,
	3: 3,
	4: 2,
	5: 1
};

/**
 * Lists the columns rows could match by, best first: those every row of both lists has and whose
 * names say they tell rows apart, then those named as an ID or a code that a few rows lack (guessedKey),
 * then any other every row has; in each, ID-like names first. `every`: without those some rows lack, for
 * what has to find each row by it. One list given as both sides is read once.
 */
export function keyCandidates(
	before: Rows,
	after: Rows,
	every = false
): string[] {
	const lists = before === after ? [before] : [before, after];
	const afterColumns = new Set(before === after ? [] : columnsOf(after));
	return columnsOf(before)
		.filter((c) => before === after || afterColumns.has(c))
		.flatMap((c, i) => {
			const key = guessedKey(lists, c);
			const rank = KEY_RANK[titleRank(c)] ?? 0;
			if (!key || (every && key === 'most')) return [];
			// A column whose name says nothing may differ on every row by chance, as a time does.
			const sure = key === 'most' ? 1 : rank && 2;
			return [{ c, i, sure, rank }];
		})
		.sort((a, b) => b.sure - a.sure || b.rank - a.rank || a.i - b.i)
		.map((x) => x.c);
}

/** Lists the columns a reader may pick to match rows by: the candidates, then any other half the rows have, its values all different. */
export function keyChoices(before: Rows, after: Rows): string[] {
	const best = keyCandidates(before, after);
	const inAfter = new Set(columnsOf(after));
	const others = columnsOf(before).filter(
		(c) =>
			inAfter.has(c)
			&& !best.includes(c)
			&& !keyFault([before, after], c)
			&& [before, after].every(
				(l) => l.filter((r) => keyIn(r, c) !== undefined).length * 2 >= l.length
			)
	);
	return [...best, ...others];
}

/**
 * `key` picks the column rows match by; `null` matches by position, BY_VALUES by what rows hold; left out,
 * the rules' `by` where its values tell the rows that have it apart (else `keyProblem` says why), else the
 * best candidate, else BY_VALUES. Cells compare under `rules` (paths
 * from a row: `["price"]`); without them as their JSON, so 1 and 1.0 are one number, `{a, b}` and
 * `{b, a}` aren't.
 */
export function diffRows(
	before: Rows,
	after: Rows,
	key?: string | null | typeof BY_VALUES,
	rules?: CompareRules,
	expected?: ExpectedChanges
): TableDiff {
	const by = key === undefined ? rules?.([]).by : undefined;
	const fault = by === undefined ? undefined : keyFault([before, after], by);
	let k = typeof key === 'string' ? key : undefined;
	if (key === undefined)
		k = by === undefined || fault ? keyCandidates(before, after)[0] : by;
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
	const matched: Matched =
		key === null
			? {
					from: after.map((_, i) => (i < before.length ? i : -1)),
					nameOf: () => undefined
				}
			: matchItems(before, after, k, shared);
	const taken = new Set<string>();
	/** Names a row by its key, by the values that name it, or by its place in the list it is in first. */
	const named = (
		r: Record<string, unknown>,
		place: number,
		isNew: boolean
	): Pick<RowDiff, 'key' | 'label'> => {
		const own = k === undefined ? undefined : keyIn(r, k);
		const by = own === undefined ? matched.nameOf(r) : [[k!, own] as const];
		const label = by?.map(([f, v]) => `${f} ${v}`).join(', ') ?? `[${place}]`;
		if (own !== undefined) {
			taken.add(own);
			return { key: r[k!] as string | number, label };
		}
		// A place added is no place in the first list, whose rows have theirs as keys.
		if (!by && k === undefined && (!isNew || key === null))
			return { key: place, label };
		const name = itemName(r, undefined, matched.nameOf, place);
		return { key: freeName(name, taken), label };
	};
	const left = new Set(before.keys());
	const missed: MissedChange[] = [];
	const rows: RowDiff[] = after.map((r, i) => {
		const place = matched.from[i];
		if (place < 0)
			return {
				status: 'added',
				...named(r, i, true),
				after: r,
				changed: [],
				passed: [],
				expected: []
			};
		left.delete(place);
		const b = before[place];
		// By its key as it is now, for one that got it since; else as the first list has it.
		const name = named(
			k !== undefined && keyIn(r, k) !== undefined ? r : b,
			place,
			false
		);
		const id = name.key;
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
			...name,
			place,
			before: b,
			after: r,
			changed,
			passed,
			expected: looked.met
		};
	});
	for (const place of left)
		rows.push({
			status: 'removed',
			...named(before[place], place, false),
			place,
			before: before[place],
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
	const values = key === null ? 'position' : 'values';
	return {
		key: k,
		matchedBy: k === undefined ? values : 'key',
		...(fault && { keyProblem: problemOf(by!, fault) }),
		columns,
		notCompared,
		rows,
		counts,
		missed
	};
}

/** Says what is wrong with a stated key by which of the two lists it is wrong in. */
function problemOf(field: string, fault: KeyFault): KeyProblem {
	const side = fault.list ? 'after' : 'before';
	return fault.reason === 'missing'
		? { field, reason: 'missing', side }
		: {
				field,
				reason: 'repeated',
				side,
				value: fault.value,
				count: fault.count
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

/** Finds the two lists of rows two files of them opened together are, each with its file's key. */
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
