// Hands on a comparison's differences: as a JSON Patch (RFC 6902) that turns the first side into
// the second, and as a short Markdown list a person pastes into a ticket. Both list what the page
// shows as differing: under the comparison's rules (compare.ts), lists of objects matched by their
// id as a pivot lines them up, a diff's rows by its key.
import { sharedStart } from './shared-ends';
import { formatCount } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';
import {
	anyCompared,
	compareRules,
	listPattern,
	sameText,
	sameUnder,
	unmatchedRules,
	unusedKeys,
	type CompareRules,
	type UnmatchedRule,
	type UnusedKey
} from './compare';
import { formulaAt, hangFormula } from './values/cell-looks';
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
	comparedColumns,
	diffRows,
	rowLists,
	sameCellValue,
	type MissedChange,
	type TableDiff
} from './diff';
import { isPlainObject, pointerOf as pointer } from './guards';
import { own } from './record';
import {
	EACH,
	type AuiOptions,
	type FieldOptions,
	type Path,
	optionsAt
} from './aui';
import { valueName } from './values';
import { asSpelledJson, stringify } from './json';
import type { TranslationsFound } from './placeholders';
import { shorten } from './shorten';
import type { ExpectedChanges } from './aui';
import { ExpectedPlaces } from './expected-places';
import { NOT_IN_FIRST } from './match-items';
import { namedLeftOut } from './left-out';
import { comparesLanguages } from './shape';
import {
	areObjectLists,
	listKeys,
	pairLists,
	type ListKeys
} from './list-keys';

/** Describes one difference: where it is in the first side, as a pointer's path and as a label. */
export interface Change {
	op: 'add' | 'remove' | 'replace';
	/** Locates the difference in the first side; `-` appends to a list. */
	path: Path;
	/** Names the place as the comparison does: keys, a list item's id, a row's key. */
	label: string[];
	before?: unknown;
	after?: unknown;
	/** Holds the names the options give its values (withNames). */
	names?: ValueNames;
}

/** Holds the names the `values` option gives the two sides of a change: `50` shown as `error`. */
export interface ValueNames {
	before?: string;
	after?: string;
}

/**
 * Lists RFC 6902's operations, the ones a comparison makes. `text` is the value as the page shows it, where the
 * options name it, or a formula without a result: a member the RFC doesn't define, which whatever applies the patch ignores.
 */
export type PatchOperation =
	| { op: 'add' | 'replace'; path: string; value: unknown; text?: string }
	| { op: 'remove'; path: string };

