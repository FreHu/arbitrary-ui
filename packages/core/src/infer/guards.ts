// Holds small value helpers shared across the infer modules; this file imports nothing.

declare const brand: unique symbol;
/**
 * Marks a string as meaning one thing, so the compiler stops it being passed for another: a column key
 * where a heading belongs. Made by a function that knows it is one, read as a plain string.
 */
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export function isPlainObject(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Reads the value at a path of keys and list positions, or undefined: own fields only, so a key the
 * data lacks (`constructor`, `__proto__`) finds nothing instead of what every object inherits.
 */
export function valueAt(
	value: unknown,
	path: readonly (string | number)[]
): unknown {
	let at = value;
	for (const k of path) {
		if (Array.isArray(at)) {
			if (typeof k !== 'number' || !Number.isInteger(k)) return undefined;
			at = at[k];
		} else if (isPlainObject(at) && Object.hasOwn(at, k)) at = at[k];
		else return undefined;
	}
	return at;
}

/** Splits an RFC 6901 pointer in a URI fragment into its segments: `#/paths/~1orders/get` → ['paths', '/orders', 'get']. */
export function pointerSegments(ref: string): string[] | undefined {
	if (!ref.startsWith('#')) return undefined;
	let p = ref.slice(1);
	try {
		p = decodeURIComponent(p);
	} catch {
		// A stray % stays as written.
	}
	if (p === '') return [];
	if (!p.startsWith('/')) return undefined;
	return p
		.slice(1)
		.split('/')
		.map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Writes a path as a JSON Pointer (RFC 6901): `~` as `~0`, `/` as `~1`. */
export const pointerOf = (path: readonly (string | number)[]) =>
	path
		.map((p) => `/${String(p).replace(/~/g, '~0').replace(/\//g, '~1')}`)
		.join('');

/**
 * Follows decoded pointer segments from `root`: a list position or an own key at each step.
 * Undefined where a step finds nothing or meets a value that holds none; else `{ value }`, so a
 * target of undefined stays apart from a miss.
 */
export function valueAtPointer(
	root: unknown,
	segments: readonly string[]
): { value: unknown } | undefined {
	let at = root;
	for (const s of segments) {
		if (Array.isArray(at) && /^\d+$/.test(s)) at = at[Number(s)];
		else if (isPlainObject(at) && Object.hasOwn(at, s)) at = at[s];
		else return undefined;
	}
	return { value: at };
}

/**
 * Finds the first key of the first row under which every row holds what `holds` accepts: the column a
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

/** Holds a BCP 47 language tag as a regex source, `cs`, `pt-BR`, `zh-Hant-TW`: to match with the `i` flag. */
export const LANGUAGE_TAG = '[a-z]{2,3}(?:-[a-z0-9]{2,8})*';

/** Writes a date or time part in two digits: `7` → `07`. */
export const twoDigits = (n: number) => String(n).padStart(2, '0');

/** Escapes text so it matches literally inside a RegExp. */
export const escapeRegExp = (s: string) =>
	s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Returns what a thrown value says: an Error's message, else the value as text. */
export const messageOf = (e: unknown) =>
	e instanceof Error ? e.message : String(e);

/**
 * Says why something failed, for a message that takes the reason into a sentence of its own: what
 * `messageOf` says without the period at its end, which a browser's messages have.
 */
export const reasonOf = (e: unknown) => messageOf(e).trim().replace(/\.+$/, '');

/** Decides whether text opens with a URL scheme: `https:`, `data:`, `mailto:`. */
export const hasScheme = (s: string) => /^[a-z][a-z0-9+.-]*:/i.test(s);

/**
 * Reads a path to a file beside the data or below it: `clips/a.mp3`, `./img/logo.png`. A URL
 * (`https:`, `data:`), an absolute path, or one climbing out with `..` isn't: the page reads
 * only from the folder the reader opened, and fetches nothing. Nor is a pattern of names
 * (`*.mp3`, `src/**`): no file is called that, and Windows allows no `*` in a name.
 */
export function localPath(s: string): string | undefined {
	const p = s.trim().replace(/^\.\//, '');
	if (
		!p
		|| p.length > 1024
		|| hasScheme(p)
		|| /^[/\\]|(^|\/)\.\.(\/|$)|[\n\\*]/.test(p)
	)
		return undefined;
	return p;
}

/** Returns the folder part of a `/`-separated path with its slash: `docs/` for `docs/links.md`, '' for none. */
export const folderPrefix = (path: string) =>
	path.slice(0, path.lastIndexOf('/') + 1);

/**
 * Returns a `/`-separated path's segments, empty and `.` ones dropped, each `..` taking back the one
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
 * Builds a key of our own among the data's (a row-key column, a group's count): it starts with a NUL,
 * which JSON keys practically never do, so it can't collide with a field.
 */
export const internalKey = (name: string) => `\u0000${name}`;

/** Marks "every row" as a path segment when resolving a table column's option. Matches only `*`. */
export const EACH = internalKey('*');

export const isInternalKey = (key: string) => key.startsWith('\u0000');

/** Decides whether `v` is one of the listed strings, narrowing it to their union. */
export const isOneOf = <T extends string>(
	list: readonly T[],
	v: unknown
): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/** Returns -1, 0 or 1 for a sort, by `<` and `>`: numbers, bigints and strings alike. */
export const order = <T extends number | bigint | string>(a: T, b: T) =>
	Number(a > b) - Number(a < b);

export const isNumeric = (v: unknown): v is number | bigint =>
	typeof v === 'number' || typeof v === 'bigint';

/** Decides whether a cell has nothing in it: missing, null or the empty string. */
export const isEmpty = (v: unknown): v is undefined | null | '' =>
	v === undefined || v === null || v === '';

/** Decides whether a value has nothing to show on a line of its own: an empty cell, list or object. */
export const showsNothing = (v: unknown) =>
	isEmpty(v)
	|| (Array.isArray(v) && !v.length)
	|| (isPlainObject(v) && !Object.keys(v).length);

export interface Extent {
	min: number;
	max: number;
}

/** Finds the smallest and largest of the numbers, or returns undefined when there are none. */
export function extent(nums: Iterable<number>): Extent | undefined {
	let min = Infinity;
	let max = -Infinity;
	for (const n of nums) {
		if (n < min) min = n;
		if (n > max) max = n;
	}
	return min <= max ? { min, max } : undefined;
}

/** Finds the smallest and largest of the numbers, or 0 and 0 when there are none. */
export const extentOrZero = (nums: Iterable<number>): Extent =>
	extent(nums) ?? { min: 0, max: 0 };

/** Decides whether a value is a number that isn't NaN or an infinity; a bigint isn't one. */
export const isFiniteNumber = (v: unknown): v is number =>
	typeof v === 'number' && Number.isFinite(v);

/** Turns a number or bigint into a finite number; anything else, NaN and infinities give undefined. */
export function finiteNumber(v: unknown): number | undefined {
	const n = typeof v === 'bigint' ? Number(v) : v;
	return isFiniteNumber(n) ? n : undefined;
}

/**
 * Matches digits with an optional sign and decimals, as APIs write amounts in strings ("19.99"). At most
 * 300 digits on either side: more could pass a double's range and read as Infinity or 0.
 */
export const NUMERIC_STRING = /^-?\d{1,300}(?:\.\d{1,300})?$/;

/**
 * Matches text that is plainly a number: not `007`, nor an integer part past 15 digits (an ID), nor more
 * than 300 decimals (as NUMERIC_STRING). For formats that don't say what is a number (CSV, XML,
 * logfmt), where a long run of digits is an ID. Narrower than NUMBER_TEXT.
 */
export const NUMBER = /^-?(0|[1-9]\d{0,14})(\.\d{1,300})?$/;

/**
 * Matches a number written as text in a place that holds one (a venue's price, DynamoDB's `"N"`), as
 * JSON writes numbers: an optional minus, digits, decimals and an exponent, leading zeros allowed.
 * No spaces, `+`, hex or words, which `Number()` would take (`" 12 "`, `"0x1F"`, `"Infinity"`).
 */
export const NUMBER_TEXT = /^-?\d{1,300}(?:\.\d{1,300})?(?:[eE][-+]?\d{1,5})?$/;

const INTEGER_TEXT = /^-?\d+$/;

/**
 * Reads a number written as text in a place that holds one (see NUMBER_TEXT). An integer reads
 * exactly, as a bigint past 2^53; anything else as the nearest number. Returns undefined for text
 * that isn't a number, or one past a double's range (`"1e400"`).
 */
export function numberOfText(s: string): number | bigint | undefined {
	if (!NUMBER_TEXT.test(s)) return undefined;
	const n = Number(s);
	if (INTEGER_TEXT.test(s)) return Number.isSafeInteger(n) ? n : BigInt(s);
	return Number.isFinite(n) ? n : undefined;
}
/** Matches `true` or `false`, in any case. */
export const BOOLEAN = /^(true|false)$/i;

/**
 * Reads an amount to sum, average or chart: a number, or a string of plain digits, which a cell shows
 * as the number it is (a price written "19.99"). Anything else is undefined.
 */
export function amountOf(v: unknown): number | undefined {
	if (typeof v === 'string')
		return NUMERIC_STRING.test(v.trim()) ? Number(v) : undefined;
	return finiteNumber(v);
}
