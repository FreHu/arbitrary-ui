import { describe, expect, it } from 'vitest';
import {
	binaryImageOf,
	decodeBase64,
	imageOf,
	parseBase64Json,
	parseJwt
} from './encoded';
import { detectShape, summarize } from './shape';
import { formatValue } from './values';

const b64url = (o: unknown) =>
	Buffer.from(JSON.stringify(o)).toString('base64url');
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
		expect(summarize(token)).toBe('JWT');
		expect(summarize(Buffer.from('[1,2]').toString('base64'))).toBe(
			'base64 JSON'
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
		expect(bare.bytes).toBe(Math.floor((png.length * 3) / 4));
	});
	it('ordinary text and other base64 are not images', () => {
		expect(
			imageOf(
				'iVBORw0KGgo but a sentence with spaces in it, long enough to count here'
			)
		).toBeUndefined();
		expect(
			imageOf(Buffer.from('%PDF-1.7 '.repeat(20)).toString('base64'))
		).toBeUndefined();
		// Starts like RIFF but holds URL-safe characters, which atob can't read: not an image.
		expect(imageOf(`UklGR-_${'A'.repeat(80)}`)).toBeUndefined();
	});
	it('reads an image written as its bytes: PostgreSQL hex, or a character per byte', () => {
		const bytes = Buffer.from(png, 'base64');
		for (const s of [`\\x${bytes.toString('hex')}`, bytes.toString('latin1')])
			expect(imageOf(s)).toEqual({
				src: `data:image/png;base64,${png}`,
				format: 'PNG',
				bytes: bytes.length
			});
	});
	it('knows an image decoded as UTF-8 for damaged: its bytes that aren’t text are gone', () => {
		// A database export of a bytea column: every byte ≥ 0x80 not part of valid UTF-8 became U+FFFD.
		const pngText = Buffer.from(png, 'base64').toString('utf8');
		expect(imageOf(pngText)).toBeUndefined();
		expect(binaryImageOf(pngText)).toEqual({ damaged: 'PNG' });
		expect(formatValue('screenshot', pngText)).toMatchObject({
			text: 'PNG image, damaged in export',
			tone: 'bad'
		});
		const jpeg = Buffer.concat([
			Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
			Buffer.from('JFIF\0'),
			Buffer.alloc(80, 0xc8)
		]);
		expect(binaryImageOf(jpeg.toString('utf8'))).toEqual({ damaged: 'JPEG' });
	});
	it('text that merely starts like an image file is text', () => {
		const sentence =
			' is a format from 1989, still around for animations on the web.';
		expect(binaryImageOf(`GIF89a${sentence}`)).toBeUndefined();
		expect(binaryImageOf(`RIFF....WEBP${sentence}`)).toBeUndefined();
		// The PNG signature without its header chunk after it.
		expect(binaryImageOf(`�PNG\r\n\x1a\n${sentence}`)).toBeUndefined();
	});
	it('formats as an image with its format and size', () => {
		const f = formatValue('p', `data:image/png;base64,${png}`);
		expect(f).toMatchObject({
			kind: 'image',
			text: expect.stringMatching(/^PNG · /)
		});
	});
});

describe('encoded strings', () => {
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
		expect(
			parseBase64Json(Buffer.from('{"page":2}').toString('base64'))
		).toEqual({ page: 2 });
		// With a byte-order mark or leading whitespace, as files saved on Windows come.
		const bom = Buffer.from('﻿  [1,2]').toString('base64');
		expect(parseBase64Json(bom)).toEqual([1, 2]);
		expect(parseBase64Json('QhDa1NXh3wh_J_n8dTd7pJJ2')).toBeUndefined();
		expect(parseBase64Json('aGVsbG8gd29ybGQ=')).toBeUndefined();
		expect(decodeBase64('aGVsbG8gd29ybGQ')).toBe('hello world');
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
