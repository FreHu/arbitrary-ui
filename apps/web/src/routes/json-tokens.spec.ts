import { describe, expect, it } from 'vitest';
import { jsonTokens } from './json-tokens';

const kinds = (text: string) =>
	jsonTokens(text)
		.filter((t) => t.kind)
		.map((t) => `${t.kind}:${t.text.trim()}`);

describe('jsonTokens', () => {
	it('tells keys from string values', () => {
		expect(kinds('{"a": "b"}')).toEqual([
			'punct:{',
			'key:"a"',
			'punct::',
			'string:"b"',
			'punct:}'
		]);
	});

	it('colours numbers and literals, escapes kept inside strings', () => {
		expect(kinds('[-1.5e3, true, null, "say \\"hi\\""]')).toEqual([
			'punct:[',
			'number:-1.5e3',
			'punct:,',
			'literal:true',
			'punct:,',
			'literal:null',
			'punct:,',
			'string:"say \\"hi\\""',
			'punct:]'
		]);
	});

	it('runs a string cut short to the end of its line', () => {
		expect(kinds('"sound": "data:aud…\n}')).toEqual([
			'key:"sound"',
			'punct::',
			'string:"data:aud…',
			'punct:}'
		]);
	});

	it('loses no text', () => {
		const text = '{\n\t"a": [1, 2],\n\t"b": { "c": false }\n}';
		expect(
			jsonTokens(text)
				.map((t) => t.text)
				.join('')
		).toBe(text);
	});
});
