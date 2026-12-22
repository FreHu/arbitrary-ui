// Decides what a comparison lets pass as the same (the `compare` option): fields not compared, lists in any
// order, numbers within a tolerance, text whatever its case or the spaces at its ends. Every kind
// of comparison asks here: files opened together and pivots (differingCells), diffs of two lists
// (diffRows), and the differences handed on (patch.ts).
import { internalKey, isNumeric, isPlainObject } from './guards';
import { isPrimitive, type Row } from './shape';
import { valueText } from './table';
import {
	EACH,
	matches,
	parsePattern,
	pathPattern,
	resolveOptions,
	toleranceBetween,
	type CompareOption,
	type FieldOptions,
	type AuiOptions,
	type Path
} from './aui';
import { stringify } from './json';
import { areObjectLists, listKey, listKeys, type ListKeys } from './list-keys';
import {
	keyFault,
	keyIn,
	matchLists,
	NOT_IN_FIRST,
	pairAnyOrder,
	sharedNames
} from './match-items';
import { sumOfDecimalTexts } from './exact-sum';
import {
	anyWritten,
	writtenAt,
	writtenPair,
	canonical,
	type WrittenPair,
	type DecimalText
} from './values/written-digits';

/** Holds the rules at one place in a compared value, the options above it laid together. */
export interface CompareRule extends CompareOption {
	/** Tells whether the value is compared: `false` when the options leave it out of the comparison. */
	compared: boolean;
	/** Says what a list's items match by where the reader picked no field: no option says that. */
	match?: MatchBy;
}

/** Names the ways to match a list's items that are no field: by all they hold, or by their place. */
export type MatchBy = 'values' | 'position';

/** Gives what a rule lets pass, without whether the value is compared: the options it was laid from. */
export function ruleOptions(rule: CompareRule | undefined): CompareOption {
	const out: CompareOption & Partial<CompareRule> = { ...rule };
	delete out.compared;
	delete out.match;
	return out;
}

/**
 * Gives the rule at a path inside one compared side: `[]` is the side itself, `["items", 0]` inside it,
 * an item by its place in the first side, or NOT_IN_FIRST. `named`: the same path with matched items by their
 * names (`["items", "A-1"]`), so a rule written on either applies; the one on the place wins.
 */
export interface CompareRules {
	(path: Path, named?: Path): CompareRule;
	/** Decides whether two values are the same under these rules (sameUnder). */
	same(a: unknown, b: unknown, o: Inside): boolean;
}

/** Decides whether any option has a `compare`: without one, comparisons take their plain, faster path. */
export const hasCompareOptions = (
	auiOptions: AuiOptions,
	comparison?: FieldOptions
) =>
	comparison?.compare !== undefined
	|| Object.values(auiOptions).some((h) => h.compare !== undefined);

/**
 * Builds the rules of the comparison at `at` (option `comparison`), each side `sides` levels below it:
 * 1 for files opened together and pivots (`$.<file>.…`), 2 for a diff's rows (`$.<file>[].…`).
 * Options on a path apply to what it holds too; `by` only to the list it names. One on a whole side
 * (`$.*`), as a compared file's own `"$"` becomes, goes under the comparison's own. Undefined when no
 * option says anything about comparing. `matchedBy` holds what the reader picked for lists that is no
 * field, by their path inside a side (`$.orders[].lines`).
 */
export function compareRules(
	auiOptions: AuiOptions,
	at: Path,
	comparison: FieldOptions | undefined,
	sides: 1 | 2,
	matchedBy: ReadonlyMap<string, MatchBy> = new Map()
): CompareRules | undefined {
	if (!hasCompareOptions(auiOptions, comparison) && !matchedBy.size)
		return undefined;
	const memo = new Map<string, CompareRule>();
	const base = [...at, ...Array<string>(sides).fill(EACH)];
	const matchAt = (path: Path) =>
		matchedBy.size ? matchedBy.get(listPattern(path)) : undefined;
	const ruleOn = (path: Path) => resolveOptions(auiOptions, path)?.compare;
	const own = (path: Path) => ruleOn([...base, ...path]);
	const side = layer({ compared: true }, ruleOn(base.slice(0, at.length + 1)));
	// A diff's sides are lists: a rule on every item of them says nothing of what matches the items.
	const whole =
		sides === 1 ? side : { ...layer(side, ruleOn(base)), by: side.by };
	const top: CompareRule = {
		...layer(whole, comparison?.compare),
		match: matchAt([])
	};
	const rule = (path: Path, named?: Path): CompareRule => {
		if (!path.length) return top;
		// A name of digits alone reads as a place, which is what a path means by it.
		const byName = named?.map((n, i) =>
			/^\d+$/.test(String(n)) ? path[i] : n
		);
		const differs = byName?.some((n, i) => n !== path[i]) ? byName : undefined;
		const key = stringify(differs ? [path, differs] : path);
		let r = memo.get(key);
		if (r) return r;
		const above = rule(path.slice(0, -1), differs?.slice(0, -1));
		r = layer(
			{ ...above, by: undefined, match: matchAt(path) },
			differs && own(differs)
		);
		r = layer(r, own(path));
		memo.set(key, r);
		return r;
	};
	return comparing(rule);
}

