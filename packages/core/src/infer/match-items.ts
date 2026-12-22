// Matches the items of two lists a comparison holds beside each other. Every kind of comparison asks here
// (diffs of two lists, pivots, sameUnder, the differences handed on), so they all pair the same items.
//
// Items are matched by a key: a field whose values are all different within each list. Items without it are
// matched among themselves, by what is most certain first: the same content, then what else names them (a
// product's handle and an image's position), and last their place between items already matched. So an item
// without the key takes no other item with it.
import { isPlainObject } from './guards';
import { stringify } from './json';
import { namesPlace, titleRank } from './title-rank';
import { anyWritten } from './values/written-digits';

/**
 * Stands for the place of an item the first side doesn't have. A rule on a place (`$.*.lines[0]`) means an
 * item of the first side, so it never matches one; a rule on every item does.
 */
export const NOT_IN_FIRST = -1;

/** Tells whether a value can tell items apart: text that isn't empty, or a number. */
const names = (v: unknown): v is string | number | bigint =>
	(typeof v === 'string' && v !== '')
	|| typeof v === 'number'
	|| typeof v === 'bigint';

/** Finds an item's key as text, so `7` in one file is `"7"` in the other; undefined where it has none. */
export const keyIn = (item: unknown, field: string): string | undefined => {
	const v =
		isPlainObject(item) && Object.hasOwn(item, field) ? item[field] : undefined;
	return names(v) ? String(v) : undefined;
};

/** Counts a list's items that have `field`; `repeated` holds the first value two of them have. */
function keysOf(
	list: readonly unknown[],
	field: string
): { filled: number; repeated?: string } {
	const seen = new Set<string>();
	for (const item of list) {
		const k = keyIn(item, field);
		if (k === undefined) continue;
		if (seen.has(k)) return { filled: seen.size, repeated: k };
		seen.add(k);
	}
	return { filled: seen.size };
}

/** Says why a field can't be a key: an item in list `list` has none, or several of its items have `value`. */
export type KeyFault =
	| { reason: 'missing'; list: number }
	| { reason: 'repeated'; list: number; value: string; count: number };

/** Finds why the items of `lists` can't be matched by `field`; undefined where they can. An empty list has no say. */
export function keyFault(
	lists: readonly (readonly unknown[])[],
	field: string
): KeyFault | undefined {
	for (const [i, list] of lists.entries()) {
		const { filled, repeated } = keysOf(list, field);
		if (repeated !== undefined)
			return {
				reason: 'repeated',
				list: i,
				value: repeated,
				count: list.filter((x) => keyIn(x, field) === repeated).length
			};
		if (list.length && !filled) return { reason: 'missing', list: i };
	}
	return undefined;
}

/** Says how items are matched. */
export interface MatchOptions {
	/** Lists what is compared, for a list whose fields are known; else each item's own. */
	fields?: readonly string[];
	/** Says the lists are one in several languages (comparesLanguages): their texts name no item. */
	languages?: boolean;
}

/** Tells whether a field's name says it is a text a translator changes: a title, a name, a handle (`slug`). */
export const isTranslated = (field: string) => titleRank(field) >= 4;

export interface Matched {
	/** Holds, per item of the second list, its match's place in the first; -1 for none. */
	from: number[];
	/** Marks that nothing but their place matched the items (matchLists). */
	byPlace?: true;
	/** Names an item without the key by other fields that tell such items apart; undefined where none do. */
	nameOf: (item: unknown) => [field: string, value: string][] | undefined;
}

/**
 * Matches the items of `b` to those of `a`: by `key` where both have it, the rest among themselves (see
 * the top of this file). Two items with different keys never match; one that got its key since matches by
 * what else names it. In `languages`, no text pairs items: "Email" is a title in many of them. What no ID or
 * code matches goes by its place there, however little it has in common.
 */
