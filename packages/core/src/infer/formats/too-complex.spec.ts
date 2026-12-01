import { describe, expect, it } from 'vitest';
import { complexityOf, TooComplexError } from './too-complex';
import { aliasBomb } from '../infer-testing';
import { parseResponse } from '../wire';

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
