// Turns nested lists into one table of their deepest objects, each row saying what it sits under: the
// `unnest` option, a table column's "Split into rows", and the diagram's "Open as table".
import { isDateText } from './values/date-text';
import { isBranch } from './find';
import { isPlainObject } from './guards';
import { own } from './record';
import { EACH, type Path } from './aui';
import { keyWords } from './keys';
import { titleOf } from './shape';
import { titleRank } from './title-rank';
import { formatCount } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';

/** Names a place in the document by the keys and indexes that lead there. */
export type Place = (string | number)[];

/** Lists the keys of `v` a pattern's segment takes, in order: every one for EACH, else that one if it is there. */
function keysAt(v: object, segment: Path[number]): (string | number)[] {
	if (segment === EACH)
		return Array.isArray(v) ? Array.from(v.keys()) : Object.keys(v);
	if (!Object.hasOwn(v, segment)) return [];
	return [Array.isArray(v) ? Number(segment) : segment];
}

/**
 * Walks the places in `value`, in the document's order, that `pattern` matches (EACH taking any
 * item or key), each with its value.
 */
export function* placesMatching(
	value: unknown,
	pattern: Path
): Generator<{ path: Place; value: unknown }> {
	const path: Place = [];
	function* walk(
		v: unknown,
		i: number
	): Generator<{ path: Place; value: unknown }> {
		if (i === pattern.length) {
			yield { path: [...path], value: v };
			return;
		}
		if (!isBranch(v)) return;
		for (const k of keysAt(v, pattern[i])) {
			path.push(k);
			yield* walk((v as Record<string | number, unknown>)[k], i + 1);
			path.pop();
		}
	}
	yield* walk(value, 0);
}

/** Holds objects gathered from many places as a table's rows, with where each came from. */
export interface Unnested {
	rows: Record<string, unknown>[];
	/** Holds where each row's object sits, from the top of the document, by the row's index. */
	places: Place[];
	/** Holds, per column naming a parent, how many steps of its row's place lead to that parent. */
	parents: Record<string, number>;
	/** Holds headings for columns named by words, not keys ("Top level"), to show as they are. */
	labels: Record<string, string>;
}

/** Names what `unnest` gives a parent column: the document's own list has no key to name it by. */
export interface UnnestNames {
	/** Names the column of the list `value` itself is, when it has no key: the table's name, or "Top level". */
	top: string;
	/** Gives the field a `title` option names for a list's items, by the list's place pattern from the top. */
	titleAt?: (list: Path) => string | undefined;
	/** Holds where `value` sits in the document, so places and options are the document's. */
	at?: Path;
}

/**
 * Collects the objects `pattern` leads to in `value`, in the document's order, as rows of a table: each
 * place it matches that holds an object, and the objects in each list it matches.
 *
 * Objects merged from many lists lose where they hung, so each row starts with a column per list
 * the pattern steps through, naming the parent it sits under there: a map's key, else the field a
 * `title` option names (at any length), its title, its first short text that isn't a date or a
 * category (a commit's `sha`), a category, or its position. A column is named by the list's key, and left out where every row has the same parent
 * or an object has a field of that name. Without such columns the rows are the document's own
 * objects; with them, shallow copies.
 */
export function objectsUnder(
	value: unknown,
	pattern: Path,
	names: UnnestNames
): Unnested {
	const at = names.at ?? [];
	// The pattern's last EACH, when it ends on one, takes the objects themselves: no parent.
	const levels = pattern.flatMap((s, i) =>
		s === EACH && i < pattern.length - 1 ? [i] : []
	);
	const keys = levels.map((i) => {
		const key = i > 0 ? pattern[i - 1] : at.at(-1);
		return typeof key === 'string' && key !== '' ? key : undefined;
	});
	const columns = numbered(keys.map((k) => k ?? names.top));
	const titleFields = levels.map((i) =>
		names.titleAt?.([...at, ...pattern.slice(0, i)])
	);
	const found: {
		object: Record<string, unknown>;
		place: Place;
		parents: string[];
	}[] = [];
	for (const { path, value: v } of placesMatching(value, pattern)) {
		const parents = levels.map((i, j) =>
			parentLabel(value, path, i, titleFields[j])
		);
		const place = [...(at as Place), ...path];
		if (isPlainObject(v)) found.push({ object: v, place, parents });
		else if (Array.isArray(v))
			v.forEach((item, k) => {
				if (isPlainObject(item))
					found.push({ object: item, place: [...place, k], parents });
			});
	}
	const kept = columns.flatMap((name, j) =>
		new Set(found.map((f) => f.parents[j])).size > 1
		&& !found.some((f) => Object.hasOwn(f.object, name))
			? [j]
			: []
	);
	const places = found.map((f) => f.place);
	if (!kept.length)
		return {
			rows: found.map((f) => f.object),
			places,
			parents: {},
			labels: {}
		};
	return {
		rows: found.map(({ object, parents }) => ({
			...Object.fromEntries(kept.map((j) => [columns[j], parents[j]])),
			...object
		})),
		places,
		parents: Object.fromEntries(
			kept.map((j) => [columns[j], at.length + levels[j] + 1])
		),
		labels: Object.fromEntries(
			kept.flatMap((j) =>
				keys[j] === undefined ? [[columns[j], columns[j]]] : []
			)
		)
	};
}

