// A comparison's differences handed on: as a JSON Patch (RFC 6902) that turns the first side into
// the second, and as a short Markdown list a person pastes into a ticket. Both list what the page
// shows as differing: under the comparison's rules (compare.ts), lists of objects matched by their
// id as a pivot lines them up, a diff's rows by its key.
import { t } from '../i18n/language.svelte';
import { compareRules, sameUnder, type CompareRules } from './compare';
import { diffRows, rowLists, type TableDiff } from './diff';
import { isPlainObject } from './guards';
import type { Hints, Path } from './hints';
import { stringify } from './json';
import { identityField } from './shape';

/** One difference: where it is in the first side, as a pointer's path and as the reader names it. */
export interface Change {
	op: 'add' | 'remove' | 'replace';
	/** Path in the first side; `-` appends to a list. */
	path: Path;
	/** The place as the comparison names it: keys, a list item's id, a row's key. */
	label: string[];
	before?: unknown;
	after?: unknown;
}

/** RFC 6902's operations, the ones a comparison makes. */
export type PatchOperation =
	| { op: 'add' | 'replace'; path: string; value: unknown }
	| { op: 'remove'; path: string };

/**
 * What turns `a` into `b`, under `rules` (paths inside a side). Within one list, its items'
 * own changes come first, then removals from the end back, then additions, so every index
 * still points where it did in `a`.
 */
export function valueChanges(
	a: unknown,
	b: unknown,
	rules?: CompareRules,
	path: Path = [],
	label: string[] = []
): Change[] {
	if (rules && !rules(path).compared) return [];
	if (a === undefined && b === undefined) return [];
	if (a === undefined)
		return [
			{
				op: 'add',
				path,
				label,
				after: b
			}
		];
	if (b === undefined)
		return [
			{
				op: 'remove',
				path,
				label,
				before: a
			}
		];
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
		return keys.flatMap((k) =>
			valueChanges(a[k], b[k], rules, [...path, k], [...label, k])
		);
	}
	if (Array.isArray(a) && Array.isArray(b))
		return listChanges(a, b, rules, path, label);
	return sameUnder(a, b, rules, path)
		? []
		: [
				{
					op: 'replace',
					path,
					label,
					before: a,
					after: b
				}
			];
}

function listChanges(
	a: unknown[],
	b: unknown[],
	rules: CompareRules | undefined,
	path: Path,
	label: string[]
): Change[] {
	if (sameUnder(a, b, rules, path)) return [];
	const rule = rules?.(path);
	const nested: Change[] = [];
	const removed: number[] = [];
	const added: unknown[] = [];
	const id = matchedBy([a, b], rule?.by);
	if (id) {
		const keyOf = (x: unknown) => String((x as Record<string, unknown>)[id]);
		const after = new Map(b.map((x) => [keyOf(x), x]));
		a.forEach((x, i) => {
			const k = keyOf(x);
			if (!after.has(k)) return void removed.push(i);
			nested.push(
				...valueChanges(x, after.get(k), rules, [...path, i], [...label, k])
			);
			after.delete(k);
		});
		added.push(...after.values());
	} else if (rule?.unordered) {
		const left = [...b];
		a.forEach((x, i) => {
			const j = left.findIndex((y) => sameUnder(x, y, rules, [...path, i]));
			if (j < 0) removed.push(i);
			else left.splice(j, 1);
		});
		added.push(...left);
	} else {
		const both = Math.min(a.length, b.length);
		for (let i = 0; i < both; i++)
			nested.push(
				...valueChanges(a[i], b[i], rules, [...path, i], [...label, String(i)])
			);
		for (let i = both; i < a.length; i++) removed.push(i);
		added.push(...b.slice(both));
	}
	return [
		...nested,
		...removed.reverse().map((i): Change => ({
			op: 'remove',
			path: [...path, i],
			label: [
				...label,
				id ? String((a[i] as Record<string, unknown>)[id]) : String(i)
			],
			before: a[i]
		})),
		...added.map((x): Change => ({
			op: 'add',
			path: [...path, '-'],
			label: [...label, itemName(x)],
			after: x
		}))
	];
}

/** The field a list's items match by: the rules' `by`, else an id field every item has, unique. */
function matchedBy(lists: unknown[][], by: string | undefined) {
	const id = identityField(lists);
	if (by === undefined) return id;
	return lists.every((l) => {
		const seen = new Set<unknown>();
		return l.every((x) => {
			const v = isPlainObject(x) ? x[by] : undefined;
			if ((typeof v !== 'string' && typeof v !== 'number') || seen.has(v))
				return false;
			seen.add(v);
			return true;
		});
	})
		? by
		: id;
}

/** An added item as a list names it: by its id, else by what it holds. */
function itemName(x: unknown): string {
	const id = isPlainObject(x) ? identityField([[x]]) : undefined;
	return id ? String((x as Record<string, unknown>)[id]) : shown(x);
}

/**
 * A diff's differences, as diffRows found them: each matched row's own (columns only one side
 * has included, so the patch is whole), then removed rows from the end back, then added rows.
 */
