// Picks what the items of compared lists are matched by, and pairs them (pairLists). A comparison asks here
// for every list inside its sides, so the page, a diff and a patch hold the same items beside each other.
import type { Path } from './aui';
import type { CompareRule, CompareRules, Inside } from './compare';
import { EACH, isPlainObject } from './guards';
import {
	isTranslated,
	keyFault,
	keyIn,
	NOT_IN_FIRST,
	pairAnyOrder,
	sharedNames
} from './match-items';
import { namesPlace, titleRank } from './title-rank';
import { writtenPair } from './values/written-digits';

type List = readonly unknown[];

/** Holds what stands in one place in each compared side, in the sides' order; undefined where a side has nothing there. */
type Beside<T> = readonly (T | undefined)[];

/** Ranks what makes a field a good key: an ID or code beats a handle beats a name, which can change. */
const KEY_RANK: Record<number, number> = {
	2: 4,
	3: 3,
	4: 2,
	5: 1
};
/** Holds the titleRank of a name or a title. */
const NAME = 5;

/** Says how a key is picked. */
export interface KeyOptions {
	/** Leaves out the fields some items lack. */
	every?: boolean;
	/** Says the sides are one thing in several languages (comparesLanguages): a title is another in each. */
	languages?: boolean;
}

/**
 * Says how many of a side's items may lack a key nobody stated: a third. Such a field has to name the items,
 * not say what happened to some of them, as a return number or a tracking code does: past a third, most
 * lists of that kind would pass too, and more of the items would be matched without it.
 */
const MAY_LACK = 1 / 3;

/** Tells whether a field named as an id, a code or a handle may be a guessed key though some items lack it. */
const namedAsKey = (field: string) => {
	const rank = titleRank(field);
	return rank >= 2 && rank <= 4;
};

/** Holds the length up to which a list's keys are looked for among each other: faster than a set for so few. */
const SHORT_LIST = 16;

/** Counts a list's items that have `field`; -1 where two have the same value. */
function filledIn(list: List, field: string): number {
	const seen: string[] = [];
	const many = list.length > SHORT_LIST ? new Set<string>() : undefined;
	let filled = 0;
	for (const item of list) {
		const k = keyIn(item, field);
		if (k === undefined) continue;
		if (many ? many.has(k) : seen.includes(k)) return -1;
		if (many) many.add(k);
		else seen.push(k);
		filled++;
	}
	return filled;
}

/**
 * Tells whether `field` tells the items of every list apart, each list by itself: `every` where each item
 * has it, `most` where a few of a side's items lack it and its name says it is a key (MAY_LACK).
 */
function tellsApart(
	groups: readonly Beside<List>[],
	field: string
): 'every' | 'most' | undefined {
	const items: number[] = [];
	const lacking: number[] = [];
	for (const group of groups)
		for (const [side, list] of group.entries()) {
			if (!list) continue;
			const filled = filledIn(list, field);
			if (filled < 0) return undefined;
			items[side] = (items[side] ?? 0) + list.length;
			lacking[side] = (lacking[side] ?? 0) + list.length - filled;
			if (lacking[side] && !namedAsKey(field)) return undefined;
		}
	if (lacking.some((n, side) => n > items[side] * MAY_LACK)) return undefined;
	return lacking.some(Boolean) ? 'most' : 'every';
}

/** Lists the values of `field` in each list of a group that has items. */
const valuesIn = (group: Beside<List>, field: string): Set<string>[] =>
	group.flatMap((list) =>
		list?.length
			? [
					new Set(
						list.map((x) => keyIn(x, field)).filter((v) => v !== undefined)
					)
				]
			: []
	);

/**
 * Tells whether lists put side by side have enough values of `field` in common: a key with none matches
 * nothing, such as an ID given anew on every call. One is enough for an ID, a code or a handle. A name
 * may be another item's by chance, so it takes more than half of the shorter list's. True where no two
 * have items.
 */
function meets(groups: readonly Beside<List>[], field: string): boolean {
	const isName = titleRank(field) === NAME;
	let compared = false;
	let shorter = 0;
	let shared = 0;
	for (const group of groups) {
		const values = valuesIn(group, field);
		if (values.length < 2) continue;
		compared = true;
		const seen = new Set<string>();
		for (const own of values) {
			shorter += Math.min(own.size, seen.size);
			for (const v of own) if (seen.has(v)) shared++;
			if (shared && !isName) return true;
			for (const v of own) seen.add(v);
		}
	}
	return !compared || shared * 2 > shorter;
}

