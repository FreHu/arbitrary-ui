import { describe, expect, it } from 'vitest';
import { parseJson } from '../infer/json';
import { columnKey, detectShape, joinNotes, shapeFor } from '../infer/shape';
import { parseResponse } from '../infer/wire';
import { combineFiles, fileKeys } from './combine';
import { openTogether } from './open-together';
import { compareRules } from '../infer/compare';
import { comparisonOf } from '../infer/patch';
import { isAuiFile } from './sidecar';
import { t } from '../i18n/language.svelte';

describe('sides named already', () => {
	const two = (keys: [string, string], [a, b] = ['{"n": 1}', '{"n": 2}']) =>
		combineFiles([
			{ name: 'x new.json', text: a, key: keys[0] },
			{ name: 'x old.json', text: b, key: keys[1] }
		]);

	it.each<[string, string]>([
		['api works', 'api fails'],
		['new', 'old'],
		['z', 'a'],
		['works.v2', 'orders.json']
	])('keep their names and their order: %s, %s', (...keys) => {
		expect(two(keys).sources.map((s) => s.key)).toEqual(keys);
		const texts = combineFiles(
			keys.map((key, i) => ({ name: `${i}.txt`, text: `line ${i}`, key }))
		);
		expect(Object.keys(parseJson(texts.text) as object)).toEqual(keys);
	});

	it('aren’t taken for languages, and two of one name stay two', () => {
		const c = two(['en', 'de'], ['{"en": {"a": "x"}}', '{"de": {"a": "y"}}']);
		expect(parseJson(c.text)).toEqual({
			en: { en: { a: 'x' } },
			de: { de: { a: 'y' } }
		});
		expect(two(['same', 'same']).sources.map((s) => s.key)).toEqual([
			'same',
			'same (2)'
		]);
	});
});

describe('a key written twice in a file compared', () => {
	it.each([
		['plain', ''],
		['behind a guard', ")]}'\n"]
	])('is said, the JSON %s', (_, guard) => {
		const c = combineFiles([
			{ name: 'a.json', text: `${guard}{"n":1,"n":2}` },
			{ name: 'b.json', text: '{"n":3}' }
		]);
		expect(c.leftOut?.join()).toContain('n');
	});
});

describe('sides named by digits', () => {
	it('keep their order, where JavaScript would put a key of digits first', () => {
		const c = combineFiles([
			{ name: 'a.json', text: '{"n": 1}', key: 'Pasted' },
			{ name: '2024', text: '{"n": 2}', key: '2024' }
		]);
		const keys = c.sources.map((s) => s.key);
		expect(keys).toEqual(['Pasted', '#2024']);
		expect(Object.keys(parseResponse(c.text).value as object)).toEqual(keys);
	});

	it.each(['json', 'md'])(
		'keep apart from one named so already (%s)',
		(ext) => {
			const c = combineFiles([
				{ name: `#2024.${ext}`, text: '1' },
				{ name: `2024.${ext}`, text: '2' }
			]);
			expect(Object.values(parseResponse(c.text).value as object)).toHaveLength(
				2
			);
		}
	);
});

describe('sides whose names repeat', () => {
	const file = (name: string, n: number, key?: string) => ({
		name,
		text: name.endsWith('csv') ? `id,n\n1,${n}\n` : `[{"id":1,"n":${n}}]`,
		key
	});
	it.each([
		[
			'named already',
			[
				file('a.json', 1, 'same'),
				file('b.json', 2, 'same'),
				file('c.json', 3, 'same (2)')
			]
		],
		[
			'by their files’ names',
			[
				file('orders.json', 1),
				file('orders.csv', 2),
				file('orders (2).json', 3)
			]
		]
	])('%s: a numbered one that is taken keeps every file in', (_, files) => {
		const c = combineFiles(files);
		expect(new Set(c.sources.map((s) => s.key)).size).toBe(3);
		expect(Object.keys(parseResponse(c.text).value as object)).toHaveLength(3);
	});
});