export function matchItems(
	a: readonly unknown[],
	b: readonly unknown[],
	key: string | undefined,
	{ fields, languages = false }: MatchOptions = {}
): Matched {
	const from = new Array<number>(b.length).fill(-1);
	const to = new Array<number>(a.length).fill(-1);
	const pair = (i: number, j: number) => {
		from[j] = i;
		to[i] = j;
	};
	const keyless: [number[], number[]] = [[], []];
	const keyed: [number[], number[]] = [[], []];
	const places = new Map<string, number>();
	const split = (list: readonly unknown[], side: 0 | 1) =>
		list.forEach((item, i) => {
			const k = key === undefined ? undefined : keyIn(item, key);
			if (k === undefined) keyless[side].push(i);
			else if (side === 0) places.set(k, i);
			else {
				const at = places.get(k);
				if (at === undefined) keyed[1].push(i);
				else pair(at, i);
			}
		});
	split(a, 0);
	split(b, 1);
	if (!keyless[0].length && !keyless[1].length)
		return { from, nameOf: () => undefined };
	for (const i of places.values()) if (to[i] < 0) keyed[0].push(i);

	const names = fields ?? fieldsOf([a, b], keyless);
	const others = names.filter((f) => f !== key);
	const free = (rows: number[], side: 0 | 1) =>
		rows.filter((i) => (side ? from : to)[i] < 0);

	if (!languages) {
		pairSame(a, b, keyless, names, pair, textOf);
		// Slower, so for what is left: the same in another order inside.
		const left = [free(keyless[0], 0), free(keyless[1], 1)] as const;
		pairSame(a, b, left, names, pair, orderlessText);
	}
	let told: ReturnType<typeof tellingFields> | undefined;
	// Worked out when asked: two lists that hold the same need it for nothing but names.
	const telling = () => (told ??= tellingFields([a, b], keyless, others));
	const left = free(keyless[0], 0).length || free(keyless[1], 1).length;
	for (const by of left ? telling() : []) {
		if (languages && !by.fields.every((f) => !isTranslated(f) && by.names))
			continue;
		const [ra, rb] = [free(keyless[0], 0), free(keyless[1], 1)];
		if (!ra.length && !rb.length) break;
		pairBy(a, b, ra, rb, by.fields, pair);
		// One list has the item's key, the other not yet, or no longer.
		pairBy(a, b, free(keyless[0], 0), free(keyed[1], 1), by.fields, pair);
		pairBy(a, b, free(keyed[0], 0), free(keyless[1], 1), by.fields, pair);
	}
	const byPlace =
		languages && key === undefined && a.length > 0 && from.every((i) => i < 0);
	pairByPlace(
		a,
		b,
		free(keyless[0], 0),
		free(keyless[1], 1),
		{ from, to },
		names,
		languages,
		pair
	);
	return {
		from,
		...(byPlace && { byPlace }),
		nameOf(item) {
			for (const { fields: by, names } of telling()) {
				if (!names) continue;
				const values = by.map((f) => keyIn(item, f));
				if (values.every((v) => v !== undefined))
					return by.map((f, i) => [f, values[i]]);
			}
			return undefined;
		}
	};
}

/**
 * Matches the items of two lists as matchItems does; by their place where no key is given and no two items
 * have anything in common, as a list whose every value was translated.
 */
export function matchLists(
	a: readonly unknown[],
	b: readonly unknown[],
	key: string | undefined,
	o?: MatchOptions
): Matched {
	const m = matchItems(a, b, key, o);
	return key === undefined && a.length && m.from.every((i) => i < 0)
		? { ...m, byPlace: true, from: b.map((_, j) => (j < a.length ? j : -1)) }
		: m;
}

type Pair = (i: number, j: number) => void;
type Sides<T> = readonly [T, T];

/** Lists the fields the items without a key have. */
function fieldsOf(
	lists: Sides<readonly unknown[]>,
	rows: Sides<number[]>
): string[] {
	const out = new Set<string>();
	lists.forEach((list, side) => {
		for (const i of rows[side])
			if (isPlainObject(list[i]))
				for (const f of Object.keys(list[i])) out.add(f);
	});
	return [...out];
}

