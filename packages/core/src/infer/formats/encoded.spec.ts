import { describe, expect, it } from 'vitest';
import { t } from '../../i18n/language.svelte';
import {
	bytes,
	fromBase64,
	toBase64,
	toBase64Url,
	toHex,
	u16le,
	u32le
} from '../binary-testing';
import {
	carriedImageOf,
	decodeBase64,
	imageOf,
	parseBase64Json,
	cutShortBase64Json,
	parseJwt
} from './encoded';
import { detectShape, summarize } from '../shape';
import { formatValue } from '../values';

const utf8 = (s: string) => new TextEncoder().encode(s);
const b64url = (o: unknown) => toBase64Url(utf8(JSON.stringify(o)));
const token = [
	b64url({
		alg: 'RS256',
		typ: 'JWT',
		kid: 'k1'
	}),
	b64url({
		sub: 'u1',
		name: 'Žofie',
		exp: 1792192000,
		iat: 1792191700,
		scope: 'openid'
	}),
	'c2lnbmF0dXJl'
].join('.');

describe('compact cells', () => {
	it('numbers are one inline value at any length', () => {
		expect(detectShape([6])).toEqual({ kind: 'numbers' });
		expect(detectShape(Array.from({ length: 400 }, (_, i) => i)).kind).toBe(
			'numbers'
		);
	});
	it('tokens summarize by what they are, not their text', () => {
		expect(summarize(token)).toBe(t('value.encodedJwt'));
		expect(summarize(toBase64(utf8('[1,2]')))).toBe(
			t('value.encodedBase64Json')
		);
	});
});

describe('inline images', () => {
	const png =
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
	it('reads a data URI and bare base64 by their first bytes', () => {
		expect(imageOf(`data:image/png;base64,${png}`)).toMatchObject({
			format: 'PNG'
		});
		expect(
			imageOf(`data:image/svg+xml;charset=utf-8;base64,PHN2Zz4=`)?.format
		).toBe('SVG');
		const bare = imageOf(png)!;
		expect(bare.src).toBe(`data:image/png;base64,${png}`);
		expect(bare.bytes).toBe(fromBase64(png).length);
	});
	it('ordinary text and other base64 are not images', () => {
		expect(
			imageOf(
				'iVBORw0KGgo but a sentence with spaces in it, long enough to count here'
			)
		).toBeUndefined();
		expect(imageOf(toBase64(utf8('%PDF-1.7 '.repeat(20))))).toBeUndefined();
		// Starts like RIFF but holds URL-safe characters, which atob can't read: not an image.
		expect(imageOf(`UklGR-_${'A'.repeat(80)}`)).toBeUndefined();
	});
	it('reads an image written as its bytes: PostgreSQL hex, or a character per byte', () => {
		const bytes = fromBase64(png);
		for (const s of [`\\x${toHex(bytes)}`, String.fromCharCode(...bytes)])
			expect(imageOf(s)).toEqual({
				src: `data:image/png;base64,${png}`,
				format: 'PNG',
				bytes: bytes.length
			});
	});
	it('knows an image decoded as UTF-8 for damaged: its bytes that aren’t text are gone', () => {
		// A database export of a bytea column: every byte ≥ 0x80 not part of valid UTF-8 became U+FFFD.
		const pngText = new TextDecoder().decode(fromBase64(png));
		expect(imageOf(pngText)).toBeUndefined();
		expect(carriedImageOf(pngText)).toEqual({ damaged: 'PNG' });
		expect(formatValue('screenshot', pngText)).toMatchObject({
			text: t('value.damagedImage', { format: 'PNG' }),
			tone: 'bad'
		});
		const jpeg = new Uint8Array([
			...[0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10],
			...utf8('JFIF\0'),
			...new Uint8Array(80).fill(0xc8)
		]);
		expect(carriedImageOf(new TextDecoder().decode(jpeg))).toEqual({
			damaged: 'JPEG'
		});
	});
	it('text that merely starts like an image file is text', () => {
		const sentence =
			' is a format from 1989, still around for animations on the web.';
		expect(carriedImageOf(`GIF89a${sentence}`)).toBeUndefined();
		expect(carriedImageOf(`RIFF....WEBP${sentence}`)).toBeUndefined();
		// The PNG signature without its header chunk after it.
		expect(carriedImageOf(`�PNG\r\n\x1a\n${sentence}`)).toBeUndefined();
	});
	it('formats as an image with its format and size', () => {
		const f = formatValue('p', `data:image/png;base64,${png}`);
		expect(f).toMatchObject({
			kind: 'image',
			text: expect.stringMatching(/^PNG · /)
		});
	});
});