describe('fileKeys', () => {
	// The part of the name that differs; whole names when stripping would collide or empty one.
	it.each([
		[
			['config.prod.json', 'config.test.json'],
			['prod', 'test']
		],
		[
			['app-dev.json', 'app-staging.json', 'app-prod.json'],
			['dev', 'staging', 'prod']
		],
		[
			['settings.eu.json', 'settings.us-east.json'],
			['eu', 'us-east']
		],
		[
			['en.json', 'fr.json'],
			['en', 'fr']
		],
		[
			['prod.config.json', 'test.config.json'],
			['prod', 'test']
		],
		[
			['config.json', 'config.prod.json'],
			['config', 'config.prod']
		],
		[
			['a.json', 'a.json'],
			['a', 'a (2)']
		],
		[['only.json'], ['only']]
	])('%j → %j', (names, keys) => {
		expect(fileKeys(names)).toEqual(keys);
	});
});

describe('two markdown files compared', () => {
	it('are their texts side by side, a text diff colored as markdown, the earlier name first', () => {
		const c = combineFiles([
			{ name: 'plan.final.md', text: '# Plan\nThursday\n' },
			{ name: 'plan.draft.md', text: '# Plan\nFriday\n' }
		]);
		expect(parseJson(c.text)).toEqual({
			draft: '# Plan\nFriday\n',
			final: '# Plan\nThursday\n'
		});
		expect(parseJson(c.auiText!)).toEqual({
			$: { view: 'diff', language: 'md' }
		});
		expect(c.sources).toEqual([
			{ index: 1, key: 'draft' },
			{ index: 0, key: 'final' }
		]);
	});
});

describe('two texts compared', () => {
	const texts = (a: string, b: string, at = 'one', bt = 'two') =>
		combineFiles([
			{ name: a, text: at },
			{ name: b, text: bt }
		]);
	it('notes and code compare as texts, colored as the extension they share names', () => {
		expect(parseJson(texts('a.txt', 'b.txt').auiText!)).toEqual({
			$: { view: 'diff', language: 'txt' }
		});
		expect(parseJson(texts('a.ts', 'b.ts').auiText!)).toEqual({
			$: { view: 'diff', language: 'ts' }
		});
		expect(parseJson(texts('a.md', 'notes.txt').auiText!)).toEqual({
			$: { view: 'diff' }
		});
	});
	it('a text file holding data compares as that data', () => {
		const c = texts('a.txt', 'b.txt', '{ "a": 1 }', '{ "a": 2 }');
		expect(parseJson(c.auiText!)).toEqual({ $: { view: 'pivot' } });
	});
});