/** Remembers on a change the digits its `before` and `after` were written with, and their formulas (writtenPair); returns it. */
function change<T extends Change | SeenExpected>(
	c: T,
	written: WrittenPair | undefined
): T {
	if (written?.[0]) rememberWritten(c, 'before', written[0]);
	if (written?.[1]) rememberWritten(c, 'after', written[1]);
	const [before, after] = written?.[2] ?? [];
	if (before) hangFormula(c, 'before', before);
	if (after) hangFormula(c, 'after', after);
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

/** Holds where the values of a change are, and how they are compared. */
interface At {
	rules?: CompareRules;
	keys: ListKeys;
	path: Path;
	/** Holds the path as the comparison names it: an item by what names it. */
	label: string[];
	/** Counts the labels before those of a side: a diff's row. */
	above: number;
	/** Collects the field of each difference the rules leave out, a list's items as `[]`: `lines[].price`. */
	leftOut?: string[];
}

/** Adds `a` and `b` to what the rules leave out, where they differ without them. */
function leaveOut(a: unknown, b: unknown, at: At, written?: WrittenPair) {
	const { leftOut, path, keys } = at;
	if (leftOut && !sameUnder(a, b, undefined, { path, written, keys }))
		leftOut.push(listPattern(path).replace(/^\$\.?/, ''));
}

/** Says what the rules leave out of a comparison (At.leftOut): how many differences, and in which fields. */
function leftOutByRules(leftOut: readonly string[]): string[] {
	if (!leftOut.length) return [];
	if (leftOut.includes('')) return [t('compare.leftOutAll')];
	return [
		t('compare.leftOutByRules', {
			count: leftOut.length,
			n: formatCount(leftOut.length, uiLanguage()),
			names: namedLeftOut(leftOut)
		})
	];
}

/** Gives the rule at a place. */
const ruleAt = ({ rules, path, label, above }: At) =>
	rules?.(path, label.slice(above));

/** Moves on to a value inside: a field, or an item by its place and its name. */
const into = (at: At, key: string | number, name = String(key)): At => ({
	...at,
	path: [...at.path, key],
	label: [...at.label, name]
});

/** Compares two values at a place. */
const same = (a: unknown, b: unknown, at: At, written?: WrittenPair) =>
	sameUnder(a, b, at.rules, {
		path: at.path,
		named: at.label.slice(at.above),
		written,
		keys: at.keys
	});

/** Tells whether the rules compare anything of what only one side has (anyCompared). */
const listed = (v: unknown, at: At, inFirst: boolean) =>
	anyCompared(
		v,
		at.rules,
		{ path: at.path, named: at.label.slice(at.above), keys: at.keys },
		inFirst
	);

/**
 * Lists what turns `a` into `b`, under `rules` (paths inside a side). Within one list, its items'
 * own changes come first, then removals from the end back, then additions, so every index
 * still points where it did in `a`. `keys`: the keys guessed for the lists inside, for two rows of a diff;
 * `label` names those rows, and `leftOut` collects the fields the rules leave a difference out of.
 */
export const valueChanges = (
	a: unknown,
	b: unknown,
	rules?: CompareRules,
	{
		keys = listKeys(() => [[a, b]], rules),
		label = [],
		leftOut
	}: { keys?: ListKeys; label?: string[]; leftOut?: string[] } = {}
): Change[] =>
	changesAt(a, b, {
		rules,
		keys,
		path: [],
		label,
		above: label.length,
		leftOut
	});

/** Lists the changes at a place and below it. `written`: the digits `a` and `b` were written with (writtenPair). */
function changesAt(
	a: unknown,
	b: unknown,
	at: At,
	written?: WrittenPair
): Change[] {
	const { path, label } = at;
	if (a === undefined && b === undefined) return [];
	if (ruleAt(at)?.compared === false) {
		leaveOut(a, b, at, written);
		return [];
	}
	if (
		(a === undefined || b === undefined)
		&& !listed(a ?? b, at, b === undefined)
	) {
		leaveOut(a, b, at);
		return [];
	}
	if (a === undefined)
		return [change({ op: 'add', path, label, after: b }, written)];
	if (b === undefined)
		return [change({ op: 'remove', path, label, before: a }, written)];
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
		return keys.flatMap((k) =>
			spellOwn(
				changesAt(own(a, k), own(b, k), into(at, k), writtenPair(a, k, b)),
				path.length + 1,
				a,
				k,
				b
			)
		);
	}
	if (Array.isArray(a) && Array.isArray(b)) return listChanges(a, b, at);
	if (same(a, b, at, written)) {
		leaveOut(a, b, at, written);
		return [];
	}
	return [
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

function listChanges(a: unknown[], b: unknown[], at: At): Change[] {
	const rule = ruleAt(at);
	if (
		rule?.match !== 'position' && areObjectLists([a, b])
			? a.length === b.length && a.every((x, i) => sameText(x, b[i]))
			: same(a, b, at)
	) {
		leaveOut(a, b, at);
		return [];
	}
	const { path, label } = at;
	const nested: Change[] = [];
	const removed: [number, string][] = [];
	const added: [number, string | undefined][] = [];
	const { by, items, placed } = pairLists([a, b], rule, {
		path,
		named: label.slice(at.above),
		keys: at.keys,
		same: at.rules?.same
	});
	for (const [name, [i, j]] of items)
		if (i === undefined)
			added.push([j!, by === 'name' && !placed.has(name) ? name : undefined]);
		else if (j === undefined) removed.push([i, name]);
		else {
			const inside = into(at, i, name);
			const written = writtenPair(a, i, b, j);
			if (by === 'sameness') leaveOut(a[i], b[j], inside, written);
			else if (!sameText(a[i], b[j]))
				nested.push(
					...spellOwn(
						changesAt(a[i], b[j], inside, written),
						path.length + 1,
						a,
						i,
						b,
						j
					)
				);
		}
	/** Keeps the items only one side has that the rules compare; the others go to what is left out. */
	const kept = (item: unknown, inside: At, inFirst: boolean) => {
		const has = listed(item, inside, inFirst);
		if (!has) leaveOut(item, undefined, inside);
		return has;
	};
	const gone = removed.filter(([i, name]) =>
		kept(a[i], into(at, i, name), true)
	);
	const come = added.filter(([j, name]) =>
		kept(b[j], into(at, NOT_IN_FIRST, name ?? String(j)), false)
	);
	return [
		...nested,
		...gone.reverse().map(
			([i, name]) =>
				spellOwn(
					[
						change(
							{
								op: 'remove',
								path: [...path, i],
								label: [...label, name],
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
		...come.map(
			([j, name]) =>
				spellOwn(
					[
						change(
							{
								op: 'add',
								path: [...path, '-'],
								label: [...label, name ?? shownAt(b, j)],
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

/**
 * Lists a diff's differences, as diffRows found them: each matched row's own (columns only one side
 * has included, so the patch is whole), then removed rows from the end back, then added rows. `leftOut` as in
 * valueChanges.
 */
function rowChanges(
	diff: TableDiff,
	rules?: CompareRules,
	leftOut?: string[]
): Change[] {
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
				...valueChanges(r.before, r.after, rules, {
					keys: diff.listKeys,
					label,
					leftOut
				})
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
		const text = c.names?.after ?? formulaAt(c, 'after');
		const op = {
			op: c.op,
			path: pointer(c.path),
			value: c.after,
			...(text !== undefined && { text })
		};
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
	const formula = formulaAt(holder, key);
	if (formula !== undefined) return shorten(formula, SHOWN_LENGTH);
	// Empty text would leave nothing to see.
	if (typeof v === 'string') return shorten(v, SHOWN_LENGTH) || '""';
	// A list of one: a number's spelling is kept by what holds it.
	const alone = [v];
	const written = writtenAt(holder, key);
	if (written) rememberWritten(alone, 0, written);
	const spelled = spellingAt(holder, key);
	if (spelled !== undefined) rememberSpelling(alone, 0, spelled, v);
	return shorten(
		stringify(alone, undefined, asListed).slice(1, -1),
		SHOWN_LENGTH
	);
}

/** Writes a value of an item for the list: a number as its file spells it, a formula without a result as itself. */
function asListed(this: unknown, key: string, v: unknown): unknown {
	return formulaAt(this, key) ?? asSpelledJson.call(this, key, v);
}

/** Writes one side of a change for the list: its name where the options give one. */
const shown = (c: Change | SeenExpected, side: 'before' | 'after') => {
	const name = c.names?.[side];
	return name === undefined ? shownAt(c, side) : shorten(name, SHOWN_LENGTH);
};

/** Sets how much of two long texts is shown before the place they part at. */
const SHOWN_BEFORE = 20;

/**
 * Writes both sides of a change, so that they look apart: `1` and `"1"` where one is text, the part of two
 * long texts around where they part.
 */
function shownSides(
	c: Change | SeenExpected
): Record<'before' | 'after', string> {
	const before = shown(c, 'before');
	const after = shown(c, 'after');
	if (before !== after) return { before: code(before), after: code(after) };
	if (typeof c.before !== 'string' || typeof c.after !== 'string') {
		const quoted = (v: unknown, text: string) =>
			code(typeof v === 'string' ? stringify(text) : text);
		return { before: quoted(c.before, before), after: quoted(c.after, after) };
	}
	const [x, y] = [c.before, c.after];
	const from = Math.max(0, sharedStart(x, y) - SHOWN_BEFORE);
	const part = (s: string) =>
		code(`${from ? '…' : ''}${shorten(s.slice(from), SHOWN_LENGTH)}`);
	return { before: part(x), after: part(y) };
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
 * columns only one side has are said once, not on every row. `leftOut`: what isn't compared, a sentence each,
 * said below: without it, "No differences" would claim more than was looked at.
 */
export function markdownOf(
	changes: Change[],
	names: {
		before: string;
		after: string;
		leftOut?: readonly string[];
		/** Lists the expected changes that didn't happen, said below too. */
		missed?: readonly MissedChange[];
	},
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
				return t('patch.changed', { path, ...shownSides(c) });
			})
	];
	const heading = `**${t('patch.heading', names)}**`;
	const { leftOut = [] } = names;
	const none = t(leftOut.length ? 'patch.noneCompared' : 'diff.noChanges');
	const body = lines.length ? lines.map((l) => `- ${l}`).join('\n') : none;
	const left = leftOut.length ? `\n${leftOut.join('\n')}\n` : '';
	return `${heading}\n\n${body}\n${left}${missedList(names.missed ?? [])}${expectedList(expected)}${wrongList(translations)}`;
}

/** Writes the expected changes that didn't happen, under their own heading: what each value is instead. */
function missedList(missed: readonly MissedChange[]): string {
	if (!missed.length) return '';
	const lines = missed.map((m) => {
		const line = t('patch.missed', {
			path: code(m.label.join('.')),
			before: code(shownAt(m, 'from')),
			after: code(shownAt(m, 'to')),
			now: m.now === undefined ? t('patch.nothing') : code(shownAt(m, 'now'))
		});
		return `- ${m.note ? `${line} (${m.note})` : line}`;
	});
	return `\n**${t('patch.missedHeading')}**\n\n${lines.join('\n')}\n`;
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
		const values = { path: code(e.label.join('.')), ...shownSides(e) };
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
	/** Lists the expected changes that didn't happen. */
	missed?: MissedChange[];
	/** Says what the comparison leaves out of what it was given, a sentence each. */
	leftOut?: string[];
	/** Lists the paths with a `compare` that match nothing compared, so leave nothing out (unmatchedRules). */
	unmatched?: UnmatchedRule[];
	/** Says, for each `by` that can't match the items it is on, why, and what matches a diff's instead. */
	keyNotes?: string[];
}

/** Holds a change that happened as an expected change says: where, from what to what, and why. */
export interface SeenExpected {
	/** Locates the change in the first side, as a Change's path does. */
	path: Path;
	label: string[];
	before: unknown;
	after: unknown;
	note?: string;
	names?: ValueNames;
}

/**
 * Names the values of a comparison's changes as the page shows them. `optionsOf` gives the options of a field by
 * the side it is on and its path there, as a Change has it.
 */
function withNames(
	compared: Compared,
	optionsOf: (side: string, path: Path) => FieldOptions | undefined
): Compared {
	for (const c of [...compared.changes, ...(compared.expected ?? [])]) {
		const before = valueName(c.before, optionsOf(compared.before, c.path));
		const after = valueName(c.after, optionsOf(compared.after, c.path));
		if (before !== undefined || after !== undefined)
			c.names = { before, after };
	}
	return compared;
}

/** Lists the changes a diff found as expected, each with the reason `expected` gives it. */
function expectedSeen(
	diff: TableDiff,
	expected: ExpectedChanges | undefined
): SeenExpected[] {
	return diff.rows.flatMap((r) =>
		r.expected.map((field) =>
			spell(
				change(
					{
						path: [r.place ?? '-', field],
						label: [r.label, field],
						before: r.before?.[field],
						after: r.after?.[field],
						note: own(expected?.[String(r.key)] ?? {}, field)?.note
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
 * files among them: a patch goes from one to another. `under` holds the options beneath `auiOptions`, what the
 * files compared state themselves (Combined.stated).
 */
export function comparisonOf(
	value: unknown,
	auiOptions: AuiOptions,
	under?: AuiOptions
): Compared | undefined {
	const root = auiOptions.$;
	const given = {
		at: [],
		auiOptions,
		expected: root?.expected,
		optionsAt: (path: Path) =>
			optionsAt({ auiOptions, schemaOptions: under }, path)
	};
	if (root?.view === 'diff') {
		const lists = rowLists(value);
		if (!lists) return undefined;
		const [before, a, after, b] = lists;
		const rules = compareRules(auiOptions, [], root, 2);
		const languages = comparesLanguages(value as Record<string, unknown>);
		return comparedLists(
			diffRows(a, b, undefined, rules, root.expected, languages),
			{ ...given, names: [before, after], values: [a, b], rules }
		);
	}
	if (!isPlainObject(value)) return undefined;
	const sides = Object.entries(value);
	if (sides.length !== 2 || !sides.every(([, v]) => isPlainObject(v)))
		return undefined;
	const [[before, a], [after, b]] = sides;
	const rules = compareRules(auiOptions, [], root, 1);
	const keys = listKeys(() => [[a, b]], rules, comparesLanguages(value));
	return comparedObjects(keys, {
		...given,
		names: [before, after],
		values: [a, b],
		rules
	});
}

/** Holds the two sides of a comparison, and what it is under. */
export interface ComparedSides<T = unknown> {
	names: readonly [before: string, after: string];
	values: readonly [before: T, after: T];
	/** Says where the comparison is in the document `auiOptions` are of. */
	at: Path;
	auiOptions: AuiOptions;
	rules: CompareRules | undefined;
	expected?: ExpectedChanges;
	/** Gives the options at a path inside the comparison, its side first. */
	optionsAt: (path: Path) => FieldOptions | undefined;
}

/** Says all that a diff of two lists hands on. */
export function comparedLists(
	diff: TableDiff,
	o: ComparedSides<readonly unknown[]>
): Compared {
	const { names, values, at, auiOptions, rules, expected } = o;
	const leftOut: string[] = [];
	return withNames(
		{
			before: names[0],
			after: names[1],
			changes: rowChanges(diff, rules, leftOut),
			leftOut: leftOutByRules(leftOut),
			columns: comparedColumns(diff),
			expected: expectedSeen(diff, expected),
			missed: diff.missed,
			unmatched: unmatchedRules(auiOptions, at, values.flat(), 2),
			keyNotes: diffKeyNotes(diff, o, asWritten)
		},
		// A change's path starts at its row: the options of a column are those of every row.
		(_, path) => o.optionsAt([EACH, ...path.slice(1)])
	);
}

/** Says all that a comparison of two objects hands on. `keys`: what the lists inside them match by. */
export function comparedObjects(keys: ListKeys, o: ComparedSides): Compared {
	const { names, values, at, auiOptions, rules, expected } = o;
	const [before, after] = names;
	const [a, b] = values;
	const leftOut: string[] = [];
	return withNames(
		{
			before,
			after,
			...splitExpected(
				valueChanges(a, b, rules, { keys, leftOut }),
				expected && new ExpectedPlaces(expected, [a, b], rules, keys)
			),
			leftOut: leftOutByRules(leftOut),
			unmatched: unmatchedRules(auiOptions, at, values, 1),
			keyNotes: pivotKeyNotes({ [before]: a, [after]: b }, o, asWritten)
		},
		(side, path) => o.optionsAt([side, ...path])
	);
}

/** Keeps a field's name as the file writes it, as a patch and its notes do. */
const asWritten = (field: string) => field;

/** Says why a list's items can't be matched by the field its `by` states. */
function unusedKeyNote(k: UnusedKey): string {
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
 * the lists inside its items. `label` names a column; a field neither list has, and one under a path, stay as the
 * aui file writes them.
 */
export function diffKeyNotes(
	diff: TableDiff,
	{ names, values, auiOptions, at, rules }: ComparedSides<readonly unknown[]>,
	label: (field: string) => string
): string[] {
	const p = diff.keyProblem;
	const named = (field: string) =>
		diff.columns.some((c) => c.name === field) ? label(field) : field;
	const own = p && [
		unusedKeyNote({
			...p,
			field: named(p.field),
			side: names[p.side === 'before' ? 0 : 1]
		}),
		diff.key === undefined
			? t(
					diff.matchedBy === 'position'
						? 'compare.matchedByPlace'
						: 'compare.matchedByValues'
				)
			: t('compare.matchedByField', { field: named(diff.key) })
	];
	const inside = unusedKeys(
		auiOptions,
		at,
		rules,
		{ [names[0]]: values[0], [names[1]]: values[1] },
		2
	);
	return [...(own ? [own.join(' ')] : []), ...inside.map(unusedKeyNote)];
}

/** Says why the lists inside objects side by side, `sides` by name, can't match by the field stated for them. `label` names it where the sides are the lists and have it. */
export const pivotKeyNotes = (
	sides: Record<string, unknown>,
	{ auiOptions, at, rules }: Pick<ComparedSides, 'auiOptions' | 'at' | 'rules'>,
	label: (field: string) => string
): string[] =>
	unusedKeys(
		auiOptions,
		at,
		rules,
		Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, [v]])),
		1
	).map((k) =>
		unusedKeyNote(
			k.at === undefined && k.reason === 'repeated'
				? { ...k, field: label(k.field) }
				: k
		)
	);

/**
 * Sets apart, of the changes between two objects, those an expected change names exactly (ExpectedPlaces):
 * they aren't differences, and are listed with their reasons, and so are those that didn't happen.
 */
function splitExpected(
	changes: Change[],
	expected: ExpectedPlaces | undefined
): Required<Pick<Compared, 'changes' | 'expected' | 'missed'>> {
	if (!expected) return { changes, expected: [], missed: [] };
	const seen: SeenExpected[] = [];
	const kept = changes.filter((c) => {
		if (c.op !== 'replace') return true;
		const e = expected.at(c.path, c.before);
		if (!e || !sameCellValue(c.after, e.to)) return true;
		seen.push(
			spell(
				change(
					{
						path: c.path,
						label: c.label,
						before: c.before,
						after: c.after,
						note: e.note
					},
					writtenPair(c, 'before', c, 'after')
				),
				c,
				'before',
				c,
				'after'
			)
		);
		return false;
	});
	return { changes: kept, expected: seen, missed: expected.missed() };
}
