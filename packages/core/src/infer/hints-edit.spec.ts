import { describe, expect, it } from 'vitest';
import { editHints, formatHints } from './hints-edit';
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
	it('lays out each key it edits a property per line, in the file’s indentation, and leaves the others as written', () => {
		const text = [
			'{',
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

	it('sets an option where the file has its key, comments and layout kept', () => {
		const text = [
			'{',
			'\t// money in euros',
			'\t"amount": { "format": "money" },',
			'\t"$": { "pageSize": 15 }',
			'}',
			''
		].join('\n');
		const out = editHints(text, [
			{
				pattern: '$',
				option: 'sort',
				value: { by: 'amount', dir: 'desc' }
			}
		]);
		expect(out).toContain('// money in euros');
		expect(out).toContain('"amount": { "format": "money" },');
		expect(parseHints(out).hints.$).toEqual({
			pageSize: 15,
			sort: { by: 'amount', dir: 'desc' }
		});
	});

	it('adds a key the file lacks, in its own indentation', () => {
		const out = editHints('{\n  "a": { "hidden": true }\n}\n', [
			{
				pattern: '$[].city',
				option: 'filter',
				value: ['Prague']
			}
		]);
		expect(out).toMatch(/\n {2}"\$\[\]\.city"/);
		expect(parseHints(out).hints['$[].city']).toEqual({ filter: ['Prague'] });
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
