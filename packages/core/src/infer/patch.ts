// Hands on a comparison's differences: as a JSON Patch (RFC 6902) that turns the first side into
// the second, and as a short Markdown list a person pastes into a ticket. Both list what the page
// shows as differing: under the comparison's rules (compare.ts), lists of objects matched by their
// id as a pivot lines them up, a diff's rows by its key.
import { t } from '../i18n/language.svelte';
import {
	compareRules,
	sameUnder,
	unmatchedRules,
	type CompareRules,
	type UnmatchedRule
} from './compare';
import {
	copyKeepingWritten,
	rememberWritten,
	writtenAt,
	writtenPair,
	type WrittenPair
} from './values/written-digits';
import {
	diffRows,
	rowLists,
	type TableDiff,
	placeOf,
	sameCellValue
} from './diff';
import { isPlainObject, pointerOf as pointer } from './guards';
import type { AuiOptions, Path } from './aui';
import { stringify } from './json';
import type { TranslationsFound } from './placeholders';
import { shorten } from './shorten';
import type { ExpectedChanges } from './aui';
import { identityField, uniqueIn } from './shape';

/** Describes one difference: where it is in the first side, as a pointer's path and as a label. */
export interface Change {
	op: 'add' | 'remove' | 'replace';
	/** Locates the difference in the first side; `-` appends to a list. */
	path: Path;
	/** Names the place as the comparison does: keys, a list item's id, a row's key. */
	label: string[];
	before?: unknown;
	after?: unknown;
}

/** Lists RFC 6902's operations, the ones a comparison makes. */
export type PatchOperation =
	| { op: 'add' | 'replace'; path: string; value: unknown }
	| { op: 'remove'; path: string };

/** Remembers on a change the digits its `before` and `after` were written with (writtenPair), and returns it. */
function change<T extends Change | SeenExpected>(
	c: T,
	written: WrittenPair | undefined
): T {
	if (written?.[0]) rememberWritten(c, 'before', written[0]);
	if (written?.[1]) rememberWritten(c, 'after', written[1]);
	return c;
}

/**
 * Lists what turns `a` into `b`, under `rules` (paths inside a side). Within one list, its items'
 * own changes come first, then removals from the end back, then additions, so every index
 * still points where it did in `a`. `written`: the digits `a` and `b` were written with, where they
 * are numbers a double doesn't hold (writtenPair).
 */
export function valueChanges(
	a: unknown,
	b: unknown,
	rules?: CompareRules,
	path: Path = [],
	label: string[] = [],
	written?: WrittenPair
): Change[] {
	if (rules && !rules(path).compared) return [];
	if (a === undefined && b === undefined) return [];
	if (a === undefined)
		return [change({ op: 'add', path, label, after: b }, written)];
	if (b === undefined)
		return [change({ op: 'remove', path, label, before: a }, written)];
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
		return keys.flatMap((k) =>
			valueChanges(
				a[k],
				b[k],
				rules,
				[...path, k],
				[...label, k],
				writtenPair(a, k, b)
			)
		);
	}
	if (Array.isArray(a) && Array.isArray(b))
		return listChanges(a, b, rules, path, label);
	return sameUnder(a, b, rules, path, false, written)
		? []
		: [
				change(
					{
						op: 'replace',
						path,
						label,
						before: a,
						after: b
					},
					written
				)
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
	const added: number[] = [];
	const id = matchedBy([a, b], rule?.by);
	if (id) {
		const keyOf = (x: unknown) => String((x as Record<string, unknown>)[id]);
		const after = new Map(b.map((x, j) => [keyOf(x), j]));
		a.forEach((x, i) => {
			const k = keyOf(x);
			const j = after.get(k);
			if (j === undefined) return void removed.push(i);
			nested.push(...valueChanges(x, b[j], rules, [...path, i], [...label, k]));
			after.delete(k);
		});
		added.push(...after.values());
	} else if (rule?.unordered) {
		const left = b.map((_, j) => j);
		a.forEach((x, i) => {
			const j = left.findIndex((k) =>
				sameUnder(x, b[k], rules, [...path, i], false, writtenPair(a, i, b, k))
			);
			if (j < 0) removed.push(i);
			else left.splice(j, 1);
		});
		added.push(...left);
	} else {
		const both = Math.min(a.length, b.length);
		for (let i = 0; i < both; i++)
			nested.push(
				...valueChanges(
					a[i],
					b[i],
					rules,
					[...path, i],
					[...label, String(i)],
					writtenPair(a, i, b)
				)
			);
		for (let i = both; i < a.length; i++) removed.push(i);
		for (let j = both; j < b.length; j++) added.push(j);
	}
	return [
		...nested,
		...removed.reverse().map((i) =>
			change(
				{
					op: 'remove',
					path: [...path, i],
					label: [
						...label,
						id ? String((a[i] as Record<string, unknown>)[id]) : String(i)
					],
					before: a[i]
				},
				writtenPair(a, i, undefined)
			)
		),
		...added.map((j) =>
			change(
				{
					op: 'add',
					path: [...path, '-'],
					label: [...label, itemName(b[j])],
					after: b[j]
				},
				writtenPair(undefined, j, b)
			)
		)
	];
}

