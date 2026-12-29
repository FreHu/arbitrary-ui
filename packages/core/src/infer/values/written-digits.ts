// Remembers the digits a number was written with in a file, where a double holds fewer: 0.123456789012345678 reads
// as 0.12345678901234568. The number stays a number, so sorting, filters and charts work on it as on any
// other; what shows it, totals it or writes it out asks here for what was written. Kept by the object
// holding the number and its key, as the parsers that make those objects know them. Code that copies
// an object holding numbers carries them over with keepWritten or copyKeepingWritten. A copy made
// elsewhere (sent to a worker, a reactive snapshot) has new objects and so shows the double.
//
// The markdown a table's cell was written as (`[Open](a.md)`, shown as `Open`) is kept and carried the same way.

import {
	anyFormulas,
	keepCellLooks,
	unansweredAt,
	type UnansweredFormula
} from './cell-looks';
import { keepOrder } from './key-order';

/** Marks a decimal number's text, which Intl.NumberFormat formats digit for digit. */
export type DecimalText = `${number}`;

/** Holds, per object holding such numbers, each one's key and the digits written. */
const WRITTEN = new WeakMap<object, Map<string, DecimalText>>();

/**
 * Holds, per object, how each of its numbers is spelled in its file where that isn't how JavaScript
 * writes it: `1.50`, `1E5`, `0x1F`. Only for writing a file again (data-copy.ts), or a comparison's
 * differences (patch.ts): kept apart from WRITTEN, as nothing shows or counts by it, and filled only inside keepingSpellings.
 */
const SPELLED = new WeakMap<object, Map<string, string>>();

/** Holds, per row of a markdown table, the markdown its cells were written as, by column. */
const MARKUP = new WeakMap<object, Map<string, string>>();

/** Remembers the markdown the cells of a markdown table's rows were written as: by column, then the row's place (MarkdownBlock). */
export function rememberMarkup(
	rows: readonly object[],
	markup: Record<string, Record<number, string>>
) {
	for (const [column, cells] of Object.entries(markup))
		for (const [at, markdown] of Object.entries(cells))
			keepMarkup(rows[Number(at)], column, markdown);
}

function keepMarkup(row: object, column: string, markdown: string) {
	let map = MARKUP.get(row);
	if (!map) MARKUP.set(row, (map = new Map()));
	map.set(column, markdown);
}

/** Returns the markdown the cell `holder[key]` of a markdown table was written as, where it isn't what it shows. */
export const markupAt = (holder: unknown, key: string): string | undefined =>
	typeof holder === 'object' && holder !== null
		? MARKUP.get(holder)?.get(key)
		: undefined;

/** Says where the texts of an object's values are, where its file's locale read them (rememberSources). */
interface Sources {
	/** Holds the object the values were read into: a copy's value that differs from its own has no text. */
	read: Record<string, unknown>;
	texts: Record<string | number, unknown>;
	/** Gives a column's place in `texts`, a CSV's row. */
	places?: ReadonlyMap<string, number>;
	/** Says the file's format has numbers, so a text is one on purpose. */
	typed: boolean;
}

const SOURCES = new WeakMap<object, Sources>();
let sourced = false;

/** Tells whether any object's texts are remembered: writing out can skip looking when none are. */
export const anySources = () => sourced;

/**
 * Remembers the texts `holder`'s values were read from as the file's locale writes them: `1.420,50`, `ja`. By
 * their keys, or by `places` in a CSV's row.
 */
export function rememberSources(
	holder: object,
	texts: object,
	how: Pick<Sources, 'places' | 'typed'>
) {
	sourced = true;
	SOURCES.set(holder, {
		read: holder as Sources['read'],
		texts: texts as Sources['texts'],
		...how
	});
}

/** Returns the text `holder[key]` was read from by its file's locale, where the value is another one. */
export function sourceAt(
	holder: unknown,
	key: string | number
): { text: string; typed: boolean } | undefined {
	const from =
		typeof holder === 'object' && holder !== null
			? SOURCES.get(holder)
			: undefined;
	if (!from) return undefined;
	const v = (holder as Record<string | number, unknown>)[key];
	if (v === undefined || !Object.is(v, from.read[key])) return undefined;
	const at = from.places ? from.places.get(String(key)) : key;
	const text = at === undefined ? undefined : from.texts[at];
	return typeof text === 'string' && text !== v
		? { text, typed: from.typed }
		: undefined;
}

let keeping = false;

