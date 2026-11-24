import { describe, expect, it } from 'vitest';
import { complexityOf, TooComplexError } from './too-complex';
import { parseResponse } from './wire';

/** Writes YAML whose aliases expand to 9^9 entries, as the "billion laughs" attack does. */
const aliasBomb = [
	'a: &a ["lol","lol","lol","lol","lol","lol","lol","lol","lol"]',
	...Array.from({ length: 8 }, (_, i) => {
		const [name, prev] = [
			String.fromCharCode(98 + i),
			String.fromCharCode(97 + i)
		];
		return `${name}: &${name} [${Array(9).fill(`*${prev}`).join(',')}]`;
	})
].join('\n');

const deepXml = (levels: number) =>
	`${'<a>'.repeat(levels)}x${'</a>'.repeat(levels)}`;

const thrown = (f: () => unknown) => {
	try {
		f();
	} catch (e) {
		return e;
	}
	throw new Error('nothing thrown');
};

describe('a file too complex to show', () => {
	it('says a YAML alias bomb repeats itself', () => {
		const e = thrown(() => parseResponse(aliasBomb, 'bomb.yaml'));
		expect(e).toBeInstanceOf(TooComplexError);
		expect(complexityOf(e)).toBe('repeats');
	});

	it('says XML nested deeper than the parser follows nests', () => {
		const e = thrown(() => parseResponse(deepXml(50_000), 'deep.xml'));
		expect(e).toBeInstanceOf(TooComplexError);
		expect(complexityOf(e)).toBe('nests');
	});

	it('says a YAML alias that refers to itself nests', () => {
		const e = thrown(() =>
			parseResponse('a: &a\n  name: loop\n  self: *a\n', 'loop.yaml')
		);
		expect(complexityOf(e)).toBe('nests');
	});

	it('leaves an ordinary broken file its own error', () => {
		const e = thrown(() => parseResponse('{"a": ', 'broken.json'));
		expect(e).not.toBeInstanceOf(TooComplexError);
		expect(complexityOf(e)).toBe(undefined);
	});

	it('reads Firefox’s word for a stack run out', () => {
		const e = new Error('too much recursion');
		e.name = 'InternalError';
		expect(complexityOf(e)).toBe('nests');
	});
});