/** Gives rules that answer with `rule` at every path. */
export const everywhere = (rule: CompareRule): CompareRules =>
	comparing(() => rule);

/** Adds to what gives the rule at a path the comparing under those rules. */
function comparing(
	ruleAt: (path: Path, named?: Path) => CompareRule
): CompareRules {
	const rules: CompareRules = Object.assign(ruleAt, {
		same: (a: unknown, b: unknown, o: Inside) => sameUnder(a, b, rules, o)
	});
	return rules;
}

/** Writes the path of the lists at one place inside a side, every item's alike: `$.orders[].lines`. */
export const listPattern = (path: Path) =>
	pathPattern(path.map((p) => (typeof p === 'number' ? EACH : p)));

/** Names a path that sets a `compare` and matches nothing compared, and the path meant, when it matches. */
export interface UnmatchedRule {
	key: string;
	/** Holds `key` started at the comparison (`$.lines` → `$.*.lines`), when that matches. */
	hint?: string;
}

/**
 * Lists the paths among the options that set a `compare` and match no place in the comparison at `at`
 * (compareRules), whose sides, `sides` levels below it, hold `values`: for a diff, every row of both
 * lists. Such a rule leaves nothing out, so a path written from a compared file's top (`$.lines`
 * instead of `$.*.lines`) would otherwise pass unseen. The comparison's own path (`"$"`), field
 * names are left alone, and so is a path outside the comparison that matches nothing started at it
 * either: it may be another comparison's in the same document.
 */
export function unmatchedRules(
	auiOptions: AuiOptions,
	at: Path,
	values: readonly unknown[],
	sides: 1 | 2
): UnmatchedRule[] {
	const keys = Object.keys(auiOptions).filter(
		(k) =>
			auiOptions[k].compare !== undefined
			&& parsePattern(k) !== undefined
			&& !matches(parsePattern(k)!, at)
	);
	const inside = (k: string) =>
		matches(parsePattern(k)!.slice(0, at.length), at);
	if (!keys.length) return [];
	const side = `${pathPattern(at)}.*${sides === 2 ? '[]' : ''}`;
	const hintOf = (k: string) => {
		const s = k.trim();
		if (s.startsWith('$')) return side + s.slice(1);
		if (s.startsWith('[')) return side + s;
		return `${side}.${s}`;
	};
	const open = new Set<string>();
	const base = [...at, ...Array<string>(sides).fill(EACH)];
	for (const k of keys)
		for (const p of [k, hintOf(k)]) {
			const segments = parsePattern(p)!;
			// A path to a whole side is a rule on all it holds.
			if (
				matches(
					segments,
					base.slice(0, Math.max(segments.length, at.length + 1))
				)
			)
				continue;
			const inside = segments.slice(base.length);
			if (
				!matches(segments.slice(0, base.length), base)
				|| !values.some((v, i) => holds(v, inside, sides === 2 || i === 0))
			)
				open.add(p);
		}
	return keys
		.filter((k) => open.has(k) && (inside(k) || !open.has(hintOf(k))))
		.map((key) => ({
			key,
			...(!open.has(hintOf(key)) && { hint: hintOf(key) })
		}));
}

/**
 * Tells whether `v` has a value at a pattern's segments; an item of a list by a value that names it, or by its
 * place where `places` says places are counted in it.
 */