/**
 * Builds the pattern an `unnest` option's lists lead along from a table of objects: each of its rows,
 * then each item of each list named in turn (`["departments", "projects"]`).
 */
export const unnestPattern = (lists: readonly string[]): Path => [
	EACH,
	...lists.flatMap((l, i) => (i < lists.length - 1 ? [l, EACH] : [l]))
];

/** Finds where a row's cell sits in the document: a parent column's parent, else the field of the row's object. */
export function placeOfCell(
	unnested: Unnested,
	row: number,
	column: string
): Place | undefined {
	const place = unnested.places[row];
	if (!place) return undefined;
	const steps = unnested.parents[column];
	return steps === undefined ? [...place, column] : place.slice(0, steps);
}

/** Numbers names that repeat, as a tree's `children` at each level does: `children 1`, `children 2`. */
function numbered(names: string[]): string[] {
	const seen = new Map<string, number>();
	const repeats = new Set(names.filter((n, i) => names.indexOf(n) !== i));
	return names.map((n) => {
		if (!repeats.has(n)) return n;
		const k = (seen.get(n) ?? 0) + 1;
		seen.set(n, k);
		return `${n} ${k}`;
	});
}

/** Limits a text that can name a parent: past it, it's a description, not a name. */
const MAX_NAME_LENGTH = 40;

/** Ranks a name (`name`, `title`) as titleRank does. */
const NAME_RANK = 5;

/** Lists the last words of keys that hold a file's path, which names what it sits under: `filePath`. */
const PATH_WORDS = new Set(['path', 'file']);

/** Ranks an id above a category (`titleRank`): the lowest key that names one parent, not a kind. */
const ABOVE_CATEGORY = 2;

/** Names the parent at a place's step `i`, an EACH, as `objectsUnder` says. */
function parentLabel(
	root: unknown,
	path: Place,
	i: number,
	titleField: string | undefined
): string {
	const key = path[i];
	if (typeof key === 'string') return key;
	let item: unknown = root;
	for (const k of path.slice(0, i + 1))
		item = (item as Record<string | number, unknown>)[k];
	if (!isPlainObject(item)) return `#${key + 1}`;
	// A name or a path names its parent at any length, before a short text that may repeat across
	// parents: a test report's file paths, not each file's `passed`.
	const named = Object.entries(item).find(
		(e): e is [string, string] =>
			typeof e[1] === 'string'
			&& e[1].trim() !== ''
			&& (titleRank(e[0]) >= NAME_RANK
				|| PATH_WORDS.has(keyWords(e[0]).at(-1) ?? ''))
	)?.[1];
	// A category (`type`) names a kind of parent, not this one: the first short text comes before it.
	const short = Object.entries(item).find(
		(e): e is [string, string] =>
			typeof e[1] === 'string'
			&& e[1].trim() !== ''
			&& e[1].length <= MAX_NAME_LENGTH
			&& !isDateText(e[1])
			&& titleRank(e[0]) < 1
	)?.[1];
	return (
		// The field a `title` option names, and only that: a rank no key reaches.
		titleOf(item, titleField, NAME_RANK + 1)
		?? named
		?? titleOf(item, undefined, ABOVE_CATEGORY)
		?? short
		?? titleOf(item)
		?? `#${key + 1}`
	);
}

/**
 * Splits a table of objects as an `unnest` option names its lists: a row per object of the last, each
 * starting with what it sits under. `at` is where the table sits, `titleAt` the `title` option there.
 */
export const splitTable = (
	value: unknown,
	lists: readonly string[],
	at: Path,
	titleAt?: (list: Path) => string | undefined
): Unnested =>
	objectsUnder(value, unnestPattern(lists), {
		top: t('structure.topLevel'),
		at,
		titleAt
	});

/**
 * Says what has no row in a table split along `lists` (splitTable), a phrase each: the items whose list is empty
 * or missing, and what a list holds that is no object.
 */
export function splitLeftOut(
	value: unknown,
	lists: readonly string[]
): string[] {
	const itemsOf = (v: unknown): unknown[] => {
		if (Array.isArray(v)) return v;
		return isPlainObject(v) ? Object.values(v) : [];
	};
	const said: string[] = [];
	let holders = itemsOf(value).filter(isPlainObject);
	for (const [i, list] of lists.entries()) {
		let without = 0;
		let plain = 0;
		const next: Record<string, unknown>[] = [];
		for (const holder of holders) {
			const v = own(holder, list) ?? undefined;
			// The last list's own object is a row; one before it holds items by key, as a list does.
			const whole = isPlainObject(v) && i === lists.length - 1;
			const items =
				whole || (v !== undefined && !isBranch(v)) ? [v] : itemsOf(v);
			if (!items.length) without++;
			for (const item of items)
				if (isPlainObject(item)) next.push(item);
				else plain++;
		}
		const counted = (count: number) => ({
			count,
			n: formatCount(count, uiLanguage()),
			list
		});
		if (without) said.push(t('table.splitWithout', counted(without)));
		if (plain) said.push(t('table.splitPlain', counted(plain)));
		holders = next;
	}
	return said;
}
