import {
	base64Bytes,
	base64DataUri,
	base64Head,
	base64ToBytes
} from './base64';
import { parseJsonString } from '../json';
import { CUT_SHORT, MAX_GUESS_LENGTH } from './cut-json';
import { memoLong } from '../memo';
import { own } from '../record';

const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
const JWT = /^[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{2,}\.[A-Za-z0-9_-]*$/;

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
 * Lists the base64 characters a first byte of `{`, `[`, whitespace or a UTF-8 byte-order mark
 * encodes to: its top six bits (`{` 0x7B → `e`, `[` 0x5B → `W`, space → `I`, tab and line feed →
 * `C`, carriage return → `D`, 0xEF → `7`).
 */
const JSON_START = new Set(['e', 'W', 'I', 'C', 'D', '7']);

/**
 * Decides whether base64 starts with `{` or `[` (after whitespace) once decoded, from its first eight
 * characters. A long base64 file (a PDF, an image) fails here without decoding it all, and a word
 * (most of which are valid base64) fails on its first letter without decoding at all.
 */
function looksLikeJsonStart(s: string): boolean {
	if (!JSON_START.has(s[0])) return false;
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
	return decodedStart(b64)?.replace(/^[\s\uFEFF]+/, '');
});

/** Decodes base64 cut short as far as it goes, as UTF-8 text; undefined where that isn't text. */
export function decodedStart(b64: string): string | undefined {
	const whole = b64.slice(0, b64.length - (b64.length % 4));
	try {
		const text = new TextDecoder()
			.decode(bytesOf(whole))
			// A character the cut split in two.
			.replace(/\uFFFD+$/, '');
		return text.includes('\uFFFD') ? undefined : text;
	} catch {
		return undefined;
	}
}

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
/** Holds how many of a value's first bytes are read to tell an image: Access's OLE header and the file's own. */
const HEAD_BYTES = 384;

/**
 * Finds an image carried in a string: a `data:image/…;base64,` URI, which says its type itself, or a
 * PNG, JPEG, GIF, WebP or BMP file carried some other way (carriedImageOf). Shown with an <img>,
 * where an SVG's scripts don't run.
 */
export function imageOf(s: string): InlineImage | undefined {
	const m = DATA_IMAGE.exec(s);
	if (m) {
		const sub = m[1].toLowerCase();
		const format = own(IMAGE_FORMAT, sub) ?? sub.toUpperCase();
		return {
			src: s,
			format,
			bytes: base64Bytes(s.slice(m[0].length))
		};
	}
	const carried = carriedImageOf(s);
	return carried && 'image' in carried ? carried.image : undefined;
}

/**
 * Lists image files by their first bytes, and what must follow to be sure: the PNG header chunk, a
 * JPEG's JFIF or Exif marker, WebP's name after the RIFF size, the size of a BMP's DIB header.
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
		// RIFF holds WAV audio as well as WebP: bytes 8-11 say which.
		then: [8, /^WEBP/]
	},
	{
		format: 'BMP',
		mime: 'image/bmp',
		bytes: [...'BM'].map(code),
		// The DIB header's size, a little-endian 12, 40, 52, 56, 64, 108 or 124: what tells a bitmap from text.
		// eslint-disable-next-line no-control-regex
		then: [14, /^[\x0c\x28\x34\x38\x40\x6c\x7c]\x00\x00\x00/]
	}
];

type Signature = (typeof BINARY_SIGNATURES)[number];

function code(c: string) {
	return c.charCodeAt(0);
}

const u16 = (b: string, at: number) =>
	b.charCodeAt(at) | (b.charCodeAt(at + 1) << 8);
const u32 = (b: string, at: number) =>
	(u16(b, at) | (u16(b, at + 2) << 16)) >>> 0;

/**
 * Returns where the file starts and ends inside the wrapper Microsoft Access puts around an OLE
 * Object field: a Northwind photo, in its SQL Server and PostgreSQL copies and its OData service.
 * Access's header (`15 1C`, its own length with the object's name and class, `Bitmap Image` and
 * `Paint.Picture`) comes first, then OLE 1.0's (version 0x0501, embedded, then the class, topic and
 * item names, each a length and its bytes, then the file's size), then the file the program saved.
 * Undefined for bytes that don't start so.
 */
function oleFileIn(b: string): { at: number; end: number } | undefined {
	if (b.charCodeAt(0) !== 0x15 || b.charCodeAt(1) !== 0x1c) return undefined;
	let at = u16(b, 2);
	// OLE 1.0, the object embedded (2), not linked to a file elsewhere.
	if (u32(b, at) !== 0x0501 || u32(b, at + 4) !== 2) return undefined;
	at += 8;
	for (let name = 0; name < 3 && at + 4 <= b.length; name++)
		at += 4 + u32(b, at);
	if (at + 4 > b.length) return undefined;
	return { at: at + 4, end: at + 4 + u32(b, at) };
}

/**
 * Finds the image file bytes hold, at their start or inside Access's OLE wrapper: its signature, and
 * where it starts and ends. Undefined unless its first bytes are binary as a file's are.
 */
