import { describe, expect, it } from 'vitest';
import {
	editAui,
	editableAui,
	formatAui,
	optionAt,
	withAuiEdits
} from './aui-edit';
import { parseAui } from './aui';

describe('formatAui', () => {
	it('writes a property per line, a list of plain values on one', () => {
		expect(
			formatAui({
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
		expect(formatAui({})).toBe('{}\n');
	});
});

describe('editAui', () => {
	it('lays out each key it edits a property per line, in the file’s indentation, and leaves the others and the comments as written', () => {
		const text = [
			'{',
			'  // money in euros',
			'  "amount": { "format": "money" },',
			'  "$": { "pageSize": 15 }',
			'}',
			''
		].join('\n');
		const out = editAui(text, [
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
		const out = editAui(text, [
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
		const out = editAui('', [
			{
				pattern: '$',
				option: 'sort',
				value: { by: 'id', dir: 'asc' }
			}
		]);
		expect(parseAui(out)).toEqual({
			auiOptions: { $: { sort: { by: 'id', dir: 'asc' } } },
			errors: []
		});
	});

	it('removes an option, and a key left with none', () => {
		const text =
			'{ "$": { "sort": "id", "pageSize": 10 }, "$[].city": { "filter": ["Brno"] } }';
		const out = editAui(text, [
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
		expect(parseAui(out).auiOptions).toEqual({ $: { pageSize: 10 } });
	});

	it('leaves text that is not a JSON object as it is', () => {
		for (const text of ['[1, 2]', '{ "a": '])
			expect(
				editAui(text, [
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

describe('editableAui', () => {
	it('takes empty text and a JSON object, trailing commas too; not an array or broken JSON', () => {
		expect(editableAui('')).toBe(true);
		expect(editableAui('{ "$": { "sort": "age" }, }')).toBe(true);
		expect(editableAui('[]')).toBe(false);
		expect(editableAui('{ "$": ')).toBe(false);
	});
});

describe('withAuiEdits', () => {
	it('says what the options will once the edits are saved, as editAui writes them', () => {
		const text = '{ "card": { "mask": "redact" }, "$": { "sort": "id" } }';
		const edits = [
			{ pattern: 'card', option: 'mask', value: undefined },
			{ pattern: '$[].email', option: 'mask', value: 'email' }
		] as const;
		const before = parseAui(text).auiOptions;
		expect(withAuiEdits(before, edits)).toEqual(
			parseAui(editAui(text, edits)).auiOptions
		);
		expect(withAuiEdits(before, edits)).toEqual({
			$: { sort: { by: 'id', dir: 'asc' } },
			'$[].email': { mask: 'email' }
		});
		expect(before.card).toEqual({ mask: 'redact' });
	});
});