/**
 * Tells whether the values of a field prove it a key though its name doesn't say so: of any two lists put
 * side by side, one holds every value the other has. An item added or removed passes; a price, a street
 * or an address that changed fails, and so does a list only one side has: nothing proves it. `order`: they also come in the same order.
 */
function proves(
	groups: readonly Beside<List>[],
	field: string
): 'order' | 'values' | undefined {
	let ordered = true;
	let compared = groups.every((g) => g.length < 2);
	for (const group of groups) {
		const bySize = valuesIn(group, field).sort((a, b) => a.size - b.size);
		for (const [i, larger] of bySize.entries()) {
			if (!i) continue;
			compared = true;
			const few = [...bySize[i - 1]];
			if (!few.every((v) => larger.has(v))) return undefined;
			const kept = [...larger].filter((v) => bySize[i - 1].has(v));
			ordered &&= kept.every((v, n) => v === few[n]);
		}
	}
	if (!compared) return undefined;
	return ordered ? 'order' : 'values';
}

/** Matches text that is a number as written. */
const NUMBER_TEXT = /^[+-]?[\d\s.,]*\d%?$/;

/**
 * Ranks a field by what its values are, where its name says nothing: text tells items apart (0), digits
 * written as text are often a code (1), a number is more often a quantity or a price, the same as another
 * item's by chance (2).
 */
function numberRank(groups: readonly Beside<List>[], field: string): number {
	let rank = 0;
	for (const list of groups.flat())
		for (const item of list ?? []) {
			const v = isPlainObject(item) ? item[field] : undefined;
			if (typeof v === 'string') {
				if (!NUMBER_TEXT.test(v)) return 0;
				rank = Math.max(rank, /^\d+$/.test(v) ? 1 : 2);
			} else if (v !== undefined && v !== null) return 2;
		}
	return rank;
}

/** Adds the fields of a list's items to `seen`. */
function addFields(seen: Set<string>, list: List) {
	for (const item of list)
		if (isPlainObject(item)) for (const f of Object.keys(item)) seen.add(f);
}

/** Lists the fields the items of every side have, as first met; a side without items has no say. */
function sharedFields(groups: readonly Beside<List>[]): string[] {
	const sides: Set<string>[] = [];
	for (const group of groups)
		for (const [side, list] of group.entries())
			if (list?.length) addFields((sides[side] ??= new Set()), list);
	const [first, ...others] = sides.filter(Boolean);
	return first ? [...first].filter((f) => others.every((o) => o.has(f))) : [];
}

/**
 * Yields the fields the items of lists put side by side could match by, best first. Each tells the items of
 * every list apart, and has a value in common between the sides (meets):
 *
 * 1. those named as an ID or a code, then a handle, then a name, that every item has. Between `languages`,
 *    a handle or a name counts as a field whose name says nothing: a translator changes it;
 * 2. those named as an ID, a code or a handle that a few items lack;
 * 3. those named as a place (`lineNumber`), which say another item once one is added above;
 * 4. any other whose values prove it (proves): text before numbers (numberRank), then those in the same
 *    order first: where two items swapped a value, the field that stayed in place is the key.
 *
 * `groups`: the lists that stand side by side, one of each side. One list alone keeps a place among the
 * codes: notes saved in aui files are kept by the field found so. Works each out when asked for, so taking the first alone reads no more fields than it has to.
 */
export function* rankedKeys(
	groups: readonly Beside<List>[],
	{ every = false, languages = false }: KeyOptions = {}
): Generator<string, undefined> {
	const alone = groups.every((g) => g.length < 2);
	const fields = sharedFields(groups).map((f) => ({
		f,
		rank: languages && isTranslated(f) ? 0 : (KEY_RANK[titleRank(f)] ?? 0),
		place: !alone && namesPlace(f)
	}));
	const named = fields
		.filter((x) => x.rank && !x.place)
		.sort((a, b) => b.rank - a.rank);
	const most: string[] = [];
	for (const { f } of [...named, ...fields.filter((x) => x.place)]) {
		const place = !alone && namesPlace(f);
		if (place && !every) yield* most.splice(0);
		const key = tellsApart(groups, f);
		if (!key || !meets(groups, f)) continue;
		if (key === 'every') yield f;
		else most.push(f);
	}
	if (!every) yield* most;
	const unnamed = fields
		.filter((x) => !x.rank && !x.place)
		.map(({ f }) => ({ f, number: alone ? 0 : numberRank(groups, f) }));
	for (const kind of [0, 1, 2]) {
		const moved: string[] = [];
		for (const { f, number } of unnamed) {
			if (number !== kind || !tellsApart(groups, f) || !meets(groups, f))
				continue;
			const proof = proves(groups, f);
			if (proof === 'order') yield f;
			else if (proof) moved.push(f);
		}
		yield* moved;
	}
	return undefined;
}

