// Matches the items of two lists a comparison holds beside each other. Every kind of comparison asks here
// (diffs of two lists, pivots, sameUnder, the differences handed on), so they all pair the same items.
//
// Items are matched by a key: a field whose values are all different within each list. Items without it are
// matched among themselves, by what is most certain first: the same content, then what else names them (a
// product's handle and an image's position), and last their place between items already matched. So an item
// without the key takes no other item with it.
import { isPlainObject } from './guards';
import { stringify } from './json';
import { titleRank } from './title-rank';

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

/**
 * Says how many of a list's items may lack a key nobody stated: a third. Such a field has to name the items,
 * not say what happened to some of them, as a return number or a tracking code does: past a third, most
 * lists of that kind would pass too, and more of the items would be matched without it.
 */
const MAY_LACK = 1 / 3;

/** Tells whether a field named as an id, a code or a handle may be a guessed key though some items lack it. */
const namedAsKey = (field: string) => {
	const rank = titleRank(field);
	return rank >= 2 && rank <= 4;
};

/**
 * Tells whether `field` tells the items of every list apart: `every` where each has it, `most` where a few
 * lack it and its name says it is a key (MAY_LACK).
 */
export function guessedKey(
	lists: readonly (readonly unknown[])[],
	field: string
): 'every' | 'most' | undefined {
	let out: 'every' | 'most' = 'every';
	for (const list of lists) {
		const { filled, repeated } = keysOf(list, field);
		if (repeated !== undefined) return undefined;
		if (filled === list.length) continue;
		if (!namedAsKey(field) || list.length - filled > list.length * MAY_LACK)
			return undefined;
		out = 'most';
	}
	return out;
}

/** Lists the fields that name a list item, most telling first. */
const ID_FIELDS = [
	'id',
	'key',
	'name',
	'clientId',
	'alias',
	'address',
	'code',
	'slug',
	'email'
];

/**
 * Finds the field that tells items apart in every one of these lists: on each item, else on most of
 * them (guessedKey). Undefined unless every item is an object.
 */
export function identityField(
	lists: readonly (readonly unknown[])[]
): string | undefined {
	if (
		!lists.some((l) => l.length)
		|| !lists.every((l) => l.every(isPlainObject))
	)
		return undefined;
	let most: string | undefined;
	for (const f of ID_FIELDS) {
		const key = guessedKey(lists, f);
		if (key === 'every') return f;
		if (key) most ??= f;
	}
	return most;
}

/**
 * Finds the field a list's items match by, for a list inside a document: the rules' `by` unless a value of
 * it repeats, else the id field they have. Items without it are matched all the same (matchItems).
 */
export function listKey(
	lists: readonly (readonly unknown[])[],
	by: string | undefined
): string | undefined {
	if (by !== undefined && lists.every((l) => l.every(isPlainObject))) {
		const fault = keyFault(lists, by);
		if (!fault || (fault.reason === 'missing' && !repeats(lists, by)))
			return by;
	}
	return identityField(lists);
}

const repeats = (lists: readonly (readonly unknown[])[], field: string) =>
	lists.some((l) => keysOf(l, field).repeated !== undefined);

export interface Matched {
	/** Holds, per item of the second list, its match's place in the first; -1 for none. */
	from: number[];
	/** Names an item without the key by other fields that tell such items apart; undefined where none do. */
	nameOf: (item: unknown) => [field: string, value: string][] | undefined;
}

/**
 * Matches the items of `b` to those of `a`: by `key` where both have it, the rest among themselves (see
 * the top of this file). Two items with different keys never match; one that got its key since matches by
 * what else names it. `fields`: what is compared, for a list whose fields are known; else each item's own.
 */