function holds(
	v: unknown,
	[first, ...rest]: string[],
	places: boolean
): boolean {
	if (first === undefined) return true;
	if (Array.isArray(v)) {
		if (first === '*') return v.some((x) => holds(x, rest, places));
		if (/^\d+$/.test(first))
			return (
				places
				&& Number(first) < v.length
				&& holds(v[Number(first)], rest, places)
			);
		return v.some(
			(x) =>
				isPlainObject(x)
				&& Object.keys(x).some((f) => keyIn(x, f) === first)
				&& holds(x, rest, places)
		);
	}
	if (!isPlainObject(v)) return false;
	if (first === '*')
		return Object.values(v).some((x) => holds(x, rest, places));
	return Object.hasOwn(v, first) && holds(v[first], rest, places);
}

/** Names a list's field stated as its key (`by`) that can't be: where the list is, which side it is wrong in, and why. */
export interface UnusedKey {
	/** Holds the pattern of the lists (`$.*.lines`); unset for the sides themselves. */
	at?: string;
	field: string;
	/** Names the side it is wrong in; unset where the sides are no lists. */
	side?: string;
	reason: 'missing' | 'repeated' | 'noList';
	/** Holds the first value several items have, and how many. */
	value?: string;
	count?: number;
}

/**
 * Lists the `by` rules that can't match the lists they are on in a comparison at `at`: a value of the
 * field repeats in one, no item of a side has it, or the comparison's own `by` finds no list. `values`
 * holds each side's values, `sides` levels below the comparison (compareRules): for a diff, its rows.
 */
export function unusedKeys(
	auiOptions: AuiOptions,
	at: Path,
	rules: CompareRules | undefined,
	values: Record<string, readonly unknown[]>,
	sides: 1 | 2
): UnusedKey[] {
	const stated = Object.values(auiOptions).some(
		(o) => o.compare && o.compare.by
	);
	const own = sides === 1 ? rules?.([]).by : undefined;
	if (!rules || (!stated && own === undefined)) return [];
	const base = `${pathPattern(at)}.*${sides === 2 ? '[]' : ''}`;
	const found = new Map<string, UnusedKey>();
	/** Holds, per place and side, whether some item has the field: missing from one list of many is no fault. */
	const has = new Map<string, Map<string, boolean>>();
	const fields = new Map<string, string>();
	const walk = (v: unknown, path: Path, side: string) => {
		if (Array.isArray(v)) {
			const by = path.length || sides === 1 ? rules(path).by : undefined;
			const place = pathPattern(path);
			if (by !== undefined && v.length && v.every(isPlainObject)) {
				fields.set(place, by);
				const fault = keyFault([v], by);
				if (fault?.reason === 'repeated' && !found.has(place))
					found.set(place, {
						...(path.length && { at: base + place.slice(1) }),
						field: by,
						side,
						reason: 'repeated',
						value: fault.value,
						count: fault.count
					});
				const here = has.get(place) ?? new Map<string, boolean>();
				has.set(place, here);
				here.set(side, !!here.get(side) || fault?.reason !== 'missing');
			}
			for (const x of v) walk(x, [...path, EACH], side);
		} else if (isPlainObject(v))
			for (const [k, x] of Object.entries(v)) walk(x, [...path, k], side);
	};
	for (const [side, list] of Object.entries(values))
		for (const v of list) walk(v, [], side);
	for (const [place, bySide] of has)
		for (const [side, filled] of bySide)
			if (!filled && !found.has(place))
				found.set(place, {
					...(place !== '$' && { at: base + place.slice(1) }),
					field: fields.get(place)!,
					side,
					reason: 'missing'
				});
	if (own !== undefined && !fields.has('$'))
		found.set('$', { field: own, reason: 'noList' });
	return [...found.values()];
}

function layer(
	under: CompareRule,
	over: false | CompareOption | undefined
): CompareRule {
	if (over === undefined) return under;
	if (over === false || !under.compared) return { ...under, compared: false };
	return { ...under, ...over };
}

/** Writes a number in one form whatever its spelling, its written digits where it has them. */
const exactText = (n: number | bigint, text: DecimalText | undefined) =>
	canonical(text ?? String(n));

/**
 * Compares values for a comparison without rules: by their JSON, but for the order of an object's keys.
 * A list of objects inside is the same in any order, as a list compared by itself is.
 */
function plainSame(a: unknown, b: unknown, o: Inside): boolean {
	if (o.written && isNumeric(a) && isNumeric(b))
		return exactText(a, o.written[0]) === exactText(b, o.written[1]);
	if (a === b) return true;
	if (a === undefined || b === undefined) return false;
	if (o.loose && isSimple(a) && isSimple(b))
		return simpleText(a) === simpleText(b);
	if (stringify(a) === stringify(b)) return true;
	return plainInside(a, b, { ...o, loose: false });
}

