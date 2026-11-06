import { describe, expect, it } from 'vitest';
import { parseHints } from './hints';
import { parseJson, stripJsonc } from './json';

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
		).toEqual({ url: 'http://x.io/*a*/', s: ',]', q: '"//' });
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
