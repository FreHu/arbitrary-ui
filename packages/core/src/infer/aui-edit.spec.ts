import { describe, expect, it } from 'vitest';
import {
	auiChanges,
	editAui,
	entryOffset,
	editableAui,
	auiUneditable,
	formatAui,
	optionAt,
	withAuiEdits,
	editsMoved,
	type AuiEdit
} from './aui-edit';
import { parseAui, readAui } from './aui';

describe('formatAui', () => {
	it('writes a property per line, a list of plain values on one', () => {
		expect(
			formatAui({
				$: { columns: ['id', 'city'], sort: [{ by: 'id', dir: 'asc' }] },
				city: { label: 'City' }
			})
		).toBe(
			[
				'{',
				'\t"$": {',
				'\t\t"columns": ["id", "city"],',
				'\t\t"sort": [{ "by": "id", "dir": "asc" }]',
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

describe('editAui: into a files entry', () => {
	const text = [
		'{',
		'\t"amount": { "format": "money" },',
		'\t"$": {',
		'\t\t"files": [',
		'\t\t\t{ "$": { "match": "orders.json" } },',
		'\t\t\t{ "$": { "match": "statement-*.csv" }, "amount": { "label": "Paid" } }',
		'\t\t]',
		'\t}',
		'}',
		''
	].join('\n');

	it('writes an option into the entry, laid out at its depth, the top level and the other entries as written', () => {
		const out = editAui(text, [
			{ pattern: '$', option: 'pageSize', value: 15, entry: 1 },
			{ pattern: 'amount', option: 'decimals', value: 0, entry: 1 }
		]);
		expect(readAui(out).entries).toEqual([
			{ at: 0, match: ['orders.json'], file: {} },
			{
				at: 1,
				match: ['statement-*.csv'],
				file: {
					amount: { label: 'Paid', decimals: 0 },
					$: { pageSize: 15 }
				}
			}
		]);
		expect(readAui(out).file).toEqual({ amount: { format: 'money' } });
		expect(out).toContain('\t\t\t\t"amount": {\n\t\t\t\t\t"label": "Paid",');
		expect(out).toContain('\t\t\t{ "$": { "match": "orders.json" } },');
	});

	it('finds where an entry starts, and nothing for one the file doesn’t have', () => {
		expect(text.slice(entryOffset(text, 1))).toMatch(
			/^\{ "\$": \{ "match": "statement-\*\.csv"/
		);
		expect(entryOffset(text, 5)).toBeUndefined();
		expect(entryOffset('{ nope', 0)).toBeUndefined();
	});

	it('keeps the entries as laid out where an option of the whole document changes', () => {
		const out = editAui(text, [
			{ pattern: '$', option: 'pageSize', value: 15 }
		]);
		expect(readAui(out).file.$).toEqual({ pageSize: 15 });
		expect(out).toContain(text.slice(text.indexOf('"files"'), -6));
		const back = editAui(out, [
			{ pattern: '$', option: 'pageSize', value: undefined }
		]);
		expect(readAui(back)).toEqual(readAui(text));
	});

	it('removes a key the entry is left without, and keeps its match', () => {
		const out = editAui(text, [
			{ pattern: 'amount', option: 'label', value: undefined, entry: 1 }
		]);
		expect(readAui(out).entries?.[1]).toEqual({
			at: 1,
			match: ['statement-*.csv'],
			file: {}
		});
	});
});

describe('editsMoved', () => {
	const files = (...match: string[]) =>
		JSON.stringify({ $: { files: match.map((m) => ({ $: { match: m } })) } });
	const at = (entry?: number): AuiEdit => ({
		pattern: 'id',
		option: 'label',
		value: 'No.',
		...(entry !== undefined && { entry })
	});

	it('finds an entry by what it matches, wherever it went', () => {
		const moved = editsMoved(
			[at(), at(0), at(1)],
			files('a*', 'b*'),
			files('new*', 'b*', 'a*')
		);
		expect(moved?.map((e) => e.entry)).toEqual([undefined, 2, 1]);
	});

	it('tells entries with the same patterns apart by their order', () => {
		const moved = editsMoved(
			[at(1)],
			files('a*', 'a*'),
			files('a*', 'x*', 'a*')
		);
		expect(moved?.map((e) => e.entry)).toEqual([2]);
	});

	it('gives nothing where an entry is gone', () => {
		expect(editsMoved([at(0)], files('a*'), files('b*'))).toBeUndefined();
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
				value: [{ by: 'amount', dir: 'desc' }]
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
				'    "sort": [{ "by": "amount", "dir": "desc" }]',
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
				value: [{ by: 'id', dir: 'asc' }]
			}
		]);
		expect(out).toContain('// first');
		expect(out).toContain('"pageSize": 15,');
		expect(out).toContain('"sort": [{ "by": "id", "dir": "asc" }]');
	});

	it('starts a file from nothing', () => {
		const out = editAui('', [
			{
				pattern: '$',
				option: 'sort',
				value: [{ by: 'id', dir: 'asc' }]
			}
		]);
		expect(parseAui(out)).toEqual({
			auiOptions: { $: { sort: [{ by: 'id', dir: 'asc' }] } },
			errors: []
		});
	});

	it('removes an option, and a key left with none', () => {
		const text =
			'{ "$": { "sort": [{ "by": "id" }], "pageSize": 10 }, "$[].city": { "filter": ["Brno"] } }';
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
	it('names an option in an entry of "files", and "match" and "files" themselves', () => {
		const entry =
			'{ "$": { "files": [{ "$": { "match": "a*" }, "id": { "label": "No." } }] } }';
		const on = (s: string) => optionAt(entry, entry.indexOf(s) + 1);
		expect(on('"files"')).toEqual({ option: 'files' });
		expect(on('"a*"')).toEqual({ option: 'match', value: 'a*' });
		expect(on('"No."')).toEqual({ option: 'label', value: 'No.' });
		expect(on('"id"')).toBeUndefined();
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
		expect(editableAui('{ "$": { "sort": [{ "by": "age" }] }, }')).toBe(true);
		expect(editableAui('[]')).toBe(false);
		expect(editableAui('{ "$": ')).toBe(false);
	});

	it('says where text stops reading as JSON, apart from JSON that is no object', () => {
		expect(
			auiUneditable('{ "$": { "sort": [{ "by": "age" }] }, }')
		).toBeUndefined();
		expect(auiUneditable('{\n  "a": 1\n  "b": 2\n}')).toEqual({
			parseErrorAt: 13
		});
		expect(auiUneditable('[]')).toEqual({ notObject: true });
	});
});

describe('editAui on words given per language', () => {
	const file =
		'{ "status": { "label": { "en": "Status", "cs": "Stav" }, "values": { "P": { "en": "Paid", "cs": "Zaplaceno" }, "R": "Refunded" } } }';
	const edited = (edits: AuiEdit[], language: string) =>
		JSON.parse(editAui(file, edits, language)) as Record<string, unknown>;

	it('a label changes in the reader’s language alone, a new language added beside the others', () => {
		expect(
			edited(
				[{ pattern: 'status', option: 'label', value: 'Stav platby' }],
				'cs-CZ'
			).status
		).toMatchObject({ label: { en: 'Status', cs: 'Stav platby' } });
		expect(
			edited([{ pattern: 'status', option: 'label', value: 'Stav' }], 'sk')
				.status
		).toMatchObject({ label: { en: 'Status', cs: 'Stav', sk: 'Stav' } });
	});

	it('values keep their other languages; a value taken out goes in every language', () => {
		const status = edited(
			[
				{
					pattern: 'status',
					option: 'values',
					value: { P: 'Zaplacená', X: 'Zrušená' }
				}
			],
			'cs'
		).status as Record<string, unknown>;
		expect(status.values).toEqual({
			P: { en: 'Paid', cs: 'Zaplacená' },
			X: 'Zrušená'
		});
	});
});

describe('a place the file names in another spelling', () => {
	const edit = {
		pattern: '$["dist-tags"]',
		option: 'label',
		value: 'Tags'
	} as const;

	it('is edited under the key the file has, not beside it', () => {
		const text = '{ "$.dist-tags": { "description": "npm" } }';
		expect(parseAui(editAui(text, [edit])).auiOptions).toEqual({
			'$.dist-tags': { description: 'npm', label: 'Tags' }
		});
		expect(
			withAuiEdits({ '$.dist-tags': { description: 'npm' } }, [edit])
		).toEqual({ '$.dist-tags': { description: 'npm', label: 'Tags' } });
	});

	it('is edited under its own key where the file has both', () => {
		const text =
			'{ "$.dist-tags": { "hidden": true }, "$[\\"dist-tags\\"]": {} }';
		expect(
			parseAui(editAui(text, [edit])).auiOptions['$["dist-tags"]']
		).toEqual({ label: 'Tags' });
	});
});

describe('withAuiEdits', () => {
	it('says what the options will once the edits are saved, as editAui writes them', () => {
		const text =
			'{ "card": { "mask": "redact" }, "$": { "sort": [{ "by": "id" }] } }';
		const edits = [
			{ pattern: 'card', option: 'mask', value: undefined },
			{ pattern: '$[].email', option: 'mask', value: 'email' }
		] as const;
		const before = parseAui(text).auiOptions;
		expect(withAuiEdits(before, edits)).toEqual(
			parseAui(editAui(text, edits)).auiOptions
		);
		expect(withAuiEdits(before, edits)).toEqual({
			$: { sort: [{ by: 'id', dir: 'asc' }] },
			'$[].email': { mask: 'email' }
		});
		expect(before.card).toEqual({ mask: 'redact' });
	});
});

describe('auiChanges', () => {
	const was =
		'{"$":{"view":"diff"},"a":{"compare":false,"label":"A"},"b":{"compare":false}}';
	const now =
		'{"$":{"view":"diff"},"a":{"compare":false,"label":"B","mask":"redact"},"c":{"hidden":true}}';

	it('lists what was set, changed and taken out, and nothing that stayed', () => {
		expect(auiChanges(was, now)).toEqual([
			{ pattern: 'a', option: 'label', value: 'B' },
			{ pattern: 'a', option: 'mask', value: 'redact' },
			{ pattern: 'b', option: 'compare', value: undefined },
			{ pattern: 'c', option: 'hidden', value: true }
		]);
		expect(auiChanges(was, was)).toEqual([]);
	});

	it('made in another file, leaves what else that holds', () => {
		const file =
			'{"b":{"compare":false,"label":"Kept"},"other":{"compare":false}}';
		expect(JSON.parse(editAui(file, auiChanges(was, now)))).toEqual({
			a: { label: 'B', mask: 'redact' },
			b: { label: 'Kept' },
			c: { hidden: true },
			other: { compare: false }
		});
	});
});

it('takes out what isn’t there by leaving it, the other edits made', () => {
	const gone = { pattern: 'city', option: 'mask', value: undefined } as const;
	const label = { pattern: 'id', option: 'label', value: 'ID' } as const;
	for (const text of ['', '{}', '{"city":{"label":"Town"}}'])
		expect(JSON.parse(editAui(text, [gone, label]))).toEqual({
			...(text.includes('city') && { city: { label: 'Town' } }),
			id: { label: 'ID' }
		});
});