/** Compares two values whose JSON differs: the same only where keys, or items of lists of objects, in them are in another order. */
function plainInside(a: unknown, b: unknown, o: Inside): boolean {
	if (Array.isArray(a) && Array.isArray(b))
		return (
			a.length === b.length
			&& (areObjectLists([a, b])
				? sameMatched(a, b, undefined, undefined, o)
				: a.every((x, i) =>
						plainSame(x, b[i], into(o, i, writtenPair(a, i, b)))
					))
		);
	if (!isPlainObject(a) || !isPlainObject(b)) return false;
	const keys = Object.keys(a);
	return (
		keys.length === Object.keys(b).length
		&& keys.every(
			(k) =>
				Object.hasOwn(b, k)
				&& plainSame(a[k], b[k], into(o, k, writtenPair(a, k, b)))
		)
	);
}

/** Returns text ready for the rule to compare: trimmed, its case folded (ß and SS alike). */
function textOf(s: string, r: CompareOption): string {
	const t = r.trim ? s.trim() : s;
	return r.ignoreCase ? t.toUpperCase().toLowerCase() : t;
}

/**
 * Returns how far apart two numbers are, and whether exactly: two with their written digits by the
 * difference of those, an integer past 2^53 beside another integer by their exact difference,
 * anything else as doubles subtract.
 */
function distance(
	a: number | bigint,
	b: number | bigint,
	written?: WrittenPair
): { d: number; exact: boolean } {
	if (written) {
		const y = written[1] ?? String(b);
		const d = sumOfDecimalTexts([
			written[0] ?? String(a),
			y.startsWith('-') ? y.slice(1) : `-${y}`
		]);
		return { d: Math.abs(Number(d)), exact: true };
	}
	const whole = (n: number | bigint) =>
		typeof n === 'bigint' || Number.isInteger(n);
	if (
		(typeof a === 'bigint' || typeof b === 'bigint')
		&& whole(a)
		&& whole(b)
	) {
		const d = BigInt(a) - BigInt(b);
		return { d: Number(d < 0n ? -d : d), exact: true };
	}
	return { d: Math.abs(Number(a) - Number(b)), exact: false };
}

function closeEnough(
	x: number | bigint,
	y: number | bigint,
	r: CompareOption,
	written?: WrittenPair
): boolean {
	if (written && exactText(x, written[0]) === exactText(y, written[1]))
		return true;
	const { d, exact } = distance(x, y, written);
	if (d === 0 && !written) return true;
	const a = Number(x);
	const b = Number(y);
	// A hair over the tolerance, as 10.001 − 10 is in binary, still passes. An exact difference needs none.
	const slack = exact ? 0 : 1e-9 * Math.max(Math.abs(a), Math.abs(b));
	return (
		r.tolerance !== undefined
		&& d <= toleranceBetween(r.tolerance, a, b) + slack
	);
}

type InsideKeys = Pick<ListKeys, 'guess' | 'languages'>;

/** Says where two values are and how they are compared, for sameUnder. */
export interface Inside {
	/** Holds the path inside a side, a list's item by its place in the first; `[]` for the side itself. */
	path?: Path;
	/** Holds the path with matched items by their names, where they have one (CompareRules). */
	named?: Path;
	/** Compares a simple value as its text, as a pivot always has: `1` and `"1"` agree, `null` and `""` too. */
	loose?: boolean;
	/** Holds the digits two numbers were written with (writtenPair), which their doubles may lack. */
	written?: WrittenPair;
	/** Gives the key guessed for lists inside; left out, one is guessed from the two lists alone. */
	keys?: InsideKeys;
}

/** Moves on to a value inside: a field, or a list's item, by its place and its `name` where it has one. */
const into = (
	o: Inside,
	key: string | number,
	written?: WrittenPair,
	name: string | number = key
): Inside => ({
	...o,
	path: [...(o.path ?? []), key],
	named:
		o.named || name !== key ? [...(o.named ?? o.path ?? []), name] : undefined,
	written
});

/**
 * Tells whether the rules compare anything of a value only one side has: one they leave out whole is no
 * difference. It opens what a comparison opens into lines, objects and lists of objects. `inFirst`: the value
 * is the first side's, whose places count (NOT_IN_FIRST).
 */
