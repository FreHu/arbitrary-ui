// Saves an edited text in the encoding its file has. A character that encoding lacks is written with
// the format's own escape where it stands in a place that takes one (`\u0159`, `&#x159;`); anywhere
// else the reader decides. Bytes outside the edit stay as they were.
import { Lexer } from 'yaml';
import { changedRange } from './changed-range';
import { decodeAs, type Decoded } from './text-in';
import { encodeAs, type Encoded } from './encode';
import { parseResponse } from '../infer/wire';

/** Names the formats with an escape for any character. */
export type EscapeFormat = 'json' | 'yaml' | 'toml' | 'xml' | 'html';

/** Holds a part of a text: from one offset up to another. */
export interface Span {
	from: number;
	to: number;
}

export type Fit =
	/** Holds the text as the encoding can write it, and each character written another way. */
	| {
			text: string;
			written: { char: string; as: string }[];
			missing?: undefined;
			at?: undefined;
	  }
	/** Names a character the encoding lacks, where the format has no escape, and its place. */
	| { text?: undefined; written?: undefined; missing: string; at: number };

const hex = (n: number, width = 0) => n.toString(16).padStart(width, '0');
const jsonEscape = (c: string) =>
	[...Array(c.length).keys()]
		.map((i) => `\\u${hex(c.charCodeAt(i), 4)}`)
		.join('');
/** Writes a character as YAML and TOML do: `\u` for four digits, `\U` for eight. */
const longEscape = (c: string) => {
	const cp = c.codePointAt(0)!;
	return cp > 0xffff ? `\\U${hex(cp, 8)}` : `\\u${hex(cp, 4)}`;
};
const entity = (c: string) => `&#x${hex(c.codePointAt(0)!)};`;
const ESCAPES: Record<EscapeFormat, (char: string) => string> = {
	json: jsonEscape,
	yaml: longEscape,
	toml: longEscape,
	xml: entity,
	html: entity
};

