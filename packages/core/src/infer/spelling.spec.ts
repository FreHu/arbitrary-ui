import { describe, expect, it } from 'vitest';
import { numberSpellings } from './spelling';

const spelled = (
	text: string,
	path: (string | number)[] = [],
	limit = 100,
	format: 'json' | 'yaml' = 'json'
) => Object.fromEntries(numberSpellings(text, format, path, limit) ?? []);

describe('numberSpellings', () => {
	it('reads the numbers of an object as written', () => {
		expect(
			spelled(
				'{"a": -0, "b": 1.0, "c": 1E5, "d": "1.0", "e": 1e-12, "f": true}'
			)
		).toEqual({
			a: '-0',
			b: '1.0',
			c: '1E5',
			e: '1e-12'
		});
	});

	it('follows a path past nested values, strings with brackets, and comments', () => {
		const text = `{
			// a comment with ] and }
			"skip": {"x": [1, "]", {"y": "}"}]},
			/* another */ "rows": [ {"n": 2.50}, {"n": -0.0, "m": 10} ],
		}`;
		expect(spelled(text, ['rows', 1])).toEqual({ n: '-0.0', m: '10' });
		expect(spelled(text, ['rows'])).toEqual({});
	});

	it('takes the last of duplicate keys, as JSON.parse does', () => {
		expect(spelled('{"a": {"v": 1.0}, "a": {"v": 2.0}}', ['a'])).toEqual({
			v: '2.0'
		});
	});

	it('reads a list only as far as the entries asked for', () => {
		const text = `[${Array.from({ length: 1000 }, (_, i) => `${i}.0`).join(',')}`;
		// Unclosed: reading stops before the end the text lacks.
		expect(Object.keys(spelled(text, [], 3))).toEqual(['0', '1', '2']);
	});

	it('keeps an escaped key, and finds nothing where the path leads to no container', () => {
		expect(spelled('{"a\\"b": 1.50}')).toEqual({ 'a"b': '1.50' });
		expect(numberSpellings('{"a": 1}', 'json', ['a'], 10)).toBeUndefined();
		expect(
			numberSpellings('{"a": 1}', 'json', ['missing'], 10)
		).toBeUndefined();
	});

	it('reads YAML numbers as written', () => {
		const text = 'a: 0x1F\nb: 1_000\nc: .5\nlist:\n  - 1.0\n  - -0\nd: "1.0"\n';
		expect(spelled(text, [], 100, 'yaml')).toEqual({ a: '0x1F', c: '.5' });
		expect(spelled(text, ['list'], 100, 'yaml')).toEqual({ 0: '1.0', 1: '-0' });
	});

	it('reads a field a merge key brings in as its anchor writes it, an own field winning', () => {
		const text =
			'base: &b {price: 1.50, tax: 0x10, rate: 2.0}\nmore: &m {tax: 1E3, fee: 5.0}\nitem:\n  <<: [*b, *m]\n  rate: 3.00\n';
		expect(spelled(text, ['item'], 100, 'yaml')).toEqual({
			price: '1.50',
			tax: '0x10',
			rate: '3.00',
			fee: '5.0'
		});
	});
});
