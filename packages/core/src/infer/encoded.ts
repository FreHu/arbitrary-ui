import {
	base64Bytes,
	base64DataUri,
	base64Head,
	base64ToBytes
} from './base64';
import { parseJsonString } from './json';
import { CUT_SHORT, MAX_GUESS_LENGTH } from './cut-json';
import { memoLong } from './memo';
import { own } from './record';

const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
const JWT = /^[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*$/;

const standard = (s: string) => s.replace(/-/g, '+').replace(/_/g, '/');

/** Runs `atob` on standard or URL-safe base64, giving one character per byte. Throws where atob does. */
const binaryOf = (s: string): string => atob(standard(s));

const bytesOf = (s: string): Uint8Array => base64ToBytes(standard(s));

/** Decodes standard or URL-safe base64, padded or not, as UTF-8 text. */
export function decodeBase64(s: string): string | undefined {
	const bare = s.replace(/=+$/, '');
	if (bare.length % 4 === 1) return undefined;
	try {
		const padded = bare.padEnd(
			bare.length + ((4 - (bare.length % 4)) % 4),
			'='
		);
		return new TextDecoder('utf-8', { fatal: true }).decode(bytesOf(padded));
	} catch {
		return undefined;
	}
}

/**
 * Decides whether base64 starts with `{` or `[` (after whitespace) once decoded, from its first eight
 * characters. A long base64 file (a PDF, an image) fails here without decoding it all.
 */
function looksLikeJsonStart(s: string): boolean {
	try {
		const head = binaryOf(s.slice(0, 8));
		// atob gives bytes: a UTF-8 byte-order mark arrives as EF BB BF.
		const first = head.replace(/^[\s\xEF\xBB\xBF]+/, '')[0];
		return first === '{' || first === '[';
	} catch {
		return false;
	}
}

/** Parses a JSON object or array encoded as base64; plain text is left alone, since most IDs decode too. */
export const parseBase64Json = memoLong((written: string): unknown => {
	// Wrapped every 76 characters (or 64) by PostgreSQL's and MySQL's encoders, GNU base64 and
	// OpenSSL: RFC 2045 has decoders ignore the line breaks.
	const s = written.includes('\n') ? written.replace(/\r?\n/g, '') : written;
	if (s.length < 8 || s.length > MAX_GUESS_LENGTH || !BASE64.test(s))
		return undefined;
	if (!looksLikeJsonStart(s)) return undefined;
	const text = decodeBase64(s);
	return text === undefined ? undefined : parseJsonString(text);
});

/** Matches line breaks, and the marks tools draw for them where a line can't break (a table cell). */
const LINE_BREAKS = /[\r\n⏎↵␤]+/g;

/**
 * Returns the start of the JSON that base64 cut short by a tool holds (a cell clipped to its first
 * 200 characters and an `…`), or undefined. Only a start that opens a JSON object or array
 * counts: most IDs decode too.
 */
export const cutShortBase64Json = memoLong((s: string): string | undefined => {
	if (s.length > MAX_GUESS_LENGTH || !CUT_SHORT.test(s)) return undefined;
	const b64 = s.replace(CUT_SHORT, '').replace(LINE_BREAKS, '');
	if (b64.length < 16 || !BASE64.test(b64) || !looksLikeJsonStart(b64))
		return undefined;
	const whole = b64.slice(0, b64.length - (b64.length % 4));
	try {
		const text = new TextDecoder()
			.decode(bytesOf(whole))
			// A character the cut split in two.
			.replace(/\uFFFD+$/, '')
			.replace(/^[\s\uFEFF]+/, '');
		return text.includes('\uFFFD') ? undefined : text;
	} catch {
		return undefined;
	}
});

export interface InlineImage {
	/** Holds something an <img> can show: the data URI itself, or one built for bare base64. */
	src: string;
	/** Names the format: "PNG", "JPEG", "SVG"… */
	format: string;
	/** Gives the decoded size in bytes, from the base64 length. */
	bytes: number;
}

const DATA_IMAGE = base64DataUri('image');
/** Maps subtypes whose name isn't the format's: `svg+xml` is SVG, `jpg` is JPEG. */
const IMAGE_FORMAT: Record<string, string> = { 'svg+xml': 'SVG', jpg: 'JPEG' };
/** Lists how each format's first bytes read in base64. */
const MAGIC: [prefix: string, mime: string, format: string][] = [
	['iVBORw0KGgo', 'image/png', 'PNG'],
	['/9j/', 'image/jpeg', 'JPEG'],
	['R0lGOD', 'image/gif', 'GIF'],
	['UklGR', 'image/webp', 'WEBP']
];

/**
 * Finds an image carried in a string: a `data:image/…;base64,` URI, or bare base64 that starts the
 * way PNG, JPEG, GIF or WebP files do. Shown with an <img>, where an SVG's scripts don't run.
 */
export function imageOf(s: string): InlineImage | undefined {
	const m = DATA_IMAGE.exec(s);
	if (m) {
		const sub = m[1].toLowerCase();
		const format = own(IMAGE_FORMAT, sub) ?? sub.toUpperCase();
		return {
			src: s,
			format,
			bytes: base64Bytes(s.length - m[0].length)
		};
	}
	if (s.length < 64) return undefined;
	const binary = binaryImageOf(s);
	if (binary && 'image' in binary) return binary.image;
	for (const [prefix, mime, format] of MAGIC)
		if (
			s.startsWith(prefix)
			&& BASE64.test(s.slice(0, 256))
			// RIFF holds WAV audio as well as WebP: bytes 8-11 say which.
			&& (format !== 'WEBP' || base64Head(s, 12)?.slice(8, 12) === 'WEBP')
		)
			return {
				src: `data:${mime};base64,${s}`,
				format,
				bytes: base64Bytes(s.length)
			};
}

/**
 * Lists image files by their first bytes, and what must follow to be sure: the PNG header chunk, a
 * JPEG's JFIF or Exif marker, WebP's name after the RIFF size.
 */
const BINARY_SIGNATURES: {
	format: string;
	mime: string;
	bytes: number[];
	then?: [at: number, text: RegExp];
}[] = [
	{
		format: 'PNG',
		mime: 'image/png',
		bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
		then: [12, /^IHDR/]
	},
	{
		format: 'JPEG',
		mime: 'image/jpeg',
		bytes: [0xff, 0xd8, 0xff],
		then: [6, /^(JFIF|Exif)\0/]
	},
	{
		format: 'GIF',
		mime: 'image/gif',
		bytes: [...'GIF8'].map(code)
	},
	{
		format: 'WEBP',
		mime: 'image/webp',
		bytes: [...'RIFF'].map(code),
		then: [8, /^WEBP/]
	}
];

function code(c: string) {
	return c.charCodeAt(0);
}

const REPLACEMENT = '�';
/**
 * A file's first bytes hold a control character or a high byte (a PNG's \x1A, a GIF's size):
 * text that merely starts with "GIF89a" or "RIFF" doesn't.
 */
// eslint-disable-next-line no-control-regex
const BINARY_HEAD = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\xff�]/;
/** Matches PostgreSQL's bytea as text: `\x` and two hex digits a byte. */
const PG_HEX = /^\\x(?:[0-9a-f]{2})+$/i;