/**
 * Lists the fields a reader may pick to match items by: the best first (rankedKeys), then any other that
 * half the items have, its values all different in each list.
 */
export function keyChoicesIn(
	groups: readonly Beside<List>[],
	languages = false
): string[] {
	const best = [...rankedKeys(groups, { languages })];
	const lists = groups.flatMap((g) => g.filter((l) => l !== undefined));
	const items = lists.reduce((n, l) => n + l.length, 0);
	const others = sharedFields(groups).filter((f) => {
		if (best.includes(f)) return false;
		let filled = 0;
		for (const list of lists) {
			const n = filledIn(list, f);
			if (n < 0) return false;
			filled += n;
		}
		return filled > 0 && filled * 2 >= items;
	});
	return [...best, ...others];
}

/** Answers what the lists at a path inside the compared sides match by. */
export interface ListKeys {
	/** Gives the key guessed; undefined where no field is one. */
	guess: (path: Path) => string | undefined;
	/** Lists the fields a reader may pick, best first. */
	choices: (path: Path) => string[];
	/** Says the sides are one thing in several languages (comparesLanguages). */
	languages: boolean;
}

/** Tells whether each of these lists holds objects alone, some of them any: items a field can match. */
export const areObjectLists = (lists: readonly List[]) =>
	lists.some((l) => l.length) && lists.every((l) => l.every(isPlainObject));

/**
 * Guesses keys for the lists inside compared sides, one for all lists at one path: every order's lines
 * match by the same field, which tells the lines of each order apart. `roots` gives what the paths start
 * at, side by side: the sides themselves, or each row of a diff with the one it matches. A path's key is
 * worked out when a list there first differs, so sides that hold the same cost nothing. `languages`: the
 * sides are one thing in several of them (comparesLanguages).
 */
export function listKeys(
	roots: () => readonly Beside<unknown>[],
	rules?: CompareRules,
	languages = false
): ListKeys {
	const keys = new Map<string, string | undefined>();
	const found = new Map<string, readonly Beside<unknown>[]>();
	const idOf = (path: Path) => path.join('\u0000');
	/** Finds what stands side by side at a path, the items of a list on the way paired as the comparison pairs them. */
	const at = (path: Path): readonly Beside<unknown>[] => {
		const id = idOf(path);
		let here = found.get(id);
		if (!here) {
			const key = path.at(-1);
			if (key === undefined) here = roots();
			else {
				const above = path.slice(0, -1);
				here =
					key === EACH
						? at(above).flatMap((g) => itemsBeside(g, above))
						: at(above).flatMap((g) => fieldBeside(g, key));
			}
			found.set(id, here);
		}
		return here;
	};
	const itemsBeside = (group: Beside<unknown>, path: Path) => {
		const lists = group.map((v) => (Array.isArray(v) ? (v as List) : []));
		const keys = { guess, languages };
		const { items } = pairLists(lists, rules?.(path), { path, keys });
		return [...items].map(([, at]) =>
			at.map((i, side) => (i === undefined ? undefined : lists[side][i]))
		);
	};
	const listsAt = (path: Path) =>
		at(path).map((g) =>
			g.map((v) => (Array.isArray(v) && v.every(isPlainObject) ? v : undefined))
		);
	const guess = (path: Path) => {
		const id = idOf(path);
		if (!keys.has(id))
			keys.set(id, rankedKeys(listsAt(path), { languages }).next().value);
		return keys.get(id);
	};
	const everyItem = (path: Path) =>
		path.map((p) => (typeof p === 'number' ? EACH : p));
	return {
		guess: (path) => guess(everyItem(path)),
		choices: (path) => keyChoicesIn(listsAt(everyItem(path)), languages),
		languages
	};
}

