import { memoLong } from './memo';
import {
	anyWritten,
	keepsSpellings,
	losesDigits,
	rememberSpelling,
	rememberWritten,
	sourceAt,
	spellingAt,
	writtenAt
} from './values/written-digits';

const INT_SOURCE = /^-?\d+$/;
/** Matches how JSONC starts: an object, a list, or a comment before one. */
const JSONC_START = /^\s*[[{/]/;

const isDigit = (c: number) => c >= 48 && c <= 57;

const DOT = 46;

/** Counts the digits in a row from `at` on, by `step` (1 forward, -1 back). */
function digitsFrom(s: string, at: number, step: 1 | -1): number {
	let n = 0;
	for (
		let i = at;
		i >= 0 && i < s.length && isDigit(s.charCodeAt(i));
		i += step
	)
		n++;
	return n;
}

/** Counts the digits an integer needs to pass 2^53: 16. */
const LONG_INTEGER = 16;
/**
 * Counts the digits a decimal needs to hold more than a double: a double prints back in 17 significant
 * digits at most, `0.` and all 18, so 19. The floats programs write (`48.14816778934571`, what
 * Math.random() gives) stay under it, and their files are read without the reviver.
 */
const LONG_DECIMAL = 19;

/**
 * Decides whether the text holds an integer of 16 digits or more, or a decimal of 19 digits or more
 * (LONG_DECIMAL), so it could hold an integer beyond 2^53 or a decimal with more digits than a double.
 * Such a number covers a position that's a multiple of 16: only those are looked at, and the number
 * around a digit or point there measured. A fifth of the time a regular expression takes (20 MB: 5 ms
 * against 25).
 */
export function hasLongNumber(s: string): boolean {
	for (let i = 15; i < s.length; i += 16) {
		const c = s.charCodeAt(i);
		if (c === DOT) {
			if (digitsFrom(s, i - 1, -1) + digitsFrom(s, i + 1, 1) >= LONG_DECIMAL)
				return true;
			continue;
		}
		if (!isDigit(c)) continue;
		const back = digitsFrom(s, i, -1);
		const ahead = digitsFrom(s, i + 1, 1);
		// The point before or after this run, and the digits past it.
		const before = i - back;
		const after = i + 1 + ahead;
		const left =
			s.charCodeAt(before) === DOT ? digitsFrom(s, before - 1, -1) : 0;
		const right = s.charCodeAt(after) === DOT ? digitsFrom(s, after + 1, 1) : 0;
		const fraction = Math.max(left, right);
		if (
			fraction === 0
			&& s.charCodeAt(before) !== DOT
			&& s.charCodeAt(after) !== DOT
		) {
			if (back + ahead >= LONG_INTEGER) return true;
		} else if (back + ahead + fraction >= LONG_DECIMAL) return true;
	}
	return false;
}

/** Matches an exponent of three digits or more: the only way short of a long digit run to leave a double's range. */
const BIG_EXPONENT = /\d[eE][+-]?\d{3}/;

/**
 * Keeps a number as written where a double can't hold it: an integer beyond 2^53 as a BigInt, exact;
 * one past a double's range (`1e400`, `1e-400`), which parses to Infinity or 0, as its text, so it
 * shows as written rather than as a number it isn't; a decimal with more digits than a double holds
 * as the double, its digits remembered beside it (written-digits.ts). `this` is the object holding it.
 */
function keepAsWritten(
	this: object,
	key: string,
	value: unknown,
	context?: { source?: string }
): unknown {
	const source = context?.source;
	if (typeof value !== 'number' || !source) return value;
	if (!Number.isSafeInteger(value) && INT_SOURCE.test(source))
		return BigInt(source);
	const lost =
		!Number.isFinite(value)
		|| (value === 0 && /[1-9]/.test(source.split(/[eE]/)[0]));
	if (lost) return source;
	// Cheap tests first: a short number, or one that prints back as written, keeps every digit.
	if (
		source.length > 18
		&& String(value) !== source
		&& losesDigits(source, value)
	)
		rememberWritten(this, key, source);
	return value;
}

/** Keeps a number as keepAsWritten does, and remembers how it is spelled. */
function keepSpelled(
	this: object,
	key: string,
	value: unknown,
	context?: { source?: string }
): unknown {
	const kept = keepAsWritten.call(this, key, value, context);
	if (typeof value === 'number' && context?.source)
		rememberSpelling(this, key, context.source, kept);
	return kept;
}

/**
 * Parses JSON as parseJson does, but refuses comments and trailing commas: for text others read as
 * plain JSON. The reviver runs only where the text could hold a number a double can't (keepAsWritten).
 */
export function parseStrictJson(text: string): unknown {
	if (keepsSpellings())
		return JSON.parse(text, keepSpelled as Parameters<typeof JSON.parse>[1]);
	return hasLongNumber(text) || BIG_EXPONENT.test(text)
		? JSON.parse(text, keepAsWritten as Parameters<typeof JSON.parse>[1])
		: JSON.parse(text);
}

const isSpace = (c: string) =>
	c === ' ' || c === '\n' || c === '\r' || c === '\t';

/**
 * Turns JSONC into JSON: comments and trailing commas outside strings become spaces, line breaks
 * stay, so error positions still point at the same place. An unclosed block comment is
 * left for JSON.parse to reject.
 */
export function stripJsonc(text: string): string {
	const blanks: [number, number][] = [];
	let comma = -1;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (c === '"') {
			comma = -1;
			for (i++; i < text.length && text[i] !== '"'; i++)
				if (text[i] === '\\') i++;
		} else if (c === '/' && text[i + 1] === '/') {
			const end = text.indexOf('\n', i);
			const e = end < 0 ? text.length : end;
			blanks.push([i, e]);
			i = e - 1;
		} else if (c === '/' && text[i + 1] === '*') {
			const end = text.indexOf('*/', i + 2);
			if (end < 0) break;
			blanks.push([i, end + 2]);
			i = end + 1;
		} else if (c === ',') comma = i;
		else if ((c === '}' || c === ']') && comma >= 0) {
			blanks.push([comma, comma + 1]);
			comma = -1;
		} else if (!isSpace(c)) comma = -1;
	}
	if (!blanks.length) return text;
	blanks.sort((a, b) => a[0] - b[0]);
	let out = '';
	let from = 0;
	for (const [start, end] of blanks) {
		out +=
			text.slice(from, start) + text.slice(start, end).replace(/[^\n\r]/g, ' ');
		from = end;
	}
	return out + text.slice(from);
}

/**
 * Parses like JSON.parse, but keeps integers beyond 2^53 exact as BigInt and numbers past a double's range
 * as written (keepAsWritten), and reads JSONC. The reviver costs ~2-3x, so it only runs when the text
 * could hold such a number.
 * Plain JSON goes straight through; comments are only looked for once parsing fails.
 */
export function parseJson(text: string): unknown {
	try {
		return parseStrictJson(text);
	} catch (e) {
		// Not even JSONC (a CSV, a log): no need to scan it all for comments to find that out.
		if (!JSONC_START.test(text)) throw e;
		const stripped = stripJsonc(text);
		if (stripped === text) throw e;
		return parseStrictJson(stripped);
	}
}

const rawJSON = (JSON as unknown as { rawJSON?: (s: string) => unknown })
	.rawJSON;
/** Turns a BigInt into a bare number where the engine can write one (JSON.rawJSON), else into its digits as a string. */
const bigintJson = (v: bigint) =>
	rawJSON ? rawJSON(v.toString()) : v.toString();

/**
 * Writes BigInt as a bare number, and a number whose written digits a double lost (written-digits.ts)
 * as written, where the engine can write raw JSON. `this` is the object holding the value.
 */
function asWrittenJson(this: unknown, key: string, v: unknown): unknown {
	if (typeof v === 'bigint') return bigintJson(v);
	if (typeof v === 'number' && rawJSON) {
		const written = writtenAt(this, key);
		if (written !== undefined) return rawJSON(written);
	}
	return v;
}

/** Matches a number as JSON may spell it. */
export const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * Writes a number as its file spells it (spellingAt), for `stringify`: `1.50`, and `1e400`, which is
 * held as text. One JSON can't spell keeps its decimals (`1 004,40` is `1004.40`), else it is the same number
 * as JavaScript writes it (`0x1F`).
 */
export function asSpelledJson(this: unknown, key: string, v: unknown): unknown {
	const spelled = rawJSON && spellingAt(this, key);
	if (spelled === undefined) return v;
	if (JSON_NUMBER.test(spelled)) return rawJSON!(spelled);
	const decimals = typeof v === 'number' && withDecimalsOf(v, spelled);
	if (decimals) return rawJSON!(decimals);
	// TOML's and YAML's infinity: JSON has none, and would write null.
	return typeof v === 'number' && !Number.isFinite(v) ? spelled : v;
}

/**
 * Writes a copy of a file, for `stringify`: what the file's locale read is written as the text it is there, and a number
 * as asSpelledJson does. A plain number of a format that has none (XML, CSV) is a number.
 */
export function asInFile(this: unknown, key: string, v: unknown): unknown {
	const from = sourceAt(this, key);
	if (!from) return asSpelledJson.call(this, key, v);
	const { text, typed } = from;
	if (typed || typeof v !== 'number' || !JSON_NUMBER.test(text)) return text;
	return Number(text) === v && rawJSON ? rawJSON(text) : text;
}

/**
 * Writes `n` with as many decimals as `text`, a number in a locale's spelling. Undefined where its last
 * separator groups digits (`1,234`): the digits then differ.
 */
function withDecimalsOf(n: number, text: string): string | undefined {
	const decimals = /[.,](\d{1,20})$/.exec(text)?.[1].length;
	if (!decimals) return undefined;
	const out = n.toFixed(decimals);
	const digits = (s: string) => s.replace(/\D/g, '');
	return digits(out) === digits(text) ? out : undefined;
}

/** Turns a value on its way into JSON, as JSON.stringify's replacer does; `this` is the object holding it. */
export type JsonReplacer = (
	this: unknown,
	key: string,
	value: unknown
) => unknown;

/**
 * Stringifies like JSON.stringify, but writes BigInt as a bare number instead of throwing, and a number
 * with more digits written than a double holds as written. `replacer` turns each value first, as
 * JSON.stringify's does. Use it in place of JSON.stringify everywhere: a value read from a file may
 * hold a BigInt, and lint holds the rest of the code to it.
 */
export function stringify(
	value: unknown,
	space?: number | string,
	replacer?: JsonReplacer
): string {
	// Without the written digits first: it's faster, and a replacer overflows the stack on deep
	// nesting. Plain JSON.stringify throws a TypeError only when it meets a BigInt; written digits are
	// looked for only once a file has had some.
	if (!anyWritten())
		try {
			// eslint-disable-next-line no-restricted-properties -- the one place it runs, BigInt caught below
			return JSON.stringify(value, replacer, space);
		} catch (e) {
			if (!(e instanceof TypeError)) throw e;
		}
	const then = (inner: JsonReplacer): JsonReplacer =>
		replacer
			? function (this: unknown, k, v) {
					return inner.call(this, k, replacer.call(this, k, v));
				}
			: inner;
	try {
		// eslint-disable-next-line no-restricted-properties -- see above
		return JSON.stringify(value, then(asWrittenJson), space);
	} catch (e) {
		// Too deep for the replacer: the digits a double holds, still never a thrown BigInt.
		if (!(e instanceof RangeError)) throw e;
		// eslint-disable-next-line no-restricted-properties -- see above
		return JSON.stringify(
			value,
			then((_k, v) => (typeof v === 'bigint' ? bigintJson(v) : v)),
			space
		);
	}
}

/**
 * Writes JSON with every array or object that fits in `width` on one line, the rest one item per line.
 * Deeply nested arrays stay readable instead of running to thousands of lines.
 */
export function compactJson(
	value: unknown,
	width = 80,
	indent = '  ',
	depth = 0
): string {
	const flat = stringify(value) ?? 'null';
	// Past a couple hundred levels the rest goes on one line; recursing on would overflow the stack.
	if (
		flat.length <= width
		|| value === null
		|| typeof value !== 'object'
		|| depth > 200
	)
		return flat;
	// Big documents: the per-level flat check costs a pass per depth, so indent plainly instead.
	if (flat.length > 1_000_000) return stringify(value, 1);
	const inner = (v: unknown) =>
		compactJson(v, width - indent.length, indent, depth + 1).replace(
			/\n/g,
			`\n${indent}`
		);
	const [open, close, items] = Array.isArray(value)
		? ['[', ']', value.map(inner)]
		: [
				'{',
				'}',
				Object.entries(value).map(([k, v]) => `${stringify(k)}: ${inner(v)}`)
			];
	return `${open}\n${items.map((i) => indent + i).join(',\n')}\n${close}`;
}

/**
 * Reads a JSON string literal, its quotes included, or returns undefined where JSON refuses it: an
 * escape it doesn't know (`\q`, Go's `\x00`) or a raw control character. Callers that matched the
 * literal with a looser regex decide what such text means instead of throwing.
 */
export function jsonString(quoted: string): string | undefined {
	try {
		const v: unknown = JSON.parse(quoted);
		return typeof v === 'string' ? v : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Returns the parsed value if `s` is a JSON object or array encoded as a string; a new value each call,
 * so the caller may change it.
 */
export function parseJsonStringFresh(s: string): unknown {
	const t = s.trim();
	if (t.length < 2) return undefined;
	const first = t[0];
	const last = t[t.length - 1];
	if (!((first === '{' && last === '}') || (first === '[' && last === ']')))
		return undefined;
	try {
		const v = parseStrictJson(t);
		return typeof v === 'object' && v !== null ? v : undefined;
	} catch {
		return undefined;
	}
}

const parseJsonStringOnce = memoLong(parseJsonStringFresh);

/**
 * Remembers `parseJsonStringFresh` for long strings: callers of the same string share one
 * value and must not change it. Read anew where spellings are kept, which the shared value may lack.
 */
export const parseJsonString = (s: string): unknown =>
	keepsSpellings() ? parseJsonStringFresh(s) : parseJsonStringOnce(s);