function imageIn(
	b: string
): { sig: Signature; at: number; end?: number } | undefined {
	const ole = oleFileIn(b);
	const at = ole?.at ?? 0;
	const file = b.slice(at);
	const sig = BINARY_SIGNATURES.find((g) => startsWith(file, g));
	if (!sig || !BINARY_HEAD.test(file.slice(0, 16))) return undefined;
	return {
		sig,
		at,
		end: ole?.end
	};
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

/** Describes how a string carries a file's bytes: its first bytes, and how to read them all. */
interface Carried {
	/** Holds the first bytes, a character each (U+FFFD where UTF-8 decoding lost one). */
	head: string;
	/** Reads every byte, a character each; undefined when they can't be read back. */
	all(): string | undefined;
	/** Marks base64: a file at its start shows from the string as it is, not encoded again. */
	base64?: true;
	/** Marks bytes decoded as UTF-8, every one that wasn't valid UTF-8 gone for good. */
	lost?: true;
}

/**
 * Reads how a string carries bytes, if it does: PostgreSQL's bytea hex (`\x89504e47…`), base64, a
 * character per byte (Latin-1, lossless), or decoded as UTF-8, where every byte that isn't valid
 * UTF-8 became U+FFFD.
 */
function carriedBytes(s: string): Carried | undefined {
	if (s.startsWith('\\x') && PG_HEX.test(s))
		return {
			head: hexToBinary(s.slice(2, 2 + HEAD_BYTES * 2)),
			all: () => hexToBinary(s.slice(2))
		};
	// Whole groups of four characters, so the head decodes without the rest.
	const head = base64Head(
		s,
		Math.min(HEAD_BYTES, Math.floor(s.length / 4) * 3)
	);
	if (head !== undefined)
		return {
			head,
			all: () => {
				try {
					return binaryOf(s);
				} catch {
					return undefined;
				}
			},
			base64: true
		};
	// eslint-disable-next-line no-control-regex
	if (/^[\x00-\xff]*$/.test(s))
		return { head: s.slice(0, HEAD_BYTES), all: () => s };
	if (s.includes(REPLACEMENT))
		return {
			head: s.slice(0, HEAD_BYTES),
			all: () => undefined,
			lost: true
		};
	return undefined;
}

/**
 * Finds the image file a string carries (carriedBytes), at the start of its bytes or inside Access's
 * OLE wrapper (oleFileIn). A copy decoded as UTF-8 is damaged for good, as a PNG's first byte never
 * is valid UTF-8: said, rather than shown as a screen of garbage.
 */
export const carriedImageOf = memoLong(
	(s: string): { image: InlineImage } | { damaged: string } | undefined => {
		if (s.length < 64) return undefined;
		const carried = carriedBytes(s);
		const found = carried && imageIn(carried.head);
		if (!found) return undefined;
		const { sig, at, end } = found;
		if (carried.lost) return { damaged: sig.format };
		if (carried.base64 && at === 0)
			return {
				image: {
					src: `data:${sig.mime};base64,${s}`,
					format: sig.format,
					bytes: base64Bytes(s)
				}
			};
		const all = carried.all();
		return all === undefined
			? undefined
			: { image: binaryImage(all.slice(at, end), sig) };
	}
);

/** Decides whether a string of bytes, or its UTF-8-decoded copy (U+FFFD for bytes ≥ 0x80), starts so. */
function startsWith(s: string, { bytes, then }: Signature): boolean {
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

function binaryImage(binary: string, { mime, format }: Signature): InlineImage {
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

/** Matches what stands before a token where it is copied with its place: an HTTP header's name and scheme, a quote. */
export const TOKEN_LEAD = /^\s*["']?(?:authorization:\s*)?(?:bearer\s+)?["']?/i;

/** Matches how a token's text starts: base64 of `{`. Nearly every other text fails here. */
export const TOKEN_START = new RegExp(`${TOKEN_LEAD.source}e[w-z0-9_-]`, 'i');

/** Takes off what a token was copied with: what stands before it, quotes, and the line breaks of a wrapped one. */
export function bareToken(s: string): string {
	const token = s
		.replace(TOKEN_LEAD, '')
		.trimEnd()
		.replace(/["']{1,2}$/, '');
	// By lines: a pattern for the spaces around a break takes quadratic time on a megabyte of spaces.
	return /[\r\n]/.test(token)
		? token
				.split(/[\r\n]/)
				.map((l) => l.trim())
				.join('')
		: token;
}

/** Reads a token's header: a JSON object that names its algorithm; undefined for any other text. */
export function tokenHeader(part: string): Record<string, unknown> | undefined {
	const header = parseJsonString(decodeBase64(part) ?? '');
	return header
		&& typeof header === 'object'
		&& 'alg' in header
		&& typeof header.alg === 'string'
		? header
		: undefined;
}

/**
 * Parses the header and payload of a JSON Web Token, as it is or behind `Bearer`. The signature is not
 * checked.
 */
export const parseJwt = memoLong((written: string): Jwt | undefined => {
	const dot = written.indexOf('.');
	if (
		dot < 0
		|| dot > MAX_HEADER
		|| written.length > MAX_GUESS_LENGTH
		|| !TOKEN_START.test(written)
	)
		return undefined;
	const s = bareToken(written);
	if (!JWT.test(s)) return undefined;
	const [h, p] = s.split('.');
	const header = tokenHeader(h);
	if (!header) return undefined;
	const text = decodeBase64(p);
	if (text === undefined) return undefined;
	return {
		header,
		payload: parseJsonString(text) ?? text
	};
});