/**
 * Finds an image file that reached the string as its bytes rather than as base64: PostgreSQL's hex
 * form (`\x89504e47…`), a character per byte (Latin-1, lossless, so it shows), or decoded as
 * UTF-8, where every byte that isn't valid UTF-8 became U+FFFD. A PNG's first byte never is, so
 * that copy is damaged for good: said, rather than shown as a screen of garbage.
 */
export const binaryImageOf = memoLong(
	(s: string): { image: InlineImage } | { damaged: string } | undefined => {
		if (s.length < 64) return undefined;
		const hex = s.startsWith('\\x') && PG_HEX.test(s);
		const bytes = hex ? hexToBinary(s.slice(2, 2 + 64)) : s;
		const sig = BINARY_SIGNATURES.find((g) => startsWith(bytes, g));
		if (!sig || !BINARY_HEAD.test(bytes.slice(0, 16))) return undefined;
		if (hex) return { image: binaryImage(hexToBinary(s.slice(2)), sig) };
		if (s.includes(REPLACEMENT)) return { damaged: sig.format };
		// eslint-disable-next-line no-control-regex
		return /^[\x00-\xff]*$/.test(s)
			? { image: binaryImage(s, sig) }
			: undefined;
	}
);

/** Decides whether a string of bytes, or its UTF-8-decoded copy (U+FFFD for bytes ≥ 0x80), starts so. */
function startsWith(
	s: string,
	{ bytes, then }: (typeof BINARY_SIGNATURES)[number]
): boolean {
	const head = bytes.every((b, i) => {
		const c = s.charCodeAt(i);
		return c === b || (b >= 0x80 && c === 0xfffd);
	});
	return head && (!then || then[1].test(s.slice(then[0], then[0] + 8)));
}

function hexToBinary(hex: string): string {
	let out = '';
	for (let i = 0; i + 1 < hex.length; i += 2)
		out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
	return out;
}

function binaryImage(
	binary: string,
	{ mime, format }: (typeof BINARY_SIGNATURES)[number]
): InlineImage {
	return {
		src: `data:${mime};base64,${btoa(binary)}`,
		format,
		bytes: binary.length
	};
}

export interface Jwt {
	header: Record<string, unknown>;
	payload: unknown;
}

/** A token's header is a few fields; a longer first part isn't one. */
const MAX_HEADER = 2000;

/** Parses the header and payload of a JSON Web Token. The signature is not checked. */
export const parseJwt = memoLong((s: string): Jwt | undefined => {
	const dot = s.indexOf('.');
	if (
		dot < 0
		|| dot > MAX_HEADER
		|| s.length > MAX_GUESS_LENGTH
		|| !JWT.test(s)
	)
		return undefined;
	const [h, p] = s.split('.');
	const header = parseJsonString(decodeBase64(h) ?? '');
	if (!header || typeof header !== 'object' || !('alg' in header))
		return undefined;
	const text = decodeBase64(p);
	if (text === undefined) return undefined;
	return {
		header,
		payload: parseJsonString(text) ?? text
	};
});