describe('bitmaps, and images in an Access OLE Object field', () => {
	const text = (s: string) => [...bytes(s)];
	// A 1×1 24-bit BMP: file header, a 40-byte DIB header, one pixel padded to four bytes.
	const bmp = Uint8Array.from([
		...text('BM'),
		...u32le(58),
		...u32le(0),
		...u32le(54),
		...u32le(40),
		...u32le(1),
		...u32le(1),
		...u16le(1),
		...u16le(24),
		...new Array(24).fill(0),
		...[0x20, 0x40, 0x80, 0]
	]);
	/** Wraps a file as Access stores an image: its OLE header, OLE 1.0's, the file, then bytes past it. */
	const inAccessOle = (file: Uint8Array) => {
		const names = [...text('Bitmap Image\0'), ...text('Paint.Picture\0')];
		return Uint8Array.from([
			...[0x15, 0x1c],
			...u16le(20 + names.length),
			...u32le(2),
			...u16le(13),
			...u16le(14),
			...u16le(20),
			...u16le(33),
			...u32le(0xffffffff),
			...names,
			...u32le(0x0501),
			...u32le(2),
			...u32le(7),
			...text('PBrush\0'),
			...u32le(0),
			...u32le(0),
			...u32le(file.length),
			...file,
			...[1, 2, 3, 4]
		]);
	};
	const shown = {
		src: `data:image/bmp;base64,${toBase64(bmp)}`,
		format: 'BMP',
		bytes: bmp.length
	};

	it('reads a BMP as base64, by its signature and its DIB header', () => {
		expect(imageOf(toBase64(bmp))).toEqual(shown);
		expect(
			imageOf(
				toBase64(utf8(`BM${' is a bitmap, said in a sentence.'.repeat(3)}`))
			)
		).toBeUndefined();
	});
	it('takes the image out of the wrapper Access puts around it, as base64, PostgreSQL hex or bytes', () => {
		const ole = inAccessOle(bmp);
		expect(imageOf(toBase64(ole))).toEqual(shown);
		expect(imageOf(`\\x${toHex(ole)}`)).toEqual(shown);
		expect(imageOf(String.fromCharCode(...ole))).toEqual(shown);
		expect(formatValue('Photo', toBase64(ole))).toMatchObject({
			kind: 'image',
			text: expect.stringMatching(/^BMP · /)
		});
	});
	it('a wrapper holding something other than an image stays as it was', () => {
		const document = utf8(`%PDF-1.7 ${'a page of a document '.repeat(8)}`);
		expect(imageOf(toBase64(inAccessOle(document)))).toBeUndefined();
	});
});