export function anyCompared(
	v: unknown,
	rules: CompareRules | undefined,
	o: Inside,
	inFirst: boolean
): boolean {
	if (!rules) return true;
	const { path = [], named } = o;
	const r = rules(path, named);
	if (!r.compared) return false;
	if (Array.isArray(v) && v.length && areObjectLists([v])) {
		const byPlace = r.match === 'position';
		const key = byPlace
			? undefined
			: listKey([v], r, () => o.keys?.guess(path));
		const [names] = byPlace
			? [[]]
			: sharedNames([v], key, o.keys?.languages).names;
		return v.some((x, i) =>
			anyCompared(
				x,
				rules,
				into(o, inFirst ? i : NOT_IN_FIRST, undefined, names[i] ?? i),
				inFirst
			)
		);
	}
	if (!isPlainObject(v) || !Object.keys(v).length) return true;
	return Object.entries(v).some(([k, x]) =>
		anyCompared(x, rules, into(o, k), inFirst)
	);
}

/**
 * Decides whether two values are the same under the rules; without any, by their JSON. Lists of objects
 * are the same in any order, their items matched as a diff of two lists matches its rows (listKey).
 */
export function sameUnder(
	a: unknown,
	b: unknown,
	rules: CompareRules | undefined,
	o: Inside = {}
): boolean {
	if (!rules) return plainSame(a, b, o);
	const { path = [], named, loose, written } = o;
	const r = rules(path, named);
	if (!r.compared) return true;
	if (written && isNumeric(a) && isNumeric(b))
		return closeEnough(a, b, r, written);
	if (a === b) return true;
	if (a === undefined || b === undefined)
		return !anyCompared(a ?? b, rules, o, b === undefined);
	if (isNumeric(a) && isNumeric(b)) return closeEnough(a, b, r);
	if (typeof a === 'string' && typeof b === 'string')
		return textOf(a, r) === textOf(b, r);
	if (Array.isArray(a) && Array.isArray(b)) {
		const byPlace = r.match === 'position';
		if (!byPlace && areObjectLists([a, b])) {
			return sameMatched(a, b, r, rules, o);
		}
		if (r.unordered && !byPlace) return sameAnyOrder(a, b, rules, o);
		return (
			a.every((x, i) =>
				i < b.length
					? sameUnder(x, b[i], rules, into(o, i, writtenPair(a, i, b)))
					: !anyCompared(x, rules, into(o, i), true)
			) && noneCompared(b.slice(a.length), rules, o)
		);
	}
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
		return [...keys].every((k) =>
			sameUnder(a[k], b[k], rules, into(o, k, writtenPair(a, k, b)))
		);
	}
	if (loose && isSimple(a) && isSimple(b))
		return simpleText(a) === simpleText(b);
	return stringify(a) === stringify(b);
}

/** Tells whether the rules leave out every one of the items the first side doesn't have. */
const noneCompared = (
	items: readonly unknown[],
	rules: CompareRules | undefined,
	o: Inside,
	nameOf: (item: unknown) => string | undefined = () => undefined
) =>
	items.every(
		(x) =>
			!anyCompared(
				x,
				rules,
				into(o, NOT_IN_FIRST, undefined, nameOf(x) ?? NOT_IN_FIRST),
				false
			)
	);

type Simple = string | number | boolean | bigint | null;
const isSimple = (v: unknown): v is Simple =>
	v === null || ['string', 'number', 'boolean', 'bigint'].includes(typeof v);
const simpleText = (v: Simple) => (v === null ? '' : String(v));

/** Compares two lists of objects, each item with the one it matches; without rules, two of one length. */
function sameMatched(
	a: unknown[],
	b: unknown[],
	r: CompareRule | undefined,
	rules: CompareRules | undefined,
	o: Inside
): boolean {
	// Items the same at their place need no matching, which most are.
	const left = a.flatMap((x, i) => (sameText(x, b[i]) ? [] : [i]));
	const alike = a.length === b.length;
	if (!left.length && alike) return true;
	const { path = [], keys = listKeysOf(a, b, path) } = o;
	const key =
		rules || left.length > 1
			? listKey([a, b], r, () => keys.guess(path))
			: undefined;
	const nameOf = (i: number) =>
		key === undefined ? i : (keyIn(a[i], key) ?? i);
	if (left.length === 1 && alike) {
		const [i] = left;
		const at = into(o, i, writtenPair(a, i, b), nameOf(i));
		return sameUnder(a[i], b[i], rules, at);
	}
	if (key === undefined && r?.unordered && rules)
		return sameAnyOrder(a, b, rules, o);
	const { from } = matchLists(a, b, key, keys);
	const known = new Set(from);
	return (
		from.every(
			(i, j) =>
				i < 0
				|| sameUnder(
					a[i],
					b[j],
					rules,
					into(o, i, writtenPair(a, i, b, j), nameOf(i))
				)
		)
		&& a.every(
			(x, i) =>
				known.has(i)
				|| !anyCompared(x, rules, into(o, i, undefined, nameOf(i)), true)
		)
		&& noneCompared(
			b.filter((_, j) => from[j] < 0),
			rules,
			o,
			(x) => (key === undefined ? undefined : keyIn(x, key))
		)
	);
}

