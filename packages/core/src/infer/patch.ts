// Hands on a comparison's differences: as a JSON Patch (RFC 6902) that turns the first side into
// the second, and as a short Markdown list a person pastes into a ticket. Both list what the page
// shows as differing: under the comparison's rules (compare.ts), lists of objects matched by their
// id as a pivot lines them up, a diff's rows by its key.
import { formatCount } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';
import {
	compareRules,
	sameUnder,
	unmatchedRules,
	unusedKeys,
	type CompareRules,
	type UnmatchedRule,
	type UnusedKey
} from './compare';
import {
	copyKeepingWritten,
	rememberSpelling,
	rememberWritten,
	spellingAt,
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
import { asSpelledJson, stringify } from './json';
import type { TranslationsFound } from './placeholders';
import { shorten } from './shorten';
import type { ExpectedChanges } from './aui';
import {
	freeName,
	identityField,
	itemName as nameIn,
	listKey,
	matchItems
} from './match-items';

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

/** Remembers on a change how its `before` and `after` are spelled where they stand, `a[ka]` and `b[kb]`; returns it. */
function spell<T extends Change | SeenExpected>(
	c: T,
	a: unknown,
	ka: string | number,
	b: unknown,
	kb: string | number = ka
): T {
	for (const [side, holder, key] of [
		['before', a, ka],
		['after', b, kb]
	] as const) {
		const text = spellingAt(holder, key);
		if (text !== undefined) rememberSpelling(c, side, text, c[side]);
	}
	return c;
}

/** Spells the change of a value itself, among those found at and below it: the ones below are spelled where they are found. */
const spellOwn = (
	changes: Change[],
	depth: number,
	...where: [unknown, string | number, unknown, (string | number)?]
) => {
	for (const c of changes) if (c.path.length === depth) spell(c, ...where);
	return changes;
};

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
			spellOwn(
				valueChanges(
					a[k],
					b[k],
					rules,
					[...path, k],
					[...label, k],
					writtenPair(a, k, b)
				),
				path.length + 1,
				a,
				k,
				b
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
	const id = listKey([a, b], rule?.by);
	const names: string[] = [];
	if (id) {
		const { from, nameOf } = matchItems(a, b, id);
		const taken = new Set<string>();
		for (const [i, x] of a.entries())
			names.push(freeName(nameIn(x, id, nameOf, i), taken));
		const after = new Map(from.map((i, j) => [i, j]));
		a.forEach((x, i) => {
			const j = after.get(i);
			if (j === undefined) removed.push(i);
			else
				nested.push(
					...valueChanges(x, b[j], rules, [...path, i], [...label, names[i]])
				);
		});
		from.forEach((i, j) => {
			if (i < 0) added.push(j);
		});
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
				...spellOwn(
					valueChanges(
						a[i],
						b[i],
						rules,
						[...path, i],
						[...label, String(i)],
						writtenPair(a, i, b)
					),
					path.length + 1,
					a,
					i,
					b
				)
			);
		for (let i = both; i < a.length; i++) removed.push(i);
		for (let j = both; j < b.length; j++) added.push(j);
	}
	return [
		...nested,
		...removed.reverse().map(
			(i) =>
				spellOwn(
					[
						change(
							{
								op: 'remove',
								path: [...path, i],
								label: [...label, names[i] ?? String(i)],
								before: a[i]
							},
							writtenPair(a, i, undefined)
						)
					],
					path.length + 1,
					a,
					i,
					undefined
				)[0]
		),
		...added.map(
			(j) =>
				spellOwn(
					[
						change(
							{
								op: 'add',
								path: [...path, '-'],
								label: [...label, itemName(b, j)],
								after: b[j]
							},
							writtenPair(undefined, j, b)
						)
					],
					path.length + 1,
					undefined,
					j,
					b
				)[0]
		)
	];
}

/** Names an added item as a list does: by its id, else by what it holds. */
function itemName(list: unknown[], j: number): string {
	const x = list[j];
	const id = isPlainObject(x) ? identityField([[x]]) : undefined;
	return id ? String((x as Record<string, unknown>)[id]) : shownAt(list, j);
}

/**
 * Lists a diff's differences, as diffRows found them: each matched row's own (columns only one side
 * has included, so the patch is whole), then removed rows from the end back, then added rows.
 */
export function rowChanges(diff: TableDiff, rules?: CompareRules): Change[] {
	const nested: Change[] = [];
	const removed: Change[] = [];
	const added: Change[] = [];
	for (const r of diff.rows) {
		const label = [r.label];
		if (r.place === undefined)
			added.push({ op: 'add', path: ['-'], label, after: r.after });
		else if (r.status === 'removed')
			removed.push({ op: 'remove', path: [r.place], label, before: r.before });
		else
			nested.push(
				...valueChanges(r.before, r.after, rules, [], label)
					// A change as expected isn't a difference: it is listed apart (expectedSeen).
					.filter((c) => !r.expected.includes(String(c.path[0])))
					.map((c) => {
						const moved = copyKeepingWritten(c);
						moved.path = [r.place!, ...c.path];
						return moved;
					})
			);
	}
	return [
		...nested,
		...removed.sort((x, y) => Number(y.path[0]) - Number(x.path[0])),
		...added
	];
}