describe('encoded strings', () => {
	it('decodes a JWT behind Bearer, as a header field holds it', () => {
		for (const s of [`Bearer ${token}`, `bearer ${token}`])
			expect(parseJwt(s)?.payload).toMatchObject({ sub: 'u1' });
		expect(parseJwt(`Bearer of ${token}`)).toBeUndefined();
	});

	it('decodes a JWT header and payload, UTF-8 included', () => {
		const jwt = parseJwt(token)!;
		expect(jwt.header.alg).toBe('RS256');
		expect(jwt.payload).toMatchObject({ sub: 'u1', name: 'Žofie' });
	});
	it('a dotted string whose header has no alg is not a token', () => {
		expect(
			parseJwt(`${b64url({ a: 1 })}.${b64url({ b: 2 })}.x`)
		).toBeUndefined();
		expect(parseJwt('www.example.com')).toBeUndefined();
	});
	it('base64 counts only when it decodes to JSON', () => {
		expect(parseBase64Json(toBase64(utf8('{"page":2}')))).toEqual({ page: 2 });
		// With a byte-order mark or leading whitespace, as files saved on Windows come.
		const bom = toBase64(utf8('﻿  [1,2]'));
		expect(parseBase64Json(bom)).toEqual([1, 2]);
		for (const space of [' ', '\t', '\n', '\r\n', '\f'])
			expect(parseBase64Json(toBase64(utf8(`${space}{"a":1}`)))).toEqual({
				a: 1
			});
		expect(parseBase64Json('QhDa1NXh3wh_J_n8dTd7pJJ2')).toBeUndefined();
		expect(parseBase64Json('aGVsbG8gd29ybGQ=')).toBeUndefined();
		expect(decodeBase64('aGVsbG8gd29ybGQ')).toBe('hello world');
	});
	it('base64 wrapped into lines, as databases and the base64 command write it, still counts', () => {
		const facts = [
			{
				at: '2026-10-20T11:33:42Z',
				fact: 'Order #131453 (2026.10.08.) totals 127,400 Ft, is to be paid cash on delivery, and includes two backordered mini spruce trees.'
			}
		];
		const flat = toBase64(utf8(JSON.stringify(facts)));
		// PostgreSQL's encode() and MySQL's TO_BASE64(): 76 a line; GNU base64 ends with one more.
		const wrapped = flat.match(/.{1,76}/g)!.join('\n');
		expect(parseBase64Json(wrapped)).toEqual(facts);
		expect(parseBase64Json(`${wrapped}\n`)).toEqual(facts);
		// OpenSSL: 64 a line; Windows line ends.
		expect(parseBase64Json(flat.match(/.{1,64}/g)!.join('\r\n'))).toEqual(
			facts
		);
		expect(formatValue('b', wrapped)).toMatchObject({
			kind: 'json',
			encoded: { as: 'base64' }
		});
		// Cut short by the tool that wrote the file, its line breaks drawn as ⏎ in a table cell.
		const cut = `${wrapped.slice(0, 200).replaceAll('\n', '⏎')}…`;
		expect(parseBase64Json(cut)).toBeUndefined();
		expect(cutShortBase64Json(cut)).toMatch(
			/^\[\{"at":"2026-10-20T11:33:42Z",/
		);
		// Shown as the JSON it starts, closed up, the value the cut fell in named.
		expect(formatValue('b', cut)).toMatchObject({
			kind: 'json',
			text: cut,
			parsed: [{ at: '2026-10-20T11:33:42Z', fact: expect.any(String) }],
			encoded: {
				as: 'cut',
				base64: true,
				at: [0, 'fact']
			}
		});
		// An ellipsis after the whole of it: nothing is missing.
		const short = toBase64(utf8('{"ClientId": 275, "CountryId": 23}'));
		expect(formatValue('b', `${short}…`)).toMatchObject({
			kind: 'json',
			parsed: { ClientId: 275, CountryId: 23 },
			encoded: { as: 'base64' }
		});
		// Too little of it to close up: the start as text, with a warning.
		const stub = `${toBase64(utf8('[{"note":"just a few words')).slice(0, 32)}…`;
		expect(formatValue('b', stub)).toMatchObject({
			kind: 'plain',
			warning: t('value.base64CutShort')
		});
		// Not without the ellipsis, nor when the start isn't JSON: most IDs decode too.
		expect(cutShortBase64Json(wrapped.slice(0, 200))).toBeUndefined();
		expect(
			cutShortBase64Json(`${toBase64(utf8('order-1234567890 and on'))}…`)
		).toBeUndefined();
		// Prose with line breaks isn't base64.
		expect(parseBase64Json('Hello\nworld and more')).toBeUndefined();
	});
	it('formats a token as its payload, with exp as a date', () => {
		const f = formatValue('access_token', token);
		expect(f).toMatchObject({ kind: 'json', encoded: { as: 'jwt' } });
		expect(
			formatValue('exp', 1792192000, undefined, {
				timeZone: 'UTC',
				locale: 'en-GB'
			})
		).toMatchObject({
			kind: 'date'
		});
	});
});
