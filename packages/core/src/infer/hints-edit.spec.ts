import { describe, expect, it } from 'vitest';
import { editHints } from './hints-edit';
import { parseHints } from './hints';

describe('editHints', () => {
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
			{ pattern: '$', option: 'sort', value: { by: 'amount', dir: 'desc' } }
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
			{ pattern: '$[].city', option: 'filter', value: ['Prague'] }
		]);
		expect(out).toMatch(/\n {2}"\$\[\]\.city"/);
		expect(parseHints(out).hints['$[].city']).toEqual({ filter: ['Prague'] });
	});

	it('starts a file from nothing', () => {
		const out = editHints('', [
			{ pattern: '$', option: 'sort', value: { by: 'id', dir: 'asc' } }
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
			{ pattern: '$', option: 'sort', value: undefined },
			{ pattern: '$[].city', option: 'filter', value: undefined }
		]);
		expect(parseHints(out).hints).toEqual({ $: { pageSize: 10 } });
	});

	it('leaves text that is not a JSON object as it is', () => {
		for (const text of ['[1, 2]', '{ "a": '])
			expect(
				editHints(text, [{ pattern: '$', option: 'hidden', value: true }])
			).toBe(text);
	});
});