export function matchItems(
	a: readonly unknown[],
	b: readonly unknown[],
	key: string | undefined,
	fields?: readonly string[]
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

	pairSame(a, b, keyless, names, pair);
	let told: ReturnType<typeof tellingFields> | undefined;
	// Worked out when asked: two lists that hold the same need it for nothing but names.
	const telling = () => (told ??= tellingFields([a, b], keyless, others));
	const left = free(keyless[0], 0).length || free(keyless[1], 1).length;
	for (const by of left ? telling() : []) {
		const [ra, rb] = [free(keyless[0], 0), free(keyless[1], 1)];
		if (!ra.length && !rb.length) break;
		pairBy(a, b, ra, rb, by.fields, pair);
		// One list has the item's key, the other not yet, or no longer.
		pairBy(a, b, free(keyless[0], 0), free(keyed[1], 1), by.fields, pair);
		pairBy(a, b, free(keyed[0], 0), free(keyless[1], 1), by.fields, pair);
	}
	pairByPlace(
		a,
		b,
		free(keyless[0], 0),
		free(keyless[1], 1),
		{ from, to },
		names,
		pair
	);
	return {
		from,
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

const contentOf = (item: unknown, fields: readonly string[]) =>
	isPlainObject(item)
		? fields.map((f) => textOf(item[f])).join('\u0000')
		: textOf(item);

/** Pairs items that hold the same, those alike in their order. */
function pairSame(
	a: readonly unknown[],
	b: readonly unknown[],
	[ra, rb]: Sides<number[]>,
	fields: readonly string[],
	pair: Pair
) {
	if (!ra.length || !rb.length) return;
	const waiting = new Map<string, number[]>();
	// Last first, so the first comes off the end.
	for (let n = ra.length - 1; n >= 0; n--) {
		const text = contentOf(a[ra[n]], fields);
		const same = waiting.get(text);
		if (same) same.push(ra[n]);
		else waiting.set(text, [ra[n]]);
	}
	for (const j of rb) {
		const i = waiting.get(contentOf(b[j], fields))?.pop();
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
	const ranked = fields
		.filter((f) => titleRank(f) >= 2)
		// An id or a code before a name, which changes.
		.sort((x, y) => Number(titleRank(x) === 5) - Number(titleRank(y) === 5));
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
 * alike together. Two that have no value alike are one removed and one added.
 */
function pairByPlace(
	a: readonly unknown[],
	b: readonly unknown[],
	ra: number[],
	rb: number[],
	{ from, to }: { from: number[]; to: number[] },
	fields: readonly string[],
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
			alike(i, j) + (fields.length < 2 ? 1 : 0);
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
 * Names each item of the lists for a comparison that puts them side by side, matched ones alike: by its
 * key, else by what tells it apart, else by its place where it was first (`[3]`).
 */
export function sharedNames(
	lists: readonly (readonly unknown[])[],
	key: string
): string[][] {
	if (lists.every((l) => l.every((x) => keyIn(x, key) !== undefined)))
		return lists.map((l) => l.map((x) => keyIn(x, key)!));
	const taken = new Set<string>();
	const known: { item: unknown; name: string }[] = [];
	return lists.map((list) => {
		const items = known.map((k) => k.item);
		const { from, nameOf } = matchItems(items, list, key);
		return list.map((item, i) => {
			if (from[i] >= 0) return known[from[i]].name;
			const name = freeName(itemName(item, key, nameOf, i), taken);
			known.push({ item, name });
			return name;
		});
	});
}

/** Names an item by its key, else by the values that tell it apart, else by its place. */
export function itemName(
	item: unknown,
	key: string | undefined,
	nameOf: Matched['nameOf'],
	place: number
): string {
	return (
		(key === undefined ? undefined : keyIn(item, key))
		?? nameOf(item)
			?.map(([, v]) => v)
			.join(' ')
		?? `[${place}]`
	);
}

/** Returns `name`, numbered where another item has it already, and takes it. */
export function freeName(name: string, taken: Set<string>): string {
	let out = name;
	for (let n = 2; taken.has(out); n++) out = `${name} (${n})`;
	taken.add(out);
	return out;
}
