import { describe, expect, it } from 'vitest';
import { parseHints } from './hints';
import { hasLongNumber, parseJson, stripJsonc } from './json';

/**
 * Tells, the slow way, whether `s` holds an integer of 16 digits or more, or a decimal of 19 digits or
 * more around one point.
 */
const longNumber = (s: string) =>
	(s.match(/[\d.]+/g) ?? []).some((run) => {
		const parts = run.split('.').map((p) => p.length);
		if (parts.length === 1) return parts[0] >= 16;
		return parts.some((p, i) => i + 1 < parts.length && p + parts[i + 1] >= 19);
	});

describe('hasLongNumber', () => {
	it('answers as reading every number would: runs of 15 to 32 digits, a point anywhere among them, at every offset', () => {
		const cases = ['', '1', '123456789012345', '1234567890123456', '1.2.3.4.5'];
		for (let off = 0; off < 40; off++)
			for (const len of [15, 16, 17, 18, 19, 20, 31, 32])
				for (let point = 0; point <= len; point += 3) {
					const digits = '1'.repeat(len);
					const number = point
						? `${digits.slice(0, point)}.${digits.slice(point)}`
						: digits;
					cases.push(`${'x'.repeat(off)}${number}${'y'.repeat(off % 5)}`);
				}
		for (const s of cases)
			expect(hasLongNumber(s), JSON.stringify(s)).toBe(longNumber(s));
	});

	it('keeps an integer beyond 2^53 exact wherever it sits', () => {
		for (const pad of ['', ' ', 'x'.repeat(7), 'x'.repeat(15)])
			expect(parseJson(`{"p": "${pad}", "n": 9007199254740993}`)).toEqual({
				p: pad,
				n: 9007199254740993n
			});
	});
});

describe('JSONC', () => {
	it('reads line and block comments and trailing commas', () => {
		const text = `{
	// the port
	"port": 8080, /* default */
	"hosts": ["a", "b",],
	"tls": { "on": true, /* why */ },
}`;
		expect(parseJson(text)).toEqual({
			port: 8080,
			hosts: ['a', 'b'],
			tls: { on: true }
		});
	});

	it('leaves comment-like text and commas inside strings alone', () => {
		expect(
			parseJson('{"url": "http://x.io/*a*/", "s": ",]", "q": "\\"//"} // end')
		).toEqual({
			url: 'http://x.io/*a*/',
			s: ',]',
			q: '"//'
		});
	});

	it('keeps every position, so errors point where they did', () => {
		const text = '[1, // one\n /* two */ 2,\n]';
		const stripped = stripJsonc(text);
		expect(stripped).toHaveLength(text.length);
		expect(stripped.split('\n')).toHaveLength(3);
		expect(JSON.parse(stripped)).toEqual([1, 2]);
	});

	it('keeps big integers exact behind comments', () => {
		expect(parseJson('// ids\n[12345678901234567890,]')).toEqual([
			12345678901234567890n
		]);
	});

	it('still rejects what is broken for other reasons', () => {
		expect(() => parseJson('{"a": 1 // no close')).toThrow();
		expect(() => parseJson('[1] /* unclosed')).toThrow();
		expect(() => parseJson('[1,,]')).toThrow();
	});

	it('hints may carry comments', () => {
		expect(
			parseHints('{\n// money\n"amount": { "currency": "EUR" },\n}').errors
		).toEqual([]);
	});
});