/** Lists the changes as JSON Patch operations; written out by patchText, so numbers keep their decimals. */
export function jsonPatch(changes: Change[]): PatchOperation[] {
	return changes.map((c): PatchOperation => {
		if (c.op === 'remove') return { op: 'remove', path: pointer(c.path) };
		const op = { op: c.op, path: pointer(c.path), value: c.after };
		const written = writtenAt(c, 'after');
		if (written) rememberWritten(op, 'value', written);
		const spelled = spellingAt(c, 'after');
		if (spelled !== undefined) rememberSpelling(op, 'value', spelled, c.after);
		return op;
	});
}

/** Writes the changes as a JSON Patch, each number as its file spells it: `16.90`, still a number. */
export const patchText = (changes: Change[]) =>
	`${stringify(jsonPatch(changes), 2, asSpelledJson)}\n`;

/** Sets the length past which a value in the list is cut and ends in `…`. */
const SHOWN_LENGTH = 60;

/** Writes the value at `holder[key]` for the list: text as it is, anything else as JSON, a number as its file spells it; cut short. */
function shownAt(holder: object, key: string | number): string {
	const v = (holder as Record<string | number, unknown>)[key];
	if (typeof v === 'string') return shorten(v, SHOWN_LENGTH);
	// A list of one: a number's spelling is kept by what holds it.
	const alone = [v];
	const written = writtenAt(holder, key);
	if (written) rememberWritten(alone, 0, written);
	const spelled = spellingAt(holder, key);
	if (spelled !== undefined) rememberSpelling(alone, 0, spelled, v);
	return shorten(
		stringify(alone, undefined, asSpelledJson).slice(1, -1),
		SHOWN_LENGTH
	);
}

/** Writes one side of a change for the list. */
const shown = (c: Change | SeenExpected, side: 'before' | 'after') =>
	shownAt(c, side);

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
						value: code(shown(c, 'after'))
					});
				if (c.op === 'remove')
					return t('patch.removed', {
						path,
						value: code(shown(c, 'before'))
					});
				return t('patch.changed', {
					path,
					before: code(shown(c, 'before')),
					after: code(shown(c, 'after'))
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
			before: code(shown(e, 'before')),
			after: code(shown(e, 'after'))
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
	/** Says, for each `by` that can't match the items it is on, why, and what matches a diff's instead. */
	keyNotes?: string[];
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
			spell(
				change(
					{
						label: [r.label, field],
						before: r.before?.[field],
						after: r.after?.[field],
						note: expected?.[String(r.key)]?.[field]?.note
					},
					writtenPair(r.before, field, r.after)
				),
				r.before,
				field,
				r.after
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
			changes: rowChanges(diff, rules),
			columns: diff.columns,
			expected: expectedSeen(diff, root.expected),
			unmatched: unmatchedRules(auiOptions, [], [...a, ...b], 2),
			keyNotes: diffKeyNotes(diff, {
				names: { before, after },
				auiOptions,
				at: [],
				rules,
				lists: [a, b]
			})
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
		unmatched: unmatchedRules(auiOptions, [], [a, b], 1),
		keyNotes: unusedKeys(
			auiOptions,
			[],
			rules,
			{ [before]: [a], [after]: [b] },
			1
		).map(unusedKeyNote)
	};
}

/** Says why a list's items can't be matched by the field its `by` states. */
export function unusedKeyNote(k: UnusedKey): string {
	const { at, field, side = '', reason, value = '', count = 0 } = k;
	if (reason === 'noList') return t('compare.keyNoList', { field });
	if (reason === 'missing')
		return at === undefined
			? t('compare.keyMissing', { field, list: side })
			: t('compare.keyMissingIn', { path: at, field, list: side });
	const values = {
		field,
		list: side,
		value: shorten(value, SHOWN_LENGTH),
		count,
		n: formatCount(count, uiLanguage())
	};
	return at === undefined
		? t('compare.keyRepeated', values)
		: t('compare.keyRepeatedIn', { ...values, path: at });
}

/**
 * Says why a diff's stated key isn't what its items match by, and what they match by instead; and the same of
 * the lists inside its items.
 */
export function diffKeyNotes(
	diff: TableDiff,
	o: {
		names: { before: string; after: string };
		auiOptions: AuiOptions;
		at: Path;
		rules: CompareRules | undefined;
		lists: readonly [readonly unknown[], readonly unknown[]];
	}
): string[] {
	const { names, auiOptions, at, rules, lists } = o;
	const p = diff.keyProblem;
	const own = p && [
		unusedKeyNote({ ...p, side: names[p.side] }),
		diff.key === undefined
			? t('compare.matchedByValues')
			: t('compare.matchedByField', { field: diff.key })
	];
	const inside = unusedKeys(
		auiOptions,
		at,
		rules,
		{ [names.before]: lists[0], [names.after]: lists[1] },
		2
	);
	return [...(own ? [own.join(' ')] : []), ...inside.map(unusedKeyNote)];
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
			spell(
				change(
					{ label: c.label, before: c.before, after: c.after, note: e.note },
					[writtenAt(c, 'before'), writtenAt(c, 'after')]
				),
				c,
				'before',
				c,
				'after'
			)
		);
		return false;
	});
	return { changes: kept, expected: seen };
}
