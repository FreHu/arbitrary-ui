// Small value helpers shared across the infer modules; this file imports nothing.

declare const brand: unique symbol;
/**
 * A string that means one thing, so the compiler stops it being passed for another: a column key
 * where a heading belongs. Made by a function that knows it is one, read as a plain string.
 */
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export function isPlainObject(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * The first key of the first row under which every row holds what `holds` accepts: the column a
 * view of rows plays or shows (a playlist's sounds). Undefined unless they're all objects.
 */
export function keyInEveryRow(
	rows: unknown,
	holds: (row: Record<string, unknown>, key: string) => boolean
): string | undefined {
	if (!Array.isArray(rows) || !rows.length) return undefined;
	const first: unknown = rows[0];
	if (!isPlainObject(first)) return undefined;
	return Object.keys(first).find((k) =>
		rows.every((r) => isPlainObject(r) && holds(r, k))
	);
}

export const HTTP_URL = /^https?:\/\/\S+$/i;

/** A BCP 47 language tag as a regex source, `cs`, `pt-BR`, `zh-Hant-TW`: to match with the `i` flag. */
export const LANGUAGE_TAG = '[a-z]{2,3}(?:-[a-z0-9]{2,8})*';

/** `7` → `07`: a date or time part in two digits. */
export const twoDigits = (n: number) => String(n).padStart(2, '0');

/** Text matched literally inside a RegExp. */
export const escapeRegExp = (s: string) =>
	s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What a thrown value says: an Error's message, else the value as text. */
export const messageOf = (e: unknown) =>
	e instanceof Error ? e.message : String(e);

/** Whether text opens with a URL scheme: `https:`, `data:`, `mailto:`. */
export const hasScheme = (s: string) => /^[a-z][a-z0-9+.-]*:/i.test(s);

/**
 * A path to a file beside the data or below it: `clips/a.mp3`, `./img/logo.png`. A URL
 * (`https:`, `data:`), an absolute path, or one climbing out with `..` isn't: the page reads
 * only from the folder the reader opened, and fetches nothing.
 */
export function localPath(s: string): string | undefined {
	const p = s.trim().replace(/^\.\//, '');
	if (
		!p
		|| p.length > 1024
		|| hasScheme(p)
		|| /^[/\\]|(^|\/)\.\.(\/|$)|[\n\\]/.test(p)
	)
		return undefined;
	return p;
}

/** The folder part of a `/`-separated path with its slash: `docs/` for `docs/links.md`, '' for none. */
export const folderPrefix = (path: string) =>
	path.slice(0, path.lastIndexOf('/') + 1);

/**
 * A `/`-separated path's segments, empty and `.` ones dropped, each `..` taking back the one
 * before it. A `..` past the start stays with `keepAbove`, else the path gives undefined.
 */
export function resolvedSegments(
	path: string,
	keepAbove: boolean
): string[] | undefined {
	const out: string[] = [];
	for (const seg of path.split('/')) {
		if (seg === '' || seg === '.') continue;
		if (seg !== '..') out.push(seg);
		else if (out.length && out.at(-1) !== '..') out.pop();
		else if (keepAbove) out.push(seg);
		else return undefined;
	}
	return out;
}

/**
 * A key of our own among the data's (a row-key column, a group's count): it starts with a NUL,
 * which JSON keys practically never do, so it can't collide with a field.
 */
export const internalKey = (name: string) => `\u0000${name}`;
export const isInternalKey = (key: string) => key.startsWith('\u0000');

/** Whether `v` is one of the listed strings, narrowing it to their union. */
export const isOneOf = <T extends string>(
	list: readonly T[],
	v: unknown
): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/** -1, 0 or 1 for a sort, by `<` and `>`: numbers, bigints and strings alike. */
export const order = <T extends number | bigint | string>(a: T, b: T) =>
	Number(a > b) - Number(a < b);

export const isNumeric = (v: unknown): v is number | bigint =>
	typeof v === 'number' || typeof v === 'bigint';

/** A cell with nothing in it: missing, null or the empty string. */
export const isEmpty = (v: unknown): v is undefined | null | '' =>
	v === undefined || v === null || v === '';

export interface Extent {
	min: number;
	max: number;
}

/** Smallest and largest of the numbers, or undefined when there are none. */
export function extent(nums: Iterable<number>): Extent | undefined {
	let min = Infinity;
	let max = -Infinity;
	for (const n of nums) {
		if (n < min) min = n;
		if (n > max) max = n;
	}
	return min <= max ? { min, max } : undefined;
}

/** A sum without float noise: 0.1 + 0.2 is 0.3, not 0.30000000000000004. Integers stay exact. */
export const tidySum = (n: number) =>
	Number.isInteger(n) ? n : Math.round(n * 1e9) / 1e9;

/** A number that isn't NaN or an infinity; a bigint isn't one. */
export const isFiniteNumber = (v: unknown): v is number =>
	typeof v === 'number' && Number.isFinite(v);

/** A number or bigint as a finite number; anything else, NaN and infinities are undefined. */
export function finiteNumber(v: unknown): number | undefined {
	const n = typeof v === 'bigint' ? Number(v) : v;
	return isFiniteNumber(n) ? n : undefined;
}

/** Digits with an optional sign and decimals, as APIs write amounts in strings ("19.99"). */
export const NUMERIC_STRING = /^-?\d+(?:\.\d+)?$/;

/** Text that is plainly a number: not `007`, nor an integer part past 15 digits (an ID). */
export const NUMBER = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/;
/** `true` or `false`, in any case. */
export const BOOLEAN = /^(true|false)$/i;

/**
 * An amount to sum, average or chart: a number, or a string of plain digits, which a cell shows
 * as the number it is (a price written "19.99"). Anything else is undefined.
 */
export function amountOf(v: unknown): number | undefined {
	if (typeof v === 'string')
		return NUMERIC_STRING.test(v.trim()) ? Number(v) : undefined;
	return finiteNumber(v);
}