/** Tells whether two items hold the same: by their JSON, unless some number was written with digits it lacks. */
export const sameText = (a: unknown, b: unknown) =>
	!anyWritten() && stringify(a) === stringify(b);

/** Guesses keys from two lists alone, at `path`: for a comparison of just these. */
function listKeysOf(a: unknown[], b: unknown[], path: Path): InsideKeys {
	const keys = listKeys(() => [[a, b]]);
	return { ...keys, guess: (p) => keys.guess(p.slice(path.length)) };
}

/** Compares two lists as sets: each item with one the same, in any order. */
function sameAnyOrder(
	a: unknown[],
	b: unknown[],
	rules: CompareRules,
	o: Inside
): boolean {
	const from = pairAnyOrder(a, b, (i, j) =>
		sameUnder(a[i], b[j], rules, into(o, i, writtenPair(a, i, b, j)))
	);
	const met = new Set(from);
	return (
		a.every((x, i) => met.has(i) || !anyCompared(x, rules, into(o, i), true))
		&& noneCompared(
			b.filter((_, j) => from[j] < 0),
			rules,
			o
		)
	);
}

/**
 * Finds, in a pivot row, the columns whose value disagrees with the majority; empty when all agree.
 * An absent value counts as its own value, so a key one column lacks is a difference.
 * With no majority (every value distinct, or an even split), every column is flagged.
 * `same` tells two present values alike under the comparison's rules (see compare.ts); without it, they
 * are alike as every comparison without rules has them, `1` and `"1"` too.
 */
export function differingCells(
	row: Row,
	columns: readonly string[],
	same?: (a: unknown, b: unknown, written?: WrittenPair) => boolean
): Set<string> {
	if (same) return differingBy(row, columns, same);
	const keyOf = (c: string) =>
		c in row.cells
			? (writtenAt(row.cells, c) ?? valueText(row.cells[c]))
			: internalKey('missing');
	const counts = new Map<string, number>();
	for (const c of columns)
		counts.set(keyOf(c), (counts.get(keyOf(c)) ?? 0) + 1);
	if (counts.size <= 1) return new Set();
	// Values whose text differs can still be the same: keys in another order, a zero more at the end.
	if (
		columns.some(
			(c) =>
				c in row.cells
				&& (!isPrimitive(row.cells[c]) || writtenAt(row.cells, c))
		)
	)
		return differingBy(row, columns, (a, b, written) =>
			sameUnder(a, b, undefined, { loose: true, written })
		);
	const top = Math.max(...counts.values());
	const majority = [...counts].filter(([, n]) => n === top);
	if (majority.length > 1) return new Set(columns);
	const mode = majority[0][0];
	return new Set(columns.filter((c) => keyOf(c) !== mode));
}

/** Runs differingCells with values grouped by `same`, which a tolerance makes no key can stand for. */
function differingBy(
	row: Row,
	columns: readonly string[],
	same: (a: unknown, b: unknown, written?: WrittenPair) => boolean
): Set<string> {
	const groups: { value: unknown; missing: boolean; columns: string[] }[] = [];
	for (const c of columns) {
		const missing = !(c in row.cells);
		const v = row.cells[c];
		const g = groups.find(
			(g) =>
				g.missing === missing
				&& (missing
					|| same(
						g.value,
						v,
						writtenPair(row.cells, g.columns[0], row.cells, c)
					))
		);
		if (g) g.columns.push(c);
		else
			groups.push({
				value: v,
				missing,
				columns: [c]
			});
	}
	if (groups.length <= 1) return new Set();
	const top = Math.max(...groups.map((g) => g.columns.length));
	const majority = groups.filter((g) => g.columns.length === top);
	if (majority.length > 1) return new Set(columns);
	return new Set(columns.filter((c) => !majority[0].columns.includes(c)));
}