/** Runs `run` with the readers of JSON, YAML, TOML and the rest remembering how each number is spelled. */
export function keepingSpellings<T>(run: () => T): T {
	const before = keeping;
	keeping = true;
	try {
		return run();
	} finally {
		keeping = before;
	}
}

/** Tells a reader whether to call rememberSpelling for what it reads (see keepingSpellings). */
export const keepsSpellings = () => keeping;

/** Remembers that `holder[key]`, read as `value`, is spelled `text`, unless that is how it would be written. */
export function rememberSpelling(
	holder: object,
	key: string | number,
	text: string,
	value: unknown
) {
	if (text === String(value) && typeof value !== 'string') return;
	let map = SPELLED.get(holder);
	if (!map) SPELLED.set(holder, (map = new Map()));
	map.set(String(key), text);
}

/** Returns how the number at `holder[key]` is spelled in its file, where that is remembered. */
export const spellingAt = (
	holder: unknown,
	key: string | number
): string | undefined =>
	typeof holder === 'object' && holder !== null
		? SPELLED.get(holder)?.get(String(key))
		: undefined;

/** Counts the numbers remembered so far: none, and writing JSON out needn't look. */
let remembered = 0;

/** Tells whether any number's written digits are remembered: writing out can skip looking when none is. */
export const anyWritten = () => remembered > 0;

/** Remembers that `holder[key]` was written as `text`. */
export function rememberWritten(
	holder: object,
	key: string | number,
	text: string
) {
	let map = WRITTEN.get(holder);
	if (!map) WRITTEN.set(holder, (map = new Map()));
	map.set(String(key), text as DecimalText);
	remembered++;
}

/** Returns the written digits of `holder`'s numbers, by key; undefined when none is remembered. */
export const writtenIn = (
	holder: object
): ReadonlyMap<string, DecimalText> | undefined => WRITTEN.get(holder);

/** Returns the digits `holder[key]` was written with, where its double holds fewer; else undefined. */
export function writtenAt(
	holder: unknown,
	key: string | number
): DecimalText | undefined {
	if (typeof holder !== 'object' || holder === null) return undefined;
	return WRITTEN.get(holder)?.get(String(key));
}

/**
 * Carries the written digits of `from`'s numbers, and its cells' markdown, to `to`, a copy of it, for each key whose value the
 * copy keeps unchanged: they are kept by the object holding the number, so a copy loses them otherwise.
 */
export function keepWritten(from: object, to: object) {
	const map = WRITTEN.get(from);
	const spelled = SPELLED.get(from);
	const markup = MARKUP.get(from);
	const sources = SOURCES.get(from);
	if (sources) SOURCES.set(to, sources);
	keepCellLooks(from, to);
	keepOrder(from, to);
	if (!map && !spelled && !markup) return;
	const a = from as Record<string, unknown>;
	const b = to as Record<string, unknown>;
	const kept = (k: string) => Object.hasOwn(b, k) && Object.is(b[k], a[k]);
	for (const [k, text] of map ?? []) if (kept(k)) rememberWritten(to, k, text);
	for (const [k, text] of spelled ?? [])
		if (kept(k)) rememberSpelling(to, k, text, b[k]);
	for (const [k, markdown] of markup ?? [])
		if (kept(k)) keepMarkup(to, k, markdown);
}

/** Carries how the number `from[key]` was written to `to[as]`, the same number under another name. */
export function carryWritten(
	from: unknown,
	key: string | number,
	to: Record<string, unknown>,
	as: string
) {
	const written = writtenAt(from, key);
	if (written !== undefined) rememberWritten(to, as, written);
	const spelled = spellingAt(from, key);
	if (spelled !== undefined) rememberSpelling(to, as, spelled, to[as]);
}

/**
 * Gives the numbers of `to` the spelling the same numbers have in `from`, the same document read inside
 * keepingSpellings: for a document read without, once something writes it out.
 */
export function carrySpellings(from: unknown, to: unknown) {
	if (typeof from !== 'object' || typeof to !== 'object' || !from || !to)
		return;
	const target = to as Record<string, unknown>;
	for (const [k, v] of Object.entries(from)) {
		if (typeof v === 'object') carrySpellings(v, target[k]);
		else if (typeof v === 'number' && Object.is(target[k], v)) {
			const text = spellingAt(from, k);
			if (text !== undefined) rememberSpelling(to, k, text, v);
		}
	}
}