/** Finds a field's values side by side; nothing where no side has it. */
function fieldBeside(
	group: Beside<unknown>,
	key: string | number
): Beside<unknown>[] {
	const values = group.map((v) =>
		isPlainObject(v) && Object.hasOwn(v, key) ? v[key] : undefined
	);
	return values.some((v) => v !== undefined) ? [values] : [];
}

/**
 * Picks what the items of lists at one path match by: the rules' `by` unless a value of it repeats in one
 * of these lists, else the key guessed. Undefined where neither tells them apart, or the reader asked so:
 * they match by what they hold.
 */
function listKey(
	lists: readonly List[],
	rule: Pick<CompareRule, 'by' | 'match'> | undefined,
	guess: () => string | undefined
): string | undefined {
	if (rule?.match === 'values') return undefined;
	const by = rule?.by;
	const usable =
		by !== undefined
		&& !lists.some((l) => keyFault([l], by)?.reason === 'repeated');
	return usable ? by : guess();
}

/** Names an item of lists put side by side, with its place in each; undefined where a list lacks it. */
type Paired = readonly [name: string, at: readonly (number | undefined)[]];

/** Holds how the items of lists put side by side pair. */
export interface PairedLists {
	/** Says what pairs them: a key or what else names them, their place, or another item they are the same as. */
	by: 'name' | 'place' | 'sameness';
	/** Lists the items as first met, the first list's before those only a later one has. */
	items: Iterable<Paired>;
	/** Holds the names, of items paired by them, that only say an item's place. */
	placed: ReadonlySet<string>;
}

/**
 * Pairs the items of lists put side by side under the `rule` on them: lists of objects by the rule's `by`, a
 * key guessed or what else names an item; by what the rules find the same where the rule lets items stand in
 * any order and no key names them; by their place where the reader asked so, and any other list. `same`
 * compares two items under the rules; left out, items in any order pair by what they hold.
 */
export function pairLists(
	lists: readonly List[],
	rule: Pick<CompareRule, 'by' | 'match' | 'unordered'> | undefined,
	o: Inside & { same?: CompareRules['same'] }
): PairedLists {
	const { path = [], keys, same } = o;
	const objects = areObjectLists(lists);
	if (rule?.match === 'position' || !(objects || rule?.unordered))
		return { by: 'place', items: byPlace(lists), placed: new Set() };
	const key = objects
		? listKey(lists, rule, () => keys?.guess(path))
		: undefined;
	const by = key === undefined && rule?.unordered ? 'sameness' : 'name';
	const { names, placed } =
		by === 'sameness' && same
			? { names: namesOfSame(lists, o, same), placed: new Set<string>() }
			: sharedNames(lists, key, keys?.languages);
	const items = new Map<string, (number | undefined)[]>();
	for (const [side, own] of names.entries())
		for (const [i, name] of own.entries()) {
			let at = items.get(name);
			if (!at) items.set(name, (at = lists.map(() => undefined)));
			at[side] = i;
		}
	return { by, items, placed };
}

/** Pairs items by their place, each when asked for: most comparisons stop at the first that differs. */
function* byPlace(lists: readonly List[]): Generator<Paired> {
	const most = Math.max(...lists.map((l) => l.length));
	for (let i = 0; i < most; i++)
		yield [String(i), lists.map((l) => (i < l.length ? i : undefined))];
}

/** Names each item by the first the rules find it the same as, counted through the lists. */
function namesOfSame(
	lists: readonly List[],
	o: Inside,
	same: CompareRules['same']
): string[][] {
	const { path = [], named } = o;
	const known: { list: List; at: number }[] = [];
	return lists.map((list) => {
		const from = pairAnyOrder(
			known.map((k) => k.list[k.at]),
			list,
			(i) => {
				const k = known[i];
				const at: Inside = {
					...o,
					path: [...path, k.list === lists[0] ? k.at : NOT_IN_FIRST],
					named: named && [...named, String(i)]
				};
				return (j) => {
					at.written = writtenPair(k.list, k.at, list, j);
					return same(k.list[k.at], list[j], at);
				};
			}
		);
		return from.map((i, at) =>
			String(i < 0 ? known.push({ list, at }) - 1 : i)
		);
	});
}