describe('combineFiles', () => {
	const prod = {
		name: 'config.prod.json',
		text: '{\n  "pool": 20,\n  "id": 12345678901234567890\n}'
	};
	const test = { name: 'config.test.json', text: '{ "pool": 5 }' };

	it('one file loads as is, no option', () => {
		expect(combineFiles([prod])).toEqual({
			text: prod.text,
			skipped: [],
			problems: [],
			sources: [{ index: 0 }]
		});
	});
	it('several files become one document keyed by name, with a pivot option', () => {
		const c = combineFiles([prod, test]);
		const doc = parseJson(c.text) as Record<string, Record<string, unknown>>;
		expect(Object.keys(doc)).toEqual(['prod', 'test']);
		expect(doc.prod.id).toBe(12345678901234567890n);
		expect(JSON.parse(c.auiText!)).toEqual({ $: { view: 'pivot' } });
		expect(shapeFor(doc, undefined, 'pivot')).toMatchObject({
			pivot: 'differs'
		});
		expect(detectShape(doc)).toMatchObject({ pivot: 'differs' });
	});
	it('a base file comes before the files that extend its name; others keep their order', () => {
		const files = [
			'appsettings.Production.json',
			'appsettings.json',
			'appsettings.Development.json'
		];
		const c = combineFiles(files.map((name) => ({ name, text: '{}' })));
		expect(Object.keys(JSON.parse(c.text))).toEqual([
			'appsettings',
			'appsettings.Production',
			'appsettings.Development'
		]);
		// Each key still names the file it came from, for finding a value in it.
		expect(c.sources).toEqual([
			{ index: 1, key: 'appsettings' },
			{ index: 0, key: 'appsettings.Production' },
			{ index: 2, key: 'appsettings.Development' }
		]);
	});
	it('reads TOML files as TOML, alone and compared, never as JSON skipped', () => {
		const clippy =
			'# Lints\ntoo-many-arguments-threshold = 10\n[disallowed]\nnames = ["foo"]\n';
		const alone = combineFiles([{ name: 'clippy.toml', text: clippy }]);
		expect(alone.skipped).toEqual([]);
		expect(alone.text).toBe(clippy);
		const pair = combineFiles([
			{ name: 'before.toml', text: clippy },
			{ name: 'after.toml', text: clippy.replace('10', '12') }
		]);
		expect(pair.skipped).toEqual([]);
		expect(JSON.parse(pair.text)).toEqual({
			before: {
				'too-many-arguments-threshold': 10,
				disallowed: { names: ['foo'] }
			},
			after: {
				'too-many-arguments-threshold': 12,
				disallowed: { names: ['foo'] }
			}
		});
	});
	it('a before comes ahead of its after, an old ahead of a new, whatever the alphabet says', () => {
		const keysOf = (names: string[], text: string) =>
			Object.keys(
				JSON.parse(
					combineFiles(names.map((name) => ({ name, text }))).text
				) as object
			);
		expect(
			keysOf(['pipeline.after.json', 'pipeline.before.json'], '{"a":1}')
		).toEqual(['before', 'after']);
		expect(keysOf(['package.after.json', 'package.before.json'], '[]')).toEqual(
			['before', 'after']
		);
		expect(keysOf(['new.json', 'old.json'], '[{"a":1}]')).toEqual([
			'old',
			'new'
		]);
		// A name that says neither keeps its place.
		expect(keysOf(['b.json', 'a.json', 'c.json'], '{}')).toEqual([
			'b',
			'a',
			'c'
		]);
	});
	it.each([
		[
			'two markdown files',
			'contract-before.md',
			'contract-after.md',
			'# Terms\n'
		],
		['two code files', 'notes.old.ts', 'notes.new.ts', 'let a;\n'],
		['two tables', 'z.baseline.json', 'a.latest.json', '[{ "a": 1 }]'],
		['two objects', 'package.before.json', 'package.after.json', '{ "a": 1 }']
	])('%s: the earlier goes first, however they are given', (_, a, b, text) => {
		for (const names of [
			[a, b],
			[b, a]
		]) {
			const c = combineFiles(names.map((name) => ({ name, text })));
			expect(c.sources.map((s) => names[s.index])).toEqual([a, b]);
		}
	});
	/** Lists two files' names in the order compared. */
	const compared = (names: string[], text: string) =>
		combineFiles(names.map((name) => ({ name, text }))).sources.map(
			(s) => names[s.index]
		);
	it.each([
		['notes.old.md', 'notes.md', '# Notes\n'],
		['config.old.json', 'config.json', '{ "a": 1 }'],
		['report.csv', 'report.new.csv', 'a,b\n1,2\n'],
		['main.ts', 'main (updated).ts', 'let a;\n'],
		['orig_settings.yaml', 'settings.yaml', 'a: 1\n'],
		['old house.md', 'old house.new.md', '# House\n']
	])('%s goes ahead of %s, named alike but for that word', (a, b, text) => {
		expect(compared([a, b], text)).toEqual([a, b]);
		expect(compared([b, a], text)).toEqual([a, b]);
	});
	it('one version word orders only two files named alike but for it', () => {
		// Named otherwise, two texts go by name and two objects as picked.
		expect(compared(['old house.md', 'garden.md'], '# A\n')).toEqual([
			'garden.md',
			'old house.md'
		]);
		expect(compared(['old house.json', 'garden.json'], '{}')).toEqual([
			'old house.json',
			'garden.json'
		]);
		// More than two: the base file stays first.
		const three = ['config.json', 'config.old.json', 'config.prod.json'];
		expect(compared(three, '{}')).toEqual(three);
	});
	it('in order, the files keep the order given: a diff old side first, whatever the names', () => {
		const keys = (names: string[], text: string) =>
			Object.keys(
				JSON.parse(
					combineFiles(
						names.map((name) => ({ name, text })),
						{ inOrder: true }
					).text
				)
			);
		expect(
			keys(['appsettings.Production.json', 'appsettings.json'], '{}')
		).toEqual(['appsettings.Production', 'appsettings']);
		expect(
			keys(['prices.2026-10.json', 'prices.2026-09.json'], '[{ "a": 1 }]')
		).toEqual(['prices.2026-10', 'prices.2026-09']);
	});
	it('two CSV tables read a column as numbers in both when one does: 2.30 beside 1.5 is no version there', () => {
		const amounts = (old: string, now: string) =>
			Object.values(
				JSON.parse(
					combineFiles([
						{ name: 'old.csv', text: old },
						{ name: 'new.csv', text: now }
					]).text
				) as Record<string, { amount: unknown }[]>
			).map((rows) => rows.map((r) => r.amount));
		expect(
			amounts('id,amount\nA,1.5\nB,2.25\n', 'id,amount\nA,1.5\nB,2.30\n')
		).toEqual([
			[1.5, 2.25],
			[1.5, 2.3]
		]);
		// One word among the amounts keeps that file's column text; its numbers still compare as numbers.
		expect(
			amounts('id,amount\nA,1.5\nB,3\n', 'id,amount\nA,1.5\nB,tbd\n')
		).toEqual([
			[1.5, 3],
			[1.5, 'tbd']
		]);
		// A column an aui file among them reads as versions stays as written in both: 1.10 is not 1.1.
		const releases = Object.values(
			JSON.parse(
				combineFiles([
					{ name: 'old.csv', text: 'id,release\nA,1.10\nB,2.0\n' },
					{ name: 'new.csv', text: 'id,release\nA,1.10\nB,2.1\n' },
					{
						name: 'releases.aui.json',
						text: '{ "release": { "format": "version" } }'
					}
				]).text
			) as Record<string, { release: unknown }[]>
		).map((rows) => rows.map((r) => r.release));
		expect(releases).toEqual([
			['1.10', '2.0'],
			['1.10', '2.1']
		]);
		// JSON's text stays text: the file says so.
		const json = combineFiles([
			{ name: 'old.json', text: '[{ "id": "A", "amount": 1.5 }]' },
			{ name: 'new.json', text: '[{ "id": "A", "amount": "1.5" }]' }
		]).text;
		expect(json).toContain('"amount": "1.5"');
	});
	it('non-JSON files are skipped and reported; arrays get no pivot option', () => {
		const c = combineFiles([prod, { name: 'notes.txt', text: 'hello' }]);
		expect(c.skipped.map((s) => s.name)).toEqual(['notes.txt']);
		expect(c.text).toBe(prod.text);
		expect(c.sources).toEqual([{ index: 0 }]);
		const lists = combineFiles([
			{ name: 'a.json', text: '[1]' },
			{ name: 'b.json', text: '[2]' }
		]);
		expect(lists.auiText).toBeUndefined();
	});
	it('two files of rows are compared row by row', () => {
		// Picked newest first: the earlier name is still before.
		const c = combineFiles([
			{ name: 'prices.2026-10.csv', text: 'sku,price\nA,1\nB,3\n' },
			{ name: 'prices.2026-09.csv', text: 'sku,price\nA,1\nB,2\n' }
		]);
		expect(JSON.parse(c.auiText!)).toEqual({ $: { view: 'diff' } });
		// `09` and `10` would be the parts that differ, but `10` would sort first as an integer key.
		expect(Object.keys(JSON.parse(c.text))).toEqual([
			'prices.2026-09',
			'prices.2026-10'
		]);
	});
	it('YAML files beside JSON ones are written into the document as JSON', () => {
		const c = combineFiles([
			prod,
			{ name: 'config.test.yaml', text: 'pool: 5\nid: 12345678901234567890\n' }
		]);
		expect(c.skipped).toEqual([]);
		const doc = parseJson(c.text) as Record<string, Record<string, unknown>>;
		expect(doc.test).toEqual({ pool: 5, id: 12345678901234567890n });
		expect(c.auiText).toBeDefined();
	});
	it('XML files beside JSON ones are written into the document as JSON', () => {
		const c = combineFiles([
			prod,
			{
				name: 'config.test.xml',
				text: '<config pool="5"><host>db</host></config>'
			}
		]);
		expect(c.skipped).toEqual([]);
		const doc = parseJson(c.text) as Record<string, Record<string, unknown>>;
		expect(doc.test).toEqual({ config: { '@pool': 5, host: 'db' } });
	});
	it('one CSV file goes in as it is, rows or not: the page shows one that isn’t rows as its text', () => {
		for (const csv of [
			{ name: 'orders.csv', text: 'id,total\n1,5\n2,7\n' },
			{ name: 'notes.csv', text: 'just a sentence' }
		])
			expect(combineFiles([csv])).toEqual({
				text: csv.text,
				skipped: [],
				problems: [],
				sources: [{ index: 0 }]
			});
	});
	it('YAML files together stay YAML, each under its key, their comments with them', () => {
		const c = combineFiles([
			{
				name: 'messages.en.yaml',
				text: '# English\n\napp:\n  # Tooltip on Save\n  save: Save\n'
			},
			{ name: 'messages.cs.yaml', text: 'app:\n  save: Uložit\n' }
		]);
		const r = parseResponse(c.text);
		expect(r.value).toEqual({
			en: { app: { save: 'Save' } },
			cs: { app: { save: 'Uložit' } }
		});
		expect(r.comments).toEqual({
			'$.en.app.save': { description: 'Tooltip on Save' }
		});
		expect(c.auiText).toContain('pivot');
	});
	it("a key's notes from the files compared: once when they agree, each named when not", () => {
		const en = columnKey('en');
		const cs = columnKey('cs');
		expect(
			joinNotes([
				[en, 'Save button'],
				[cs, 'Save button']
			])
		).toBe('Save button');
		expect(
			joinNotes([
				[en, 'Save button'],
				[cs, undefined]
			])
		).toBe('Save button');
		expect(
			joinNotes([
				[en, 'Save button'],
				[cs, 'Informal']
			])
		).toBe('en: Save button\ncs: Informal');
		expect(
			joinNotes([
				[en, undefined],
				[cs, undefined]
			])
		).toBeUndefined();
	});
	it('one YAML file stays YAML', () => {
		const one = { name: 'ci.yml', text: 'on: push\n' };
		expect(combineFiles([one]).text).toBe(one.text);
	});
	it('an aui file opened with one data file is its options, and no data', () => {
		const c = combineFiles([
			{ name: 'orders.json', text: '[{ "status": "paid" }]' },
			{
				name: 'orders.aui.json',
				text: '{ "status": { "label": { "en": "State" } } }'
			}
		]);
		expect(c.sources).toEqual([{ index: 0 }]);
		expect(c.auiText).toBe('{ "status": { "label": { "en": "State" } } }');
		expect(c.parts).toBeUndefined();
	});
	it('a folder’s aui.json opened with two data files is not the comparison’s own aui file, but their folder’s', () => {
		const c = combineFiles([
			{
				name: 'aui.json',
				text: '{ "$": { "heading": "Folder" }, "id": { "label": "ID", "nope": 1 } }'
			},
			{ name: 'a.json', text: '{ "id": 1 }' },
			{ name: 'b.json', text: '{ "id": 2 }' }
		]);
		expect(c.sources).toHaveLength(2);
		expect(c.auiText ?? '').not.toContain('Folder');
		expect(c.parts).toEqual({
			'$.a': { heading: 'Folder' },
			'$.b': { heading: 'Folder' },
			id: { label: 'ID' }
		});
		expect(c.problems.map((p) => p.name)).toEqual(['aui.json']);
	});
	it('in a comparison, a file’s own aui file applies to its part: paths under its key, field names where it has them', () => {
		const files = [
			{ name: 'shop.aui.json', text: '{ "$": { "heading": "Shop" } }' },
			{ name: 'orders.json', text: '[{ "status": "paid", "id": 1 }]' },
			{
				name: 'invoices.json',
				text: '{ "issued": "2026-10-01", "rows": [{ "status": "due" }] }'
			},
			{
				name: 'orders.aui.json',
				text: '{ "status": { "label": { "en": "Order status", "cs": "Stav objednávky" } }, "$[].id": { "format": "text" } }'
			},
			{
				name: 'invoices.aui.json',
				text: '{ "$.issued": { "label": "Issued on" }, "rows[].status": { "values": { "due": { "en": "Due" } } } }'
			}
		];
		const c = combineFiles(files);
		expect(c.sources.map((s) => files[s.index].name).sort()).toEqual([
			'invoices.json',
			'orders.json'
		]);
		expect(JSON.parse(c.auiText!)).toEqual({
			$: { heading: 'Shop' }
		});
		expect(c.parts).toEqual({
			'$.orders[].status': {
				label: { en: 'Order status', cs: 'Stav objednávky' }
			},
			'$.orders[].id': { format: 'text' },
			'$.invoices.issued': { label: 'Issued on' },
			'$.invoices.rows[].status': { values: { due: { en: 'Due' } } }
		});
		expect(c.problems).toEqual([]);
	});

	it('names each compared file’s aui file that says something wrong', () => {
		const c = combineFiles([
			{ name: 'prod.json', text: '{ "a": 1 }' },
			{ name: 'test.json', text: '{ "a": 2 }' },
			{
				name: 'prod.aui.json',
				text: '{ "a": { "label": { "english": "A" } } }'
			},
			{ name: 'test.aui.json', text: '{ "a": ' }
		]);
		expect(c.problems.map((p) => p.name)).toEqual([
			'prod.aui.json',
			'test.aui.json'
		]);
	});

	describe('a comparison rule in a compared file’s own aui file', () => {
		const files = (prod: string, test?: string) => [
			{ name: 'prod.json', text: '{ "a": 1, "at": "x", "meta": { "id": 1 } }' },
			{ name: 'test.json', text: '{ "a": 2, "at": "y", "meta": { "id": 2 } }' },
			{ name: 'prod.aui.json', text: prod },
			...(test === undefined ? [] : [{ name: 'test.aui.json', text: test }])
		];
		/** Tells whether the comparison of `files` compares the field at `path` of each file. */
		const compared = (f: ReturnType<typeof files>, path: string[]) => {
			const o = openTogether(f).optionsIn('en');
			return compareRules(o, [], o.$, 1)?.(path).compared ?? true;
		};

		it('set by one file alone applies to every file, and its other options to its own', () => {
			const f = files('{ "at": { "compare": false, "label": "When" } }');
			const c = combineFiles(f);
			expect(c.parts).toEqual({
				'$.prod.at': { label: 'When' },
				at: { compare: false }
			});
			expect(c.problems).toEqual([]);
			expect(compared(f, ['at'])).toBe(false);
			expect(compared(f, ['a'])).toBe(true);
		});

		it('set alike by every file that sets it applies, written in any key order', () => {
			const f = files(
				'{ "$.meta": { "compare": { "trim": true, "ignoreCase": true } } }',
				'{ "$.meta": { "compare": { "ignoreCase": true, "trim": true } } }'
			);
			const c = combineFiles(f);
			expect(c.parts).toEqual({
				'$[].meta': { compare: { trim: true, ignoreCase: true } }
			});
			expect(c.problems).toEqual([]);
		});

		it('on a path, applies at that path of each file', () => {
			const f = files('{ "$.meta": { "compare": false } }');
			expect(compared(f, ['meta', 'id'])).toBe(false);
			expect(compared(f, ['at'])).toBe(true);
		});

		it.each([
			['its own', 'prod.aui.json'],
			['the folder’s', 'aui.json']
		])('on "$" of %s aui file, applies to all the files hold', (_, name) => {
			const rule = '{ "$": { "compare": { "tolerance": 5 } } }';
			const objects = files(rule).map((f) =>
				f.name === 'prod.aui.json' ? { ...f, name } : f
			);
			const lists = objects.map((f) =>
				isAuiFile(f.name) ? f : { ...f, text: `[${f.text}]` }
			);
			for (const f of [objects, lists]) {
				const together = openTogether(f);
				expect(together.rules).toMatchObject({ names: [name], count: 1 });
				const found = comparisonOf(
					JSON.parse(together.text),
					together.optionsIn('en')
				)!;
				expect(found.unmatched).toEqual([]);
				expect(found.changes.map((c) => c.label.at(-1))).toEqual(['at']);
			}
		});

		it('set differently by two files applies in neither, and each is told', () => {
			const f = files(
				'{ "at": { "compare": false } }',
				'{ "at": { "compare": { "trim": true } } }'
			);
			const c = combineFiles(f);
			expect(c.parts).toEqual({});
			expect(c.problems).toEqual(
				['prod.aui.json', 'test.aui.json'].map((name) => ({
					name,
					error: t('aui.errorCompareDisagrees', { pattern: 'at' })
				}))
			);
			expect(compared(f, ['at'])).toBe(true);
		});
	});
});