const JSON_PARTS = /"[^"\\]*(?:\\[\s\S][^"\\]*)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
const TOML_PARTS =
	/#[^\n]*|"""[^"\\]*(?:(?:\\[\s\S]|"(?!""))[^"\\]*)*"""|'''[\s\S]*?'''|"[^"\\\n]*(?:\\.[^"\\\n]*)*"|'[^'\n]*'/g;
const MARKUP =
	/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/?[^\s>/!?][^\s>/]*(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
/** Matches HTML's elements whose text is no markup: an entity in it stays as written. */
const RAW_HTML = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

/** Lists the texts in double quotes among what `parts` matches: comments and other quotes are matched to be left out. */
const quoted = (text: string, parts: RegExp): Span[] =>
	[...text.matchAll(parts)].flatMap((m) =>
		m[0].startsWith('"') ? [{ from: m.index, to: m.index + m[0].length }] : []
	);

function yamlQuoted(text: string): Span[] {
	const out: Span[] = [];
	let at = 0;
	let scalar = false;
	for (const token of new Lexer().lex(text)) {
		// The lexer's own marks: a document's start, an error in a flow, a plain or block text next.
		if (token === '\x02' || token === '\x18' || token === '\x1f') {
			scalar = token === '\x1f';
			continue;
		}
		if (!scalar && token.startsWith('"'))
			out.push({ from: at, to: at + token.length });
		scalar = false;
		at += token.length;
	}
	return out;
}

/** Lists the texts between tags, and the attributes' values. */
function markupTexts(text: string, html: boolean): Span[] {
	const out: Span[] = [];
	let at = 0;
	const raw = html
		? [...text.matchAll(RAW_HTML)].map((m) => ({
				from: m.index,
				to: m.index + m[0].length
			}))
		: [];
	for (const m of text.matchAll(MARKUP)) {
		out.push({ from: at, to: m.index });
		at = m.index + m[0].length;
		if (/^<[!?]/.test(m[0])) continue;
		for (const value of m[0].matchAll(/=\s*("[^"]*"|'[^']*')/g)) {
			const from = m.index + value.index;
			out.push({ from, to: from + value[0].length });
		}
	}
	out.push({ from: at, to: text.length });
	return out.filter((s) => !raw.some((r) => s.from >= r.from && s.to <= r.to));
}

function escapablePlaces(text: string, format: EscapeFormat): Span[] {
	switch (format) {
		case 'json':
			return quoted(text, JSON_PARTS);
		case 'toml':
			return quoted(text, TOML_PARTS);
		case 'yaml':
			return yamlQuoted(text);
		case 'xml':
		case 'html':
			return markupTexts(text, format === 'html');
	}
}

/** Says what a file is saved in: an encoding by its name, or a test for the characters it holds. */
export type Holds = string | ((char: string) => boolean);

/** Lists the characters of `text` within `span` the encoding has no bytes for, with their places. */
function unfit(text: string, encoding: Holds, span: Span) {
	if (typeof encoding === 'string' && encoding.startsWith('utf-')) return [];
	const holds =
		typeof encoding === 'string'
			? (char: string) => !!encodeAs(char, { encoding, by: 'chosen' }).bytes
			: encoding;
	const known = new Map<string, boolean>();
	const out: { char: string; at: number }[] = [];
	let at = span.from;
	for (const char of text.slice(span.from, span.to)) {
		let fits = known.get(char);
		if (fits === undefined) {
			fits = holds(char);
			known.set(char, fits);
		}
		if (!fits) out.push({ char, at });
		at += char.length;
	}
	return out;
}

/**
 * Writes the characters `encoding` lacks with the escape of `format`, or names the first one that stands
 * where the format has none (a comment, a CSV, a name). With `edited`, looks at that part alone.
 */
export function escapeUnfit(
	text: string,
	encoding: Holds,
	format: EscapeFormat | undefined,
	edited: Span = { from: 0, to: text.length }
): Fit {
	const found = unfit(text, encoding, edited);
	if (!found.length) return { text, written: [] };
	const places = format ? escapablePlaces(text, format) : [];
	const written = new Map<string, string>();
	let out = '';
	let kept = 0;
	let place = 0;
	for (const { char, at } of found) {
		while (place < places.length && places[place].to <= at) place++;
		if (!format || !(places[place]?.from <= at)) return { missing: char, at };
		const as = ESCAPES[format](char);
		written.set(char, as);
		out += text.slice(kept, at) + as;
		kept = at + char.length;
	}
	return {
		text: out + text.slice(kept),
		written: [...written].map(([char, as]) => ({ char, as }))
	};
}

/** Says which format a file's text is saved in: by its name, else as the app reads it; undefined where none has an escape. */
export function saveFormat(
	name: string,
	text: string
): EscapeFormat | 'csv' | undefined {
	if (/\.(?:html?|xhtml)$/i.test(name)) return 'html';
	try {
		const read = parseResponse(text, name);
		if (read.csv) return 'csv';
		if (read.yaml) return 'yaml';
		if (read.toml) return 'toml';
		if (read.xml) return 'xml';
		if (read.log) return read.log === 'json' ? 'json' : undefined;
		if (read.markdown) return undefined;
		// Text read as nothing but text is a string too, and no JSON.
		return typeof read.value === 'string' && !text.trimStart().startsWith('"')
			? undefined
			: 'json';
	} catch {
		// Saved half written: its strings are JSON's all the same.
		return /^\s*[[{]/.test(text) ? 'json' : undefined;
	}
}

/** Gives a format's escapes, of the ones a file is saved in: a CSV has none. */
export const escapesOf = (
	format: EscapeFormat | 'csv' | undefined
): EscapeFormat | undefined => (format === 'csv' ? undefined : format);

export type Saved =
	| {
			bytes: Uint8Array<ArrayBuffer>;
			/** Holds the file as it is once written: its text may say a character with an escape. */
			decoded: Decoded;
			/** Lists the characters written another way, as their encoding lacks them. */
			written: { char: string; as: string }[];
			missing?: undefined;
	  }
	/** Nothing to write: `encoding` lacks `missing`, at offset `at`, and the format has no escape there. */
	| { bytes?: undefined; missing: string; at: number; encoding: string };

/**
 * Turns an edited text into the bytes to save it as: in the file's own encoding, a character it lacks
 * written with the format's escape. Where that can't be, nothing is written unless `utf8` says the
 * reader chose UTF-8 for the file.
 */
export function encodeForSave(
	text: string,
	file: { name: string; decoded: Decoded; bytes: Uint8Array },
	{ utf8 = false, edited }: { utf8?: boolean; edited?: Span } = {}
): Saved {
	const { decoded: was, bytes } = file;
	const plain = encodeEdit(text, was, bytes);
	if (plain.bytes)
		return { bytes: plain.bytes, decoded: { ...was, text }, written: [] };
	const format = saveFormat(file.name, text);
	const fit = escapeUnfit(text, was.encoding, escapesOf(format), edited);
	if (fit.text !== undefined) {
		const escaped = encodeEdit(fit.text, was, bytes);
		if (escaped.bytes)
			return {
				bytes: escaped.bytes,
				decoded: { ...was, text: fit.text },
				written: fit.written
			};
	}
	if (utf8) {
		const { bytes: all, ...decoded } = asUtf8(text, format);
		return { bytes: all, decoded, written: [] };
	}
	return {
		missing: fit.missing ?? plain.missing,
		at: fit.at ?? 0,
		encoding: was.encoding
	};
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
	a.length === b.length && a.every((x, i) => x === b[i]);

/** Counts the bytes the first `chars` characters were read from. */
function bytesOfStart(
	bytes: Uint8Array,
	encoding: string,
	chars: number
): number {
	const CHUNK = 1 << 16;
	const decoder = new TextDecoder(encoding);
	let read = 0;
	let at = 0;
	// By chunks while they end before the place, then byte by byte.
	for (;;) {
		const ahead = new TextDecoder(encoding);
		if (at + CHUNK > bytes.length) break;
		const n = ahead.decode(bytes.subarray(0, at + CHUNK), { stream: true });
		if (n.length > chars) break;
		read = n.length;
		at += CHUNK;
	}
	decoder.decode(bytes.subarray(0, at), { stream: true });
	while (read < chars && at < bytes.length)
		read += decoder.decode(bytes.subarray(at, ++at), { stream: true }).length;
	return at;
}

/**
 * Encodes an edited text as its file is. Where the file's bytes aren't what its text encodes to (two
 * sequences read as one character, bytes that read as nothing), those outside the edit are kept.
 */
export function encodeEdit(
	text: string,
	was: Pick<Decoded, 'text' | 'encoding' | 'by'>,
	bytes: Uint8Array
): Encoded {
	const whole = encodeAs(text, was);
	if (!whole.bytes) return whole;
	const again = encodeAs(was.text, was);
	if (again.bytes && sameBytes(again.bytes, bytes)) return whole;
	const { start, endWas, endNow } = changedRange(was.text, text);
	const middle = encodeAs(text.slice(start, endNow), {
		encoding: was.encoding,
		by: 'chosen'
	});
	if (!middle.bytes) return whole;
	const head = bytes.subarray(0, bytesOfStart(bytes, was.encoding, start));
	const tail = bytes.subarray(bytesOfStart(bytes, was.encoding, endWas));
	const joined = new Uint8Array(
		head.length + middle.bytes.length + tail.length
	);
	joined.set(head);
	joined.set(middle.bytes, head.length);
	joined.set(tail, head.length + middle.bytes.length);
	// Only what reads as the text asked for is written.
	return decodeAs(joined, was.encoding) === text ? { bytes: joined } : whole;
}

/**
 * Encodes a text as UTF-8, for a file that leaves its encoding: a CSV with the byte-order mark Excel tells
 * UTF-8 by, and XML or HTML that states its encoding stating this one.
 */
export function asUtf8(
	text: string,
	format: EscapeFormat | 'csv' | undefined
): Decoded & { bytes: Uint8Array<ArrayBuffer> } {
	const by = format === 'csv' ? 'bom' : 'utf-8';
	let said = text;
	if (format === 'xml')
		said = text.replace(
			/^(\s*<\?xml\b[^>]*?\bencoding\s*=\s*)(["'])[^"']*\2/,
			'$1$2UTF-8$2'
		);
	if (format === 'html')
		said = text.replace(
			/(<meta\b[^>]*?\bcharset\s*=\s*["']?)[^"'\s/>;]+/i,
			'$1UTF-8'
		);
	const { bytes } = encodeAs(said, { encoding: 'utf-8', by });
	return { text: said, encoding: 'utf-8', by, bytes: bytes! };
}
