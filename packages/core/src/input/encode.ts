import { UTF8_BOM } from './bom';
import type { Decoded } from './text-in';

/** Holds text as bytes, or the first character the encoding has no bytes for. */
export type Encoded =
	| { bytes: Uint8Array<ArrayBuffer>; missing?: undefined }
	| { bytes?: undefined; missing: string };

const MULTI_BYTE = new Set([
	'shift_jis',
	'euc-jp',
	'euc-kr',
	'gbk',
	'gb18030',
	'big5'
]);

const range = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Lists every sequence taking one byte from each range in turn. */
const product = (...ranges: number[][]): number[][] =>
	ranges.reduce<number[][]>(
		(acc, r) => acc.flatMap((s) => r.map((b) => [...s, b])),
		[[]]
	);

/**
 * Lists the lead bytes in the order their characters are taken, first one wins where several byte
 * sequences read as the same character: as the WHATWG encoders choose, Shift_JIS's NEC-selected
 * IBM rows (0xED, 0xEE) after the IBM ones, Big5's HKSCS rows (below 0xA1) after Big5's own.
 */
function leads(encoding: string): number[] {
	const all = range(0x81, 0xfe);
	if (encoding === 'shift_jis')
		return [...all.filter((b) => b !== 0xed && b !== 0xee), 0xed, 0xee];
	if (encoding === 'big5') return [...range(0xa1, 0xfe), ...range(0x81, 0xa0)];
	return all;
}

/**
 * Decodes every byte sequence of the encoding's shapes at once: each followed by a line feed,
 * which no lead or trail byte is, so a sequence that doesn't decode can't eat the next one.
 */
function decodeAll(encoding: string, sequences: number[][]): string[] {
	const buf = new Uint8Array(sequences.reduce((n, s) => n + s.length + 1, 0));
	let at = 0;
	for (const s of sequences) {
		buf.set(s, at);
		at += s.length;
		buf[at++] = 0x0a;
	}
	return new TextDecoder(encoding).decode(buf).split('\n');
}

/** Holds what a decoder reads bytes it can't decode as. */
const REPLACEMENT = String.fromCodePoint(0xfffd);

const tables = new Map<string, Map<string, number[]>>();

/** Maps each character the encoding decodes to what it was read from, by inverting the browser's decoder. */
function table(encoding: string): Map<string, number[]> {
	const known = tables.get(encoding);
	if (known) return known;
	const high = range(0xa1, 0xfe);
	const digit = range(0x30, 0x39);
	const sequences = [
		range(0, 0xff)
			// GB18030 writes € as 0xA2E3; 0x80 is GBK's.
			.filter((b) => b !== 0x0a && !(encoding === 'gb18030' && b === 0x80))
			.map((b) => [b]),
		MULTI_BYTE.has(encoding) ? product(leads(encoding), range(0x40, 0xfe)) : [],
		// EUC-JP's JIS X 0212, after a 0x8F.
		encoding === 'euc-jp' ? product([0x8f], high, high) : [],
		// GB18030's four-byte sequences for the rest of the BMP.
		encoding === 'gb18030'
			? product(range(0x81, 0x84), digit, range(0x81, 0xfe), digit)
			: []
	].flat();
	const found = new Map([['\n', [0x0a]]]);
	const decoded = decodeAll(encoding, sequences);
	sequences.forEach((s, i) => {
		const c = decoded[i];
		if (c !== REPLACEMENT && [...c].length === 1 && !found.has(c))
			found.set(c, s);
	});
	tables.set(encoding, found);
	return found;
}

/** GB18030 reaches beyond the BMP by arithmetic rather than a table. */
function gb18030Supplementary(cp: number): number[] {
	let p = cp - 0x10000 + 189000;
	const a = Math.floor(p / 12600);
	p %= 12600;
	const b = Math.floor(p / 1260);
	p %= 1260;
	return [0x81 + a, 0x30 + b, 0x81 + Math.floor(p / 10), 0x30 + (p % 10)];
}

const ESC_ASCII = [0x1b, 0x28, 0x42];
const ESC_JIS0208 = [0x1b, 0x24, 0x42];

/** Encodes ISO-2022-JP: ASCII, and JIS X 0208 (EUC-JP's two-byte rows less 0x80) between escapes. */
function iso2022jp(text: string): Encoded {
	const euc = table('euc-jp');
	const out: number[] = [];
	let jis = false;
	for (const c of text) {
		const cp = c.codePointAt(0)!;
		if (cp < 0x80 && cp !== 0x0e && cp !== 0x0f && cp !== 0x1b) {
			if (jis) out.push(...ESC_ASCII);
			jis = false;
			out.push(cp);
			continue;
		}
		const s = euc.get(c);
		if (s?.length !== 2 || s[0] < 0xa1 || s[1] < 0xa1) return { missing: c };
		if (!jis) out.push(...ESC_JIS0208);
		jis = true;
		out.push(s[0] - 0x80, s[1] - 0x80);
	}
	if (jis) out.push(...ESC_ASCII);
	return { bytes: Uint8Array.from(out) };
}

function utf16(text: string, bigEndian: boolean, bom: boolean): Encoded {
	const at = bom ? 2 : 0;
	const bytes = new Uint8Array(at + text.length * 2);
	const view = new DataView(bytes.buffer);
	if (bom) view.setUint16(0, 0xfeff, !bigEndian);
	for (let i = 0; i < text.length; i++)
		view.setUint16(at + i * 2, text.charCodeAt(i), !bigEndian);
	return { bytes };
}

/**
 * Writes text as the bytes of the encoding it was read as, with the byte-order mark it had. Browsers
 * only encode UTF-8, so the other encodings write what their decoders read: a file saved
 * unchanged keeps its bytes.
 */
export function encodeAs(
	text: string,
	{ encoding, by }: Pick<Decoded, 'encoding' | 'by'>
): Encoded {
	const bom = by === 'bom';
	if (encoding === 'utf-8') {
		const body = new TextEncoder().encode(text);
		if (!bom) return { bytes: body };
		const bytes = new Uint8Array(UTF8_BOM.length + body.length);
		bytes.set(UTF8_BOM);
		bytes.set(body, UTF8_BOM.length);
		return { bytes };
	}
	if (encoding === 'utf-16le' || encoding === 'utf-16be')
		return utf16(text, encoding === 'utf-16be', bom);
	if (encoding === 'iso-2022-jp') return iso2022jp(text);
	const t = table(encoding);
	const out: number[] = [];
	for (const c of text) {
		const s =
			t.get(c)
			?? (encoding === 'gb18030' && c.codePointAt(0)! >= 0x10000
				? gb18030Supplementary(c.codePointAt(0)!)
				: undefined);
		if (!s) return { missing: c };
		out.push(...s);
	}
	return { bytes: Uint8Array.from(out) };
}