export function rowChanges(
	before: Record<string, unknown>[],
	diff: TableDiff,
	rules?: CompareRules
): Change[] {
	const name = (key: string | number) =>
		diff.key === undefined ? `[${key}]` : `${diff.key} ${key}`;
	const nested: Change[] = [];
	const removed: { i: number; key: string | number }[] = [];
	const added: Change[] = [];
	for (const r of diff.rows) {
		const i = r.before ? before.indexOf(r.before) : -1;
		if (r.status === 'added')
			added.push({
				op: 'add',
				path: ['-'],
				label: [name(r.key)],
				after: r.after
			});
		else if (r.status === 'removed') removed.push({ i, key: r.key });
		else
			nested.push(
				...valueChanges(r.before, r.after, rules, [], [name(r.key)]).map(
					(c) => ({ ...c, path: [i, ...c.path] })
				)
			);
	}
	return [
		...nested,
		...removed
			.sort((x, y) => y.i - x.i)
			.map(({ i, key }): Change => ({
				op: 'remove',
				path: [i],
				label: [name(key)],
				before: before[i]
			})),
		...added
	];
}

/** A path as a JSON Pointer (RFC 6901): `~` as `~0`, `/` as `~1`. */
export const pointer = (path: Path) =>
	path
		.map((p) => `/${String(p).replace(/~/g, '~0').replace(/\//g, '~1')}`)
		.join('');

export function jsonPatch(changes: Change[]): PatchOperation[] {
	return changes.map((c) =>
		c.op === 'remove'
			? { op: 'remove', path: pointer(c.path) }
			: {
					op: c.op,
					path: pointer(c.path),
					value: c.after
				}
	);
}

/** Past this many characters a value in the list ends in `…`. */
const SHOWN_LENGTH = 60;

/** A value as the list shows it: text as it is, anything else as JSON, cut short. */
function shown(v: unknown): string {
	const s = typeof v === 'string' ? v : (stringify(v) ?? 'null');
	return s.length > SHOWN_LENGTH ? `${s.slice(0, SHOWN_LENGTH - 1)}…` : s;
}

/** Markdown code that holds any text: fenced by more backticks than it runs. */
function code(s: string): string {
	const run = Math.max(0, ...(s.match(/`+/g) ?? []).map((m) => m.length));
	const fence = '`'.repeat(run + 1);
	const pad = run || s.startsWith(' ') || s.endsWith(' ') ? ' ' : '';
	return `${fence}${pad}${s}${pad}${fence}`;
}

/**
 * The differences as a list to paste into a ticket, headed by what was compared. A diff's
 * columns only one side has are said once, not on every row.
 */
export function markdownOf(
	changes: Change[],
	names: { before: string; after: string },
	columns: TableDiff['columns'] = []
): string {
	const once = new Map(
		columns.filter((c) => c.side !== 'both').map((c) => [c.name, c.side])
	);
	const lines = [
		...[...once].map(([column, side]) =>
			t(side === 'added' ? 'patch.columnAdded' : 'patch.columnRemoved', {
				column: code(column)
			})
		),
		...changes
			.filter((c) => !(c.label.length === 2 && once.has(c.label[1])))
			.map((c) => {
				const path = code(c.label.join('.'));
				if (c.op === 'add')
					return t('patch.added', { path, value: code(shown(c.after)) });
				if (c.op === 'remove')
					return t('patch.removed', { path, value: code(shown(c.before)) });
				return t('patch.changed', {
					path,
					before: code(shown(c.before)),
					after: code(shown(c.after))
				});
			})
	];
	const heading = `**${t('patch.heading', names)}**`;
	if (!lines.length) return `${heading}\n\n${t('patch.none')}\n`;
	return `${heading}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`;
}

/** What a comparison hands on: what it compared, and the differences. */
export interface Compared {
	before: string;
	after: string;
	changes: Change[];
	/** A diff's columns, for markdownOf. */
	columns?: TableDiff['columns'];
}

/**
 * The comparison a document is, at its root, as the page shows it: a diff of two lists when the
 * hints' `$` asks for one, else two objects side by side. Undefined for anything else, three
 * files among them: a patch goes from one to another.
 */
export function comparisonOf(
	value: unknown,
	hints: Hints
): Compared | undefined {
	const root = hints.$;
	if (root?.view === 'diff') {
		const lists = rowLists(value);
		if (!lists) return undefined;
		const [before, a, after, b] = lists;
		const rules = compareRules(hints, [], root, 2);
		const diff = diffRows(a, b, undefined, rules);
		return {
			before,
			after,
			changes: rowChanges(a, diff, rules),
			columns: diff.columns
		};
	}
	if (!isPlainObject(value)) return undefined;
	const sides = Object.entries(value);
	if (sides.length !== 2 || !sides.every(([, v]) => isPlainObject(v)))
		return undefined;
	const [[before, a], [after, b]] = sides;
	const rules = compareRules(hints, [], root, 1);
	return {
		before,
		after,
		changes: valueChanges(a, b, rules)
	};
}