/** Finds the field a list's items match by: the rules' `by`, else an id field every item has, unique. */
const matchedBy = (lists: unknown[][], by: string | undefined) =>
	uniqueIn(lists, by) ?? identityField(lists);

/** Names an added item as a list does: by its id, else by what it holds. */
function itemName(x: unknown): string {
	const id = isPlainObject(x) ? identityField([[x]]) : undefined;
	return id ? String((x as Record<string, unknown>)[id]) : shown(x);
}

/**
 * Lists a diff's differences, as diffRows found them: each matched row's own (columns only one side
 * has included, so the patch is whole), then removed rows from the end back, then added rows.
 */
/** Names an item of a diff as its changes are labeled: by its key column and key, or by its place. */
const rowName = (diff: TableDiff, key: string | number) =>
	diff.key === undefined ? `[${key}]` : `${diff.key} ${key}`;

export function rowChanges(
	before: Record<string, unknown>[],
	diff: TableDiff,
	rules?: CompareRules
): Change[] {
	const name = (key: string | number) => rowName(diff, key);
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
				...valueChanges(r.before, r.after, rules, [], [name(r.key)])
					// A change as expected isn't a difference: it is listed apart (expectedSeen).
					.filter((c) => !r.expected.includes(String(c.path[0])))
					.map((c) => {
						const moved = copyKeepingWritten(c);
						moved.path = [i, ...c.path];
						return moved;
					})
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

export function jsonPatch(changes: Change[]): PatchOperation[] {
	return changes.map((c): PatchOperation => {
		if (c.op === 'remove') return { op: 'remove', path: pointer(c.path) };
		const op = { op: c.op, path: pointer(c.path), value: c.after };
		const written = writtenAt(c, 'after');
		if (written) rememberWritten(op, 'value', written);
		return op;
	});
}

/** Sets the length past which a value in the list is cut and ends in `…`. */
const SHOWN_LENGTH = 60;

/** Writes a value for the list: text as it is, anything else as JSON, cut short. */
function shown(v: unknown, written?: string): string {
	const s = written ?? (typeof v === 'string' ? v : (stringify(v) ?? 'null'));
	return shorten(s, SHOWN_LENGTH);
}

/** Wraps any text in a markdown code fence, using more backticks than the longest run inside it. */
function code(s: string): string {
	const run = Math.max(0, ...(s.match(/`+/g) ?? []).map((m) => m.length));
	const fence = '`'.repeat(run + 1);
	const pad = run || s.startsWith(' ') || s.endsWith(' ') ? ' ' : '';
	return `${fence}${pad}${s}${pad}${fence}`;
}

/**
 * Writes the differences as a list to paste into a ticket, headed by what was compared. A diff's
 * columns only one side has are said once, not on every row.
 */
export function markdownOf(
	changes: Change[],
	names: { before: string; after: string },
	columns: TableDiff['columns'] = [],
	expected: SeenExpected[] = [],
	translations?: TranslationsFound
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
					return t('patch.added', {
						path,
						value: code(shown(c.after, writtenAt(c, 'after')))
					});
				if (c.op === 'remove')
					return t('patch.removed', {
						path,
						value: code(shown(c.before, writtenAt(c, 'before')))
					});
				return t('patch.changed', {
					path,
					before: code(shown(c.before, writtenAt(c, 'before'))),
					after: code(shown(c.after, writtenAt(c, 'after')))
				});
			})
	];
	const heading = `**${t('patch.heading', names)}**`;
	const body = lines.length
		? lines.map((l) => `- ${l}`).join('\n')
		: t('diff.noChanges');
	return `${heading}\n\n${body}\n${expectedList(expected)}${wrongList(translations)}`;
}

/** Writes the translations whose placeholders are wrong, under their own heading. */
function wrongList(found: TranslationsFound | undefined): string {
	if (!found?.wrong.length) return '';
	const lines = found.wrong.map(
		(w) => `- ${code(w.key)} (${w.language}): ${w.problems.join(' ')}`
	);
	return `\n**${t('placeholders.heading')}**\n\n${lines.join('\n')}\n`;
}

/** Writes the changes that happened as expected, under their own heading, each with its reason. */
function expectedList(expected: SeenExpected[]): string {
	if (!expected.length) return '';
	const lines = expected.map((e) => {
		const values = {
			path: code(e.label.join('.')),
			before: code(shown(e.before, writtenAt(e, 'before'))),
			after: code(shown(e.after, writtenAt(e, 'after')))
		};
		return e.note
			? t('patch.expectedNoted', { ...values, note: e.note })
			: t('patch.changed', values);
	});
	return `\n**${t('patch.expectedHeading')}**\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`;
}

/** Holds what a comparison hands on: what it compared, and the differences. */
export interface Compared {
	before: string;
	after: string;
	changes: Change[];
	/** Holds a diff's columns, for markdownOf. */
	columns?: TableDiff['columns'];
	/** Lists the changes that happened as expected: not differences, listed apart with their reasons. */
	expected?: SeenExpected[];
	/** Lists the paths with a `compare` that match nothing compared, so leave nothing out (unmatchedRules). */
	unmatched?: UnmatchedRule[];
}

/** Holds a change that happened as an expected change says: where, from what to what, and why. */
export interface SeenExpected {
	label: string[];
	before: unknown;
	after: unknown;
	note?: string;
}

/** Lists the changes a diff found as expected, each with the reason `expected` gives it. */
export function expectedSeen(
	diff: TableDiff,
	expected: ExpectedChanges | undefined
): SeenExpected[] {
	return diff.rows.flatMap((r) =>
		r.expected.map((field) =>
			change(
				{
					label: [rowName(diff, r.key), field],
					before: r.before?.[field],
					after: r.after?.[field],
					note: expected?.[String(r.key)]?.[field]?.note
				},
				writtenPair(r.before, field, r.after)
			)
		)
	);
}

/**
 * Finds the comparison a document is, at its root, as shown on the page: a diff of two lists when the
 * options' `$` asks for one, else two objects side by side. Undefined for anything else, three
 * files among them: a patch goes from one to another.
 */
export function comparisonOf(
	value: unknown,
	auiOptions: AuiOptions
): Compared | undefined {
	const root = auiOptions.$;
	if (root?.view === 'diff') {
		const lists = rowLists(value);
		if (!lists) return undefined;
		const [before, a, after, b] = lists;
		const rules = compareRules(auiOptions, [], root, 2);
		const diff = diffRows(a, b, undefined, rules, root.expected);
		return {
			before,
			after,
			changes: rowChanges(a, diff, rules),
			columns: diff.columns,
			expected: expectedSeen(diff, root.expected),
			unmatched: unmatchedRules(auiOptions, [], [...a, ...b], 2)
		};
	}
	if (!isPlainObject(value)) return undefined;
	const sides = Object.entries(value);
	if (sides.length !== 2 || !sides.every(([, v]) => isPlainObject(v)))
		return undefined;
	const [[before, a], [after, b]] = sides;
	const rules = compareRules(auiOptions, [], root, 1);
	return {
		before,
		after,
		...splitExpected(valueChanges(a, b, rules), root?.expected),
		unmatched: unmatchedRules(auiOptions, [], [a, b], 1)
	};
}

/**
 * Sets apart, of the changes between two objects, those an expected change names exactly (by the
 * place and field it keeps them by, see placeOf): they aren't differences, and are listed with their
 * reasons.
 */
export function splitExpected(
	changes: Change[],
	expected: ExpectedChanges | undefined
): { changes: Change[]; expected: SeenExpected[] } {
	if (!expected) return { changes, expected: [] };
	const seen: SeenExpected[] = [];
	const kept = changes.filter((c) => {
		if (c.op !== 'replace') return true;
		const { key, field } = placeOf(c.path);
		const e = expected[key]?.[field];
		if (!e || !sameCellValue(c.before, e.from) || !sameCellValue(c.after, e.to))
			return true;
		seen.push(
			change(
				{ label: c.label, before: c.before, after: c.after, note: e.note },
				[writtenAt(c, 'before'), writtenAt(c, 'after')]
			)
		);
		return false;
	});
	return { changes: kept, expected: seen };
}