/**
 * Copies an object or list one level deep, keeping its numbers' written digits (keepWritten). For a
 * copy that only gains keys: a key written over later keeps the old number's digits, so a copy that
 * changes values calls keepWritten after changing them.
 */
export function copyKeepingWritten<T extends object>(o: T): T {
	const out = (Array.isArray(o) ? o.slice() : { ...o }) as T;
	keepWritten(o, out);
	return out;
}

/** Counts the decimal places a number's text has: `0.25` 2, `2e-18` 18, `1.5e3` 0. */
export function decimalPlacesIn(text: string): number {
	const m = /^-?\d*(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
	return m ? Math.max(0, (m[1]?.length ?? 0) - Number(m[2] ?? 0)) : 0;
}

/** Matches a run of digits long enough, a point or not inside it, to hold more than a double: 16 or more. */
export const LONG_DIGITS = /\d(?:\.?\d){15}/;

/**
 * Writes a decimal's digits in one form whatever its spelling: sign, digits without leading or
 * trailing zeros, and where the point falls. `1.10`, `1.1` and `0.11e1` come out the same.
 */
export function canonical(text: string): string {
	const m = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
	if (!m) return text;
	const [, sign, whole = '', fraction = '', exp = '0'] = m;
	const digits = whole + fraction;
	const lead = digits.search(/[1-9]/);
	if (lead < 0) return '0';
	const trimmed = digits.slice(lead).replace(/0+$/, '');
	const point = whole.length - lead + Number(exp);
	return `${sign}${trimmed}e${point}`;
}

/**
 * Tells whether a number written as `text` loses digits as the double `value`: true for
 * 0.123456789012345678, false for 1.10 (1.1 is the same decimal) or for 16 digits a double holds.
 */
export function losesDigits(text: string, value: number): boolean {
	return (
		Number.isFinite(value)
		&& LONG_DIGITS.test(text)
		&& canonical(text) !== canonical(String(value))
	);
}

/** Locates a number's written digits inside a document: the keys to the object holding it, its key, its digits. */
export type WrittenPlace = [
	holder: (string | number)[],
	key: string,
	text: string
];

/**
 * Lists where the written digits of `root`'s numbers are, for a copy that loses them (one sent to a
 * worker) to remember them by (rememberWrittenAt). Walks nothing when no number's digits are remembered.
 */
export function writtenPlaces(root: unknown): WrittenPlace[] {
	const out: WrittenPlace[] = [];
	if (!anyWritten()) return out;
	const seen = new Set<object>();
	const walk = (v: unknown, path: (string | number)[]) => {
		if (typeof v !== 'object' || v === null || seen.has(v)) return;
		seen.add(v);
		const map = WRITTEN.get(v);
		if (map) for (const [k, text] of map) out.push([path, k, text]);
		if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i]));
		else
			for (const [k, x] of Object.entries(v))
				if (typeof x === 'object') walk(x, [...path, k]);
	};
	walk(root, []);
	return out;
}

/** Remembers the written digits writtenPlaces listed on `root`, a copy of the document they were listed on. */
export function rememberWrittenAt(root: unknown, places: WrittenPlace[]) {
	for (const [path, key, text] of places) {
		let at: unknown = root;
		for (const k of path)
			at =
				typeof at === 'object' && at !== null
					? (at as Record<string | number, unknown>)[k]
					: undefined;
		if (typeof at === 'object' && at !== null) rememberWritten(at, key, text);
	}
}

/**
 * Holds the digits two numbers compared were written with, where a double holds fewer
 * (see the top of this file): two decimals that differ past the 17th digit are the same double. `formulas` holds
 * those of two cells of which one at least has a formula without a result, whose value is null.
 */
export type WrittenPair = readonly [
	before: DecimalText | undefined,
	after: DecimalText | undefined,
	formulas?: readonly [
		UnansweredFormula | undefined,
		UnansweredFormula | undefined
	]
];

/** Finds the written digits of `a[ka]` and `b[kb]`, and their formulas, for sameUnder; undefined when neither has any. */
export function writtenPair(
	a: unknown,
	ka: string | number,
	b: unknown,
	kb: string | number = ka
): WrittenPair | undefined {
	if (!anyWritten() && !anyFormulas()) return undefined;
	const x = writtenAt(a, ka);
	const y = writtenAt(b, kb);
	const [f, g] = [unansweredAt(a, ka), unansweredAt(b, kb)];
	if (f || g) return [x, y, [f, g]];
	return x || y ? [x, y] : undefined;
}
