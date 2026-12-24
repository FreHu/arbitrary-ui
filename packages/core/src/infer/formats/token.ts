// Reads a text that is a JSON Web Token and nothing else as its header and payload. A token inside other
// data stays a string there, decoded where it shows (values.ts).
import { parseJsonString } from '../json';
import { isPlainObject } from '../guards';
import type { TextRange } from '../locate';
import { MAX_GUESS_LENGTH, repairCutJson } from './cut-json';
import {
	bareToken,
	decodeBase64,
	decodedStart,
	TOKEN_LEAD,
	TOKEN_START,
	tokenHeader
} from './encoded';

/** Holds what the page says of a token beside its data. Its signature is never checked. */
export interface Token {
	/**
	 * Says what stands behind its contents: a signature nobody checked, none at all (`alg: none`), or that
	 * they are encrypted, so that only its header reads.
	 */
	kind: 'signed' | 'unsigned' | 'encrypted';
	/** Holds when it expires (`exp`), in ms; null where it names no expiry, unset where it can't be told. */
	expires?: number | null;
	/** Holds when it starts to count (`nbf`), in ms. */
	starts?: number;
	/** Marks a token whose text stops partway through its payload. */
	cut?: true;
}

export interface TokenRead {
	value: { header: Record<string, unknown>; payload?: unknown };
	token: Token;
}

/** Matches a token's parts, its line breaks taken out: two where it is cut or has no signature, five encrypted. */
const PARTS_OF = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*){1,4}$/;

/** Matches the mark of a cut at the end of a text. */
const ELLIPSIS = /(?:…|\.{3})$/;

/** Holds the last second a time claim is read for: a larger number is likely in ms, which the standard doesn't allow. */
const LAST_SECOND = 1e11;

/** Reads a time claim, seconds since 1970 (RFC 7519's NumericDate), in ms. */
const momentOf = (claim: unknown): number | undefined =>
	typeof claim === 'number' && Math.abs(claim) < LAST_SECOND
		? claim * 1000
		: undefined;

/** Reads a payload as JSON, else as the text it holds; one that stops partway as far as it goes. */
function readPayload(
	part: string,
	whole: boolean
): { payload?: unknown; cut?: true; cutIn?: string | number } {
	const text = decodeBase64(part);
	const payload = text === undefined ? undefined : parseJsonString(text);
	if (payload !== undefined) return { payload };
	if (whole) return text === undefined ? {} : { payload: text };
	// What decodes whole is cut nowhere; else up to the last whole group of base64.
	const repaired = repairCutJson(text ?? decodedStart(part) ?? '');
	return repaired
		? { payload: repaired.value, cut: true, cutIn: repaired.cutAt?.[0] }
		: { cut: true };
}

/**
 * Reads a text that is a token alone, as it is copied: bare, in quotes, behind `Bearer`, wrapped over
 * lines, or cut short in its payload. Undefined for any other text.
 */
export function readToken(text: string): TokenRead | undefined {
	if (text.length > MAX_GUESS_LENGTH || !TOKEN_START.test(text))
		return undefined;
	const bare = bareToken(text.trimEnd().replace(ELLIPSIS, ''));
	if (!PARTS_OF.test(bare)) return undefined;
	const [head, body, ...rest] = bare.split('.');
	const header = tokenHeader(head);
	if (!header) return undefined;
	// Only an encrypted token names how its contents are (RFC 7516).
	if ('enc' in header)
		return { value: { header }, token: { kind: 'encrypted' } };
	if (rest.length > 1) return undefined;
	const { payload, cut, cutIn } = readPayload(body, rest.length === 1);
	if (payload === undefined && !cut) return undefined;
	const claims = isPlainObject(payload) ? payload : {};
	const time = (claim: string) =>
		cutIn === claim ? undefined : momentOf(claims[claim]);
	return {
		value: { header, ...(payload !== undefined && { payload }) },
		token: {
			kind: String(header.alg).toLowerCase() === 'none' ? 'unsigned' : 'signed',
			expires: claims.exp === undefined && !cut ? null : time('exp'),
			starts: time('nbf'),
			...(cut && { cut })
		}
	};
}

/** Lists a token's parts in the order its text has them, by their names in what it reads as. */
const PARTS = ['header', 'payload'] as const;

/** Finds where the text of a token holds its header and its payload. */
function partRanges(text: string): TextRange[] {
	const start = TOKEN_LEAD.exec(text)?.[0].length ?? 0;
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