/** Writes one value so that two are the same text only where they are the same value. */
function textOf(v: unknown): string {
	if (typeof v === 'string') return `"${v}`;
	return v === undefined ? '' : stringify(v);
}

/** Writes a value as textOf does, two alike whatever the order of an object's keys and of a list's objects: they hold the same. */
function orderlessText(v: unknown): string {
	if (Array.isArray(v)) {
		const items = v.map(orderlessText);
		return `[${(v.every(isPlainObject) ? items.sort() : items).join()}]`;
	}
	if (!isPlainObject(v)) return v === undefined ? '' : stringify(v);
	const fields = Object.keys(v).sort();
	return `{${fields.map((k) => `${stringify(k)}:${orderlessText(v[k])}`).join()}}`;
}

const contentOf = (
	item: unknown,
	fields: readonly string[],
	text: (v: unknown) => string
) =>
	isPlainObject(item)
		? fields.map((f) => text(item[f])).join('\u0000')
		: text(item);

/** Pairs items that hold the same as `write` writes them, those alike in their order. */
function pairSame(
	a: readonly unknown[],
	b: readonly unknown[],
	[ra, rb]: Sides<number[]>,
	fields: readonly string[],
	pair: Pair,
	write: (v: unknown) => string
) {
	if (!ra.length || !rb.length) return;
	const waiting = new Map<string, number[]>();
	// Last first, so the first comes off the end.
	for (let n = ra.length - 1; n >= 0; n--) {
		const text = contentOf(a[ra[n]], fields, write);
		const same = waiting.get(text);
		if (same) same.push(ra[n]);
		else waiting.set(text, [ra[n]]);
	}
	for (const j of rb) {
		const i = waiting.get(contentOf(b[j], fields, write))?.pop();
		if (i !== undefined) pair(i, j);
	}
}

/** Joins an item's values of `fields`; undefined where it lacks one. */
function valuesOf(item: unknown, fields: readonly string[]) {
	let out = '';
	for (const f of fields) {
		const v = keyIn(item, f);
		if (v === undefined) return undefined;
		out += `${v}\u0000`;
	}
	return out;
}

/** Pairs items by their values of `fields`, where one item alone in each list has them. */
function pairBy(
	a: readonly unknown[],
	b: readonly unknown[],
	ra: number[],
	rb: number[],
	fields: readonly string[],
	pair: Pair
) {
	if (!ra.length || !rb.length) return;
	const alone = (list: readonly unknown[], rows: number[]) => {
		const at = new Map<string, number>();
		for (const i of rows) {
			const v = valuesOf(list[i], fields);
			if (v !== undefined) at.set(v, at.has(v) ? -1 : i);
		}
		return at;
	};
	const before = alone(a, ra);
	for (const [v, j] of alone(b, rb)) {
		const i = before.get(v);
		if (i !== undefined && i >= 0 && j >= 0) pair(i, j);
	}
}

/** Limits the fields a group is looked for by, and the pairs of fields tried on the items. */
const MAX_GROUPS = 3;
const MAX_PAIRS = 4;

/**
 * Lists what tells the items without a key apart, best first: a field named as an id, a code or a name; one
 * that groups them (a handle) with one that counts within the group (a position); any other text. Each has to
 * be on half of them at least, and all its values different in the whole list. `names`: it also says to a reader which item it is.
 */
