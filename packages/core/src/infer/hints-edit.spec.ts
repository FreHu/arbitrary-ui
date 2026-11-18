import { describe, expect, it } from 'vitest';
import { editHints, formatHints, optionAt } from './hints-edit';
import { parseHints } from './hints';

describe('formatHints', () => {
	it('writes a property per line, a list of plain values on one', () => {
		expect(
			formatHints({
				$: { columns: ['id', 'city'], sort: { by: 'id', dir: 'asc' } },
				city: { label: 'City' }
			})
		).toBe(
			[
				'{',
				'\t"$": {',
				'\t\t"columns": ["id", "city"],',
				'\t\t"sort": {',
				'\t\t\t"by": "id",',
				'\t\t\t"dir": "asc"',
				'\t\t}',
				'\t},',
				'\t"city": {',
				'\t\t"label": "City"',
				'\t}',
				'}',
				''
			].join('\n')
		);
		expect(formatHints({})).toBe('{}\n');
	});
});

describe('editHints', () => {
	it('lays out each key it edits a property per line, in the file’s indentation, and leaves the others and the comments as written', () => {
		const text = [
			'{',
			'  // money in euros',
			'  "amount": { "format": "money" },',
			'  "$": { "pageSize": 15 }',
			'}',
			''
		].join('\n');
		const out = editHints(text, [
			{
				pattern: '$',
				option: 'sort',
				value: { by: 'amount', dir: 'desc' }
			},
			{
				pattern: '$[].city',
				option: 'filter',
				value: ['Prague', 'Brno']
			}
		]);
		expect(out).toBe(
			[
				'{',
				'  // money in euros',
				'  "amount": { "format": "money" },',
				'  "$": {',
				'    "pageSize": 15,',
				'    "sort": {',
				'      "by": "amount",',
				'      "dir": "desc"',
				'    }',
				'  },',
				'  "$[].city": {',
				'    "filter": ["Prague", "Brno"]',
				'  }',
				'}',
				''
			].join('\n')
		);
	});

	it('keeps a key with a comment inside as written, so the comment stays', () => {
		const text = '{\n\t"$": {\n\t\t// first\n\t\t"pageSize": 15\n\t}\n}\n';
		const out = editHints(text, [
			{
				pattern: '$',
				option: 'sort',
				value: 'id'
			}
		]);
		expect(out).toContain('// first');
		expect(out).toContain('"pageSize": 15,');
		expect(out).toContain('"sort": "id"');
	});

	it('starts a file from nothing', () => {
		const out = editHints('', [
			{
				pattern: '$',
				option: 'sort',
				value: { by: 'id', dir: 'asc' }
			}
		]);
		expect(parseHints(out)).toEqual({
			hints: { $: { sort: { by: 'id', dir: 'asc' } } },
			errors: []
		});
	});

	it('removes an option, and a key left with none', () => {
		const text =
			'{ "$": { "sort": "id", "pageSize": 10 }, "$[].city": { "filter": ["Brno"] } }';
		const out = editHints(text, [
			{
				pattern: '$',
				option: 'sort',
				value: undefined
			},
			{
				pattern: '$[].city',
				option: 'filter',
				value: undefined
			}
		]);
		expect(parseHints(out).hints).toEqual({ $: { pageSize: 10 } });
	});

	it('leaves text that is not a JSON object as it is', () => {
		for (const text of ['[1, 2]', '{ "a": '])
			expect(
				editHints(text, [
					{
						pattern: '$',
						option: 'hidden',
						value: true
					}
				])
			).toBe(text);
	});
});

describe('optionAt', () => {
	const text =
		'{\n\t// orders\n\t"$": { "view": "code", "convert": { "to": "EUR" } }\n}';
	const at = (s: string, past = 1) => optionAt(text, text.indexOf(s) + past);
	it('names the option the cursor is on, its key or its value, and the value', () => {
		expect(at('"view"')).toEqual({ option: 'view' });
		expect(at('"code"')).toEqual({ option: 'view', value: 'code' });
		expect(at('"to"')).toEqual({ option: 'convert' });
		expect(at('"EUR"')).toEqual({ option: 'convert' });
	});
	it('nothing on a key of the file, between keys, or in a comment', () => {
		expect(at('"$"')).toBeUndefined();
		expect(at('// orders', 3)).toBeUndefined();
		expect(optionAt(text, 0)).toBeUndefined();
		expect(optionAt('{ "$": { "view": ', 15)).toEqual({ option: 'view' });
	});
});
