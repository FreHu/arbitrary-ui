// Reads a text that is a JSON Web Token and nothing else as its header and payload. A token inside other
// data stays a string there, decoded where it shows (values.ts).
import { parseJwt } from './encoded';
import { isPlainObject } from '../guards';
import type { TextRange } from '../locate';

/** Holds what the page says of a token beside its data. Its signature is never checked. */
export interface Token {
	/** Says what stands behind its contents: a signature nobody checked, or none at all (`alg: none`). */
	kind: 'signed' | 'unsigned';
	/** Holds when it expires (`exp`), in ms; null where it names no expiry, unset where it can't be told. */
	expires?: number | null;
	/** Holds when it starts to count (`nbf`), in ms. */
	starts?: number;
}

export interface TokenRead {
	value: { header: Record<string, unknown>; payload: unknown };
	token: Token;
}

/** Matches how a token's text starts, for a large text to fail on without more work. */
const START = /^\s*"?[A-Za-z0-9_-]{4,2000}\./;

/** Holds the last second a time claim is read for: a larger number is likely in ms, which the standard doesn't allow. */
const LAST_SECOND = 1e11;

/** Reads a time claim, seconds since 1970 (RFC 7519's NumericDate), in ms. */
const momentOf = (claim: unknown): number | undefined =>
	typeof claim === 'number' && Math.abs(claim) < LAST_SECOND
		? claim * 1000
		: undefined;

/** Reads a text that is a token alone, in JSON's quotes or bare; undefined for any other text. */
export function readToken(text: string): TokenRead | undefined {
	if (!START.test(text)) return undefined;
	const jwt = parseJwt(text.trim().replace(/^"(.*)"$/, '$1'));
	if (!jwt) return undefined;
	const { header, payload } = jwt;
	const claims = isPlainObject(payload) ? payload : {};
	const token: Token = {
		kind: String(header.alg).toLowerCase() === 'none' ? 'unsigned' : 'signed',
		expires: claims.exp === undefined ? null : momentOf(claims.exp),
		starts: momentOf(claims.nbf)
	};
	return { value: { header, payload }, token };
}

/** Lists a token's parts in the order its text has them, by their names in what it reads as. */
const PARTS = ['header', 'payload'] as const;

/** Finds where the text of a token holds its header and its payload. */
function partRanges(text: string): TextRange[] {
	const start = /[A-Za-z0-9_-]+\./.exec(text)?.index ?? 0;
	const dot = text.indexOf('.', start);
	const end = text.indexOf('.', dot + 1);
	return [
		{ start, end: dot },
		{ start: dot + 1, end: end < 0 ? text.trimEnd().length : end }
	];
}

/** Finds the part of the token's text that holds the value at `path`: a claim has no place of its own. */
export function locateToken(
	text: string,
	path: readonly (string | number)[]
): TextRange | undefined {
	return partRanges(text)[PARTS.findIndex((p) => p === path[0])];
}

/** Finds the path of the part at `offset`: none in the signature. */
export function tokenPathAt(text: string, offset: number): string[] {
	const i = partRanges(text).findIndex(
		(r) => offset >= r.start && offset <= r.end
	);
	return i < 0 ? [] : [PARTS[i]];
}