function tellingFields(
	lists: Sides<readonly unknown[]>,
	rows: Sides<number[]>,
	fields: readonly string[]
): { fields: string[]; names: boolean }[] {
	const tells = (by: readonly string[]) =>
		rows.every((r, side) => {
			const list = lists[side];
			const seen = new Set<string>();
			for (const item of list) {
				const v = valuesOf(item, by);
				if (v === undefined) continue;
				if (seen.has(v)) return false;
				seen.add(v);
			}
			const have = r.filter((i) => valuesOf(list[i], by) !== undefined);
			return have.length * 2 >= r.length;
		});
	const alone = new Set(fields.filter((f) => tells([f])));
	const late = (f: string) => (namesPlace(f) ? 2 : Number(titleRank(f) === 5));
	const ranked = fields
		.filter((f) => titleRank(f) >= 2)
		// An id or a code before a name, which changes, and that before a place, which says another item.
		.sort((x, y) => late(x) - late(y));
	const out = ranked
		.filter((f) => alone.has(f))
		.map((f) => ({ fields: [f], names: true }));
	let pairs = 0;
	for (const group of ranked.filter((f) => !alone.has(f)).slice(0, MAX_GROUPS))
		for (const f of fields) {
			if (pairs === MAX_PAIRS) break;
			if (f === group || alone.has(f) || !tells([group, f])) continue;
			out.push({ fields: [group, f], names: true });
			pairs++;
		}
	const isText = (f: string) =>
		rows.some((r, side) =>
			r.some((i) => {
				const item = lists[side][i];
				return isPlainObject(item) && typeof item[f] === 'string';
			})
		);
	for (const f of alone)
		if (titleRank(f) < 2 && isText(f)) out.push({ fields: [f], names: false });
	return out;
}

/** Limits how many ways the items between two matched ones are weighed; more are paired in their order. */
const MAX_WEIGHED = 10_000;

/**
 * Pairs what is left by its place: the items after the same matched one, in order, those with most values
 * alike together. Two that have no value alike are one removed and one added, but in `languages`.
 */
function pairByPlace(
	a: readonly unknown[],
	b: readonly unknown[],
	ra: number[],
	rb: number[],
	{ from, to }: { from: number[]; to: number[] },
	fields: readonly string[],
	languages: boolean,
	pair: Pair
) {
	if (!ra.length || !rb.length) return;
	/** Groups the items left by the matched one before each, named by its place in `a`. */
	const gaps = (
		rows: number[],
		matched: number[],
		named: (i: number) => number
	) => {
		const out = new Map<number, number[]>();
		let last = -1;
		let i = 0;
		for (const row of rows) {
			for (; i < row; i++) if (matched[i] >= 0) last = named(i);
			const gap = out.get(last);
			if (gap) gap.push(row);
			else out.set(last, [row]);
		}
		return out;
	};
	const before = gaps(ra, to, (i) => i);
	const after = gaps(rb, from, (j) => from[j]);
	const cells = (item: unknown) =>
		isPlainObject(item) ? fields.map((f) => textOf(item[f])) : [textOf(item)];
	// Worked out first: a pair made would move the places the rest go by.
	const pairs: [number, number][] = [];
	for (const [at, left] of before) {
		const right = after.get(at);
		if (!right) continue;
		const x = left.map((i) => cells(a[i]));
		const y = right.map((j) => cells(b[j]));
		const alike = (i: number, j: number) => {
			let n = 0;
			x[i].forEach((v, c) => {
				if (v !== '' && v === y[j][c]) n++;
			});
			return n;
		};
		// Items of one field have nothing alike once it changed: their place is all there is.
		const pairable = (i: number, j: number) =>
			alike(i, j) + (languages || fields.length < 2 ? 1 : 0);
		for (const [i, j] of inOrder(left.length, right.length, pairable))
			pairs.push([left[i], right[j]]);
	}
	for (const [i, j] of pairs) pair(i, j);
}

/** Finds the pairs of `n` and `m` items, in order, whose `weight` adds up to most; none of weight 0. */
function inOrder(
	n: number,
	m: number,
	weight: (i: number, j: number) => number
): [number, number][] {
	const out: [number, number][] = [];
	if (n * m > MAX_WEIGHED) {
		for (let i = 0; i < Math.min(n, m); i++) if (weight(i, i)) out.push([i, i]);
		return out;
	}
	const w = Array.from({ length: n }, (_, i) =>
		Array.from({ length: m }, (_, j) => weight(i, j))
	);
	const best = Array.from({ length: n + 1 }, () =>
		new Array<number>(m + 1).fill(0)
	);
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			best[i][j] = Math.max(
				best[i + 1][j],
				best[i][j + 1],
				w[i][j] ? best[i + 1][j + 1] + w[i][j] : 0
			);
	for (let i = 0, j = 0; i < n && j < m;)
		if (w[i][j] && best[i][j] === best[i + 1][j + 1] + w[i][j])
			out.push([i++, j++]);
		else if (best[i][j] === best[i + 1][j]) i++;
		else j++;
	return out;
}

