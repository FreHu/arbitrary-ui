import { describe, expect, it } from 'vitest';
import { parseJson } from '../infer/json';
import { columnKey, detectShape, joinNotes, shapeFor } from '../infer/shape';
import { parseResponse } from '../infer/wire';
import { combineFiles, fileKeys } from './combine';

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

describe('combineFiles', () => {
	const prod = {
		name: 'config.prod.json',
		text: '{\n  "pool": 20,\n  "id": 12345678901234567890\n}'
	};
	const test = { name: 'config.test.json', text: '{ "pool": 5 }' };

	it('one file loads as is, no hint', () => {
		expect(combineFiles([prod])).toEqual({
			labels: {},
			text: prod.text,
			skipped: [],
			problems: [],
			sources: [{ index: 0 }]
		});
	});
	it('several files become one document keyed by name, with a pivot hint', () => {
		const c = combineFiles([prod, test]);
		const doc = parseJson(c.text) as Record<string, Record<string, unknown>>;
		expect(Object.keys(doc)).toEqual(['prod', 'test']);
		expect(doc.prod.id).toBe(12345678901234567890n);
		expect(JSON.parse(c.hints!)).toEqual({ $: { view: 'pivot' } });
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
	it('non-JSON files are skipped and reported; arrays get no pivot hint', () => {
		const c = combineFiles([prod, { name: 'notes.txt', text: 'hello' }]);
		expect(c.skipped.map((s) => s.name)).toEqual(['notes.txt']);
		expect(c.text).toBe(prod.text);
		expect(c.sources).toEqual([{ index: 0 }]);
		const lists = combineFiles([
			{ name: 'a.json', text: '[1]' },
			{ name: 'b.json', text: '[2]' }
		]);
		expect(lists.hints).toBeUndefined();
	});
	it('two files of rows are compared row by row', () => {
		// Picked newest first: the earlier name is still before.
		const c = combineFiles([
			{ name: 'prices.2026-10.csv', text: 'sku,price\nA,1\nB,3\n' },
			{ name: 'prices.2026-09.csv', text: 'sku,price\nA,1\nB,2\n' }
		]);
		expect(JSON.parse(c.hints!)).toEqual({ $: { view: 'diff' } });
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
		expect(c.hints).toBeDefined();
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
	it('one CSV file goes in as it is, checked by its shape; a file that isn’t rows is skipped', () => {
		const csv = { name: 'orders.csv', text: 'id,total\n1,5\n2,7\n' };
		expect(combineFiles([csv])).toEqual({
			labels: {},
			text: csv.text,
			skipped: [],
			problems: [],
			sources: [{ index: 0 }]
		});
		const notes = combineFiles([
			{ name: 'notes.csv', text: 'just a sentence' }
		]);
		expect(notes.text).toBe('');
		expect(notes.skipped.map((s) => s.name)).toEqual(['notes.csv']);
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
		expect(c.hints).toContain('pivot');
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
	it('labels files opened with one data file word it, and are no data', () => {
		const c = combineFiles([
			{ name: 'orders.json', text: '[{ "status": "paid" }]' },
			{ name: 'orders.cs.labels.json', text: '{ "status": "Stav" }' },
			{
				name: 'orders.labels.json',
				text: '{ "status": { "en": "State" } }'
			},
			{ name: 'labels.json', text: '{ "status": { "sk": "Stav" } }' }
		]);
		expect(c.sources).toEqual([{ index: 0 }]);
		expect(c.labels).toEqual({
			byLanguage: { cs: '{ "status": "Stav" }' },
			own: '{ "status": { "en": "State" } }',
			folders: ['{ "status": { "sk": "Stav" } }']
		});
	});
	it('in a comparison, a file’s own labels word its part: paths under its key, field names where it has them', () => {
		const files = [
			{ name: 'labels.json', text: '{ "status": { "en": "Status" } }' },
			{ name: 'orders.json', text: '[{ "status": "paid", "id": 1 }]' },
			{
				name: 'invoices.json',
				text: '{ "issued": "2026-10-01", "rows": [{ "status": "due" }] }'
			},
			{
				name: 'orders.labels.json',
				text: '{ "status": { "en": "Order status" }, "$[].id": { "cs": "Číslo" } }'
			},
			{
				name: 'orders.cs.labels.json',
				text: '{ "status": "Stav objednávky" }'
			},
			{
				name: 'invoices.labels.json',
				text: '{ "$.issued": { "en": "Issued on" }, "rows[].status": { "en": "Paid?" } }'
			}
		];
		const c = combineFiles(files);
		expect(c.sources.map((s) => files[s.index].name).sort()).toEqual([
			'invoices.json',
			'orders.json'
		]);
		expect(c.labels.folders).toEqual([files[0].text]);
		expect(JSON.parse(c.labels.own!)).toEqual({
			'$.orders[].status': {
				en: { label: 'Order status' },
				cs: { label: 'Stav objednávky' }
			},
			'$.orders[].id': { cs: { label: 'Číslo' } },
			'$.invoices.issued': { en: { label: 'Issued on' } },
			'$.invoices.rows[].status': { en: { label: 'Paid?' } }
		});
		expect(c.problems).toEqual([]);
	});

	it('names each labels file compared along that says something wrong, read as what it is', () => {
		const c = combineFiles([
			{ name: 'prod.json', text: '{ "a": 1 }' },
			{ name: 'test.json', text: '{ "a": 2 }' },
			{ name: 'prod.labels.json', text: '{ "a": "not by language" }' },
			{ name: 'test.cs.labels.json', text: '{ "a": ' },
			{ name: 'labels.json', text: '{ "a": { "cs": "A" } }' }
		]);
		expect(c.problems.map((p) => p.name)).toEqual([
			'prod.labels.json',
			'test.cs.labels.json'
		]);
	});
});
