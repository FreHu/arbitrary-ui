import { memoLong } from './memo';

type Reviver = (
	key: string,
	value: unknown,
	context?: { source?: string }
) => unknown;

const INT_SOURCE = /^-?\d+$/;
/** Matches how JSONC starts: an object, a list, or a comment before one. */
const JSONC_START = /^\s*[[{/]/;

const isDigit = (c: number) => c >= 48 && c <= 57;

/**
 * Decides whether the text holds 16 digits in a row, so it could hold an integer beyond 2^53. Such a
 * run covers a position that's a multiple of 16: only those are looked at, and the run around
 * a digit there measured. A fifth of the time /\d{16,}/ takes (201 MB: 41 ms against 199).
 */
export function hasLongDigitRun(s: string): boolean {
	for (let i = 15; i < s.length; i += 16) {
		if (!isDigit(s.charCodeAt(i))) continue;
		let start = i;
		while (start > 0 && isDigit(s.charCodeAt(start - 1))) start--;
		let end = i + 1;
		while (end < s.length && isDigit(s.charCodeAt(end))) end++;
		if (end - start >= 16) return true;
	}
	return false;
}

/** Matches an exponent of three digits or more: the only way short of a long digit run to leave a double's range. */
const BIG_EXPONENT = /\d[eE][+-]?\d{3}/;

/**
 * Keeps a number as written where a double can't hold it: an integer beyond 2^53 as a BigInt, exact;
 * one past a double's range (`1e400`, `1e-400`), which parses to Infinity or 0, as its text, so it
 * shows as written rather than as a number it isn't.
 */
const keepAsWritten: Reviver = (_key, value, context) => {
	const source = context?.source;
	if (typeof value !== 'number' || !source) return value;
	if (!Number.isSafeInteger(value) && INT_SOURCE.test(source))
		return BigInt(source);
	const lost =
		!Number.isFinite(value)
		|| (value === 0 && /[1-9]/.test(source.split(/[eE]/)[0]));
	return lost ? source : value;
};

/** Parses JSON, with the reviver only where the text could hold a number a double can't (keepAsWritten). */
const plainParse = (text: string): unknown =>
	hasLongDigitRun(text) || BIG_EXPONENT.test(text)
		? JSON.parse(text, keepAsWritten as Parameters<typeof JSON.parse>[1])
		: JSON.parse(text);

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
		return plainParse(text);
	} catch (e) {
		// Not even JSONC (a CSV, a log): no need to scan it all for comments to find that out.
		if (!JSONC_START.test(text)) throw e;
		const stripped = stripJsonc(text);
		if (stripped === text) throw e;
		return plainParse(stripped);
	}
}

const rawJSON = (JSON as unknown as { rawJSON?: (s: string) => unknown })
	.rawJSON;
/** Turns a BigInt into a bare number where the engine can write one (JSON.rawJSON), else into its digits as a string. */
const bigintJson = (v: bigint) =>
	rawJSON ? rawJSON(v.toString()) : v.toString();

/** Stringifies like JSON.stringify, but writes BigInt as a bare number instead of throwing. */
export function stringify(value: unknown, space?: number | string): string {
	// Without a replacer first: it's faster, and a replacer overflows the stack on deep nesting.
	// Plain JSON.stringify throws a TypeError only when it meets a BigInt.
	try {
		return JSON.stringify(value, null, space);
	} catch (e) {
		if (!(e instanceof TypeError)) throw e;
	}
	return JSON.stringify(
		value,
		(_k, v) => (typeof v === 'bigint' ? bigintJson(v) : v),
		space
	);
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
				Object.entries(value).map(
					([k, v]) => `${JSON.stringify(k)}: ${inner(v)}`
				)
			];
	return `${open}\n${items.map((i) => indent + i).join(',\n')}\n${close}`;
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
		const v = JSON.parse(t);
		return typeof v === 'object' && v !== null ? v : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Remembers `parseJsonStringFresh` for long strings: callers of the same string share one
 * value and must not change it.
 */
export const parseJsonString = memoLong(parseJsonStringFresh);