/**
 * Pairs items of two lists that hold the same, whatever their order: per item of `b`, its pair's place in
 * `a`, -1 for none. `same(i)(j)` compares `a[i]` with `b[j]` under the comparison's rules; items alike to the letter
 * pair first, so a tolerance never takes an item's exact match away.
 */
export function pairAnyOrder(
	a: readonly unknown[],
	b: readonly unknown[],
	same: (i: number) => (j: number) => boolean
): number[] {
	const from = new Array<number>(b.length).fill(-1);
	const left = new Set(a.keys());
	const take = (i: number, j: number) => {
		from[j] = i;
		left.delete(i);
	};
	// A number written with more digits than it holds reads the same as another.
	if (!anyWritten()) {
		const byText = Map.groupBy(a.keys(), (i) => stringify(a[i]));
		for (const [j, item] of b.entries()) {
			const i = byText.get(stringify(item))?.shift();
			if (i !== undefined) take(i, j);
		}
	}
	const free = new Set(b.keys().filter((j) => from[j] < 0));
	for (const i of left) {
		const sameAs = same(i);
		for (const j of free)
			if (sameAs(j)) {
				take(i, j);
				free.delete(j);
				break;
			}
	}
	return from;
}

/** Holds the names of the items of lists put side by side, matched items alike and no two others. */
export interface SharedNames {
	/** Holds each item's name, list by list. */
	names: string[][];
	/** Lists the names that only say an item's place, as nothing in the item names it. */
	placed: Set<string>;
}

/**
 * Names each item of the lists for a comparison that puts them side by side: by its key, else by what
 * tells it apart, else by its place where it was first: `[3]` among items named by a key, `3` where
 * the list has none.
 */
export function sharedNames(
	lists: readonly (readonly unknown[])[],
	key: string | undefined,
	languages = false
): SharedNames {
	const placed = new Set<string>();
	if (
		key !== undefined
		&& lists.every((l) => l.every((x) => keyIn(x, key) !== undefined))
	)
		return { names: lists.map((l) => l.map((x) => keyIn(x, key)!)), placed };
	const taken = new Set<string>();
	const known: { item: unknown; name: string }[] = [];
	const [first = [], second = []] = lists;
	const pair = matchLists(first, second, key, { languages });
	const names = lists.map((list, side) => {
		const { from, nameOf } =
			side < 2
				? pair
				: matchLists(
						known.map((k) => k.item),
						list,
						key,
						{ languages }
					);
		return list.map((item, i) => {
			const same = side ? from[i] : -1;
			if (same >= 0) return known[same].name;
			const own = itemName(item, key, nameOf);
			const name = freeName(
				own ?? (key === undefined ? String(i) : `[${i}]`),
				taken
			);
			if (own === undefined) placed.add(name);
			known.push({ item, name });
			return name;
		});
	});
	return { names, placed };
}

/** Names an item by its key, else by the values that tell it apart; undefined where it has neither. */
export const itemName = (
	item: unknown,
	key: string | undefined,
	nameOf: Matched['nameOf']
): string | undefined =>
	(key === undefined ? undefined : keyIn(item, key))
	?? nameOf(item)
		?.map(([, v]) => v)
		.join(' ');

/** Returns `name`, numbered where another item has it already, and takes it. */
export function freeName(name: string, taken: Set<string>): string {
	let out = name;
	for (let n = 2; taken.has(out); n++) out = `${name} (${n})`;
	taken.add(out);
	return out;
}
