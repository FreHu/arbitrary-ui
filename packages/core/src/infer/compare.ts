// Decides what a comparison lets pass as the same (the `compare` option): fields not compared, lists in any
// order, numbers within a tolerance, text whatever its case or the spaces at its ends. Every kind
// of comparison asks here: files opened together and pivots (differingCells), diffs of two lists
// (diffRows), and the differences handed on (patch.ts).
import { isNumeric, isPlainObject } from './guards';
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
import { keyFault, listKey, matchItems } from './match-items';
import { sumOfDecimalTexts } from './exact-sum';
import {
	writtenPair,
	canonical,
	type WrittenPair,
	type DecimalText
} from './values/written-digits';

/** Holds the rules at one place in a compared value, the options above it laid together. */
export interface CompareRule extends CompareOption {
	/** Tells whether the value is compared: `false` when the options leave it out of the comparison. */
	compared: boolean;
}

/** Gives what a rule lets pass, without whether the value is compared: the options it was laid from. */
export function ruleOptions(rule: CompareRule | undefined): CompareOption {
	const out: CompareOption & { compared?: boolean } = { ...rule };
	delete out.compared;
	return out;
}

/** Gives the rule at a path inside one compared side: `[]` is the side itself, `["items", 0]` inside it. */
export type CompareRules = (path: Path) => CompareRule;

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
 * Options on a path apply to what it holds too; `by` only to the list it names. Undefined when no
 * option says anything about comparing.
 */
export function compareRules(
	auiOptions: AuiOptions,
	at: Path,
	comparison: FieldOptions | undefined,
	sides: 1 | 2
): CompareRules | undefined {
	if (!hasCompareOptions(auiOptions, comparison)) return undefined;
	const memo = new Map<string, CompareRule>();
	const base = [...at, ...Array<string>(sides).fill(EACH)];
	const top: CompareRule = layer({ compared: true }, comparison?.compare);
	const rule = (path: Path): CompareRule => {
		if (!path.length) return top;
		const key = stringify(path);
		let r = memo.get(key);
		if (r) return r;
		const above = rule(path.slice(0, -1));
		r = layer(
			{ ...above, by: undefined },
			resolveOptions(auiOptions, [...base, ...path])?.compare
		);
		memo.set(key, r);
		return r;
	};
	return rule;
}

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
	const open = new Map<string, string[]>();
	for (const k of keys)
		for (const p of [k, hintOf(k)]) open.set(p, parsePattern(p)!);
	const walk = (v: unknown, path: Path) => {
		for (const [p, segments] of open)
			if (matches(segments, path)) open.delete(p);
		if (!open.size) return;
		if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i]));
		else if (isPlainObject(v))
			for (const [k, x] of Object.entries(v)) walk(x, [...path, k]);
	};
	const base = [...at, ...Array<string>(sides).fill(EACH)];
	for (const v of values) walk(v, base);
	return keys
		.filter((k) => open.has(k) && (inside(k) || !open.has(hintOf(k))))
		.map((key) => ({
			key,
			...(!open.has(hintOf(key)) && { hint: hintOf(key) })
		}));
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

/** Compares values for a comparison without rules: by their JSON, so `{a, b}` and `{b, a}` differ. */
function plainSame(a: unknown, b: unknown, written?: WrittenPair): boolean {
	if (written && isNumeric(a) && isNumeric(b))
		return exactText(a, written[0]) === exactText(b, written[1]);
	return (
		a === b
		|| (a !== undefined && b !== undefined && stringify(a) === stringify(b))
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

/**
 * Decides whether two values are the same under the rules, at `path` inside a side. `loose`: a simple
 * value compares as its text, as a pivot always has (`1` and `"1"` agree, `null` and `""` too).
 * Without rules, as a comparison always has: by their JSON. `written`: the digits two numbers were
 * written with (writtenPair), which their doubles may lack.
 */
export function sameUnder(
	a: unknown,
	b: unknown,
	rules: CompareRules | undefined,
	path: Path = [],
	loose = false,
	written?: WrittenPair
): boolean {
	if (!rules) return plainSame(a, b, written);
	const r = rules(path);
	if (!r.compared) return true;
	if (written && isNumeric(a) && isNumeric(b))
		return closeEnough(a, b, r, written);
	if (a === b) return true;
	if (a === undefined || b === undefined) return false;
	if (isNumeric(a) && isNumeric(b)) return closeEnough(a, b, r);
	if (typeof a === 'string' && typeof b === 'string')
		return textOf(a, r) === textOf(b, r);
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return false;
		if (r.unordered || r.by) return sameItems(a, b, r, rules, path, loose);
		return a.every((x, i) =>
			sameUnder(x, b[i], rules, [...path, i], loose, writtenPair(a, i, b))
		);
	}
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
		return [...keys].every((k) =>
			sameUnder(a[k], b[k], rules, [...path, k], loose, writtenPair(a, k, b))
		);
	}
	if (loose && isSimple(a) && isSimple(b))
		return simpleText(a) === simpleText(b);
	return stringify(a) === stringify(b);
}

type Simple = string | number | boolean | bigint | null;
const isSimple = (v: unknown): v is Simple =>
	v === null || ['string', 'number', 'boolean', 'bigint'].includes(typeof v);
const simpleText = (v: Simple) => (v === null ? '' : String(v));

/** Compares two lists of one length whose items match by a field, or as sets: each with one the same, in any order. */
function sameItems(
	a: unknown[],
	b: unknown[],
	r: CompareRule,
	rules: CompareRules,
	path: Path,
	loose: boolean
): boolean {
	const key = r.by === undefined ? undefined : listKey([a, b], r.by);
	if (key !== undefined)
		return matchItems(a, b, key).from.every(
			(i, j) => i >= 0 && sameUnder(a[i], b[j], rules, [...path, i], loose)
		);
	if (!r.unordered)
		return a.every((x, i) =>
			sameUnder(x, b[i], rules, [...path, i], loose, writtenPair(a, i, b))
		);
	const left = b.map((_, j) => j);
	return a.every((x, i) => {
		const j = left.findIndex((k) =>
			sameUnder(x, b[k], rules, [...path, i], loose, writtenPair(a, i, b, k))
		);
		if (j < 0) return false;
		left.splice(j, 1);
		return true;
	});
}
