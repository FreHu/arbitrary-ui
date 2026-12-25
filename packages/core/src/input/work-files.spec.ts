import { describe, expect, it } from 'vitest';
import { parseDelimited } from '../infer/formats/csv';
import { parseJson } from '../infer/json';
import { combineFiles } from './combine';
import {
	comparisonFiles,
	workFiles,
	workFilesWith,
	type WorkDoc
} from './work-files';
import { readBeside } from './read-beside';
import { schemaLeftOut } from './schema-note';
import { install } from '../plugins';

const csv = 'name,card\nAnn,4111111111111111\nBob,5500005555555559\n';
const doc = (over: Partial<WorkDoc> = {}): WorkDoc => ({
	name: 'orders.csv',
	text: csv,
	value: parseDelimited(csv).rows,
	auiOptions: {},
	auiText: '',
	css: '',
	schema: '',
	schemaFiles: {},
	...over
});
const names = (d: WorkDoc) => workFiles(d).map((f) => f.name);

describe('workFiles', () => {
	it('the data as written, and beside it only what has content, by the names the app reads', () => {
		expect(workFiles(doc())).toEqual([{ name: 'orders.csv', data: csv }]);
		expect(
			names(
				doc({
					auiText: '{ "card": { "label": "Card" } }',
					css: '.au-root { color: red }',
					schema: '{ "$ref": "common.schema.json" }',
					schemaFiles: { 'common.schema.json': '{}' }
				})
			)
		).toEqual([
			'orders.csv',
			'orders.aui.json',
			'orders.css',
			'orders.schema.json',
			'common.schema.json'
		]);
	});

	it('its folder’s aui file goes beside the data as written, so no label is lost to merging it', () => {
		const folder = '{ "card": { "label": "Karta", "hidden": true } }';
		const files = workFiles(
			doc({
				auiText: '{ "name": { "label": "Name" } }',
				schemaFiles: { 'common.schema.json': '{}' },
				folderAui: [{ path: 'data/tables/aui.json', text: folder }]
			})
		);
		expect(files).toEqual([
			{ name: 'orders.csv', data: csv },
			{ name: 'orders.aui.json', data: '{ "name": { "label": "Name" } }' },
			{ name: 'aui.json', data: folder },
			{ name: 'common.schema.json', data: '{}' }
		]);
	});

	it('a schema its folder’s aui file names goes under the data’s name, which is read before that one', async () => {
		const files = workFiles(
			doc({
				schema: '{ "title": "Shared" }',
				folderAui: [
					{ path: 'aui.json', text: '{ "$": { "schema": "shop.json" } }' }
				]
			})
		);
		const unzipped = new Map(files.map((f) => [f.name, f.data as string]));
		const read = await readBeside(
			{ read: (p) => Promise.resolve(unzipped.get(p)) },
			'orders.csv'
		);
		expect(read.schema).toBe('{ "title": "Shared" }');
		expect(
			schemaLeftOut({ name: 'orders.csv', text: csv, ...read }, read)
		).toBeUndefined();
	});

	it('a folder’s aui file at the top goes beside the data too', () => {
		expect(
			names(doc({ folderAui: [{ path: 'tables/aui.json', text: '{}' }] }))
		).toEqual(['orders.csv', 'aui.json']);
	});

	it('masked data goes masked, as JSON, the options beside it renamed to match', () => {
		const auiText = '{ "card": { "mask": "ends" } }';
		const files = workFiles(
			doc({ auiOptions: { card: { mask: 'ends' } }, auiText })
		);
		expect(files.map((f) => f.name)).toEqual([
			'orders.json',
			'orders.aui.json'
		]);
		const data = files[0].data as string;
		expect(data).not.toContain('4111111111111111');
		expect(JSON.parse(data)).toEqual([
			{ name: 'Ann', card: expect.stringMatching(/^•+1111$/) },
			{ name: 'Bob', card: expect.stringMatching(/^•+5559$/) }
		]);
	});
});

describe('comparisonFiles', () => {
	const v1 = '{ "a": 1 }';
	const v2 = '{ "a": 2 }';
	const files = [
		{ name: 'config.v1.json', data: v1 },
		{ name: 'config.v1.aui.json', data: '{ "a": { "label": "A" } }' },
		{ name: 'config.v2.json', data: new TextEncoder().encode(v2) }
	];
	const combined = combineFiles([
		{ name: 'config.v1.json', text: v1 },
		{ name: 'config.v2.json', text: v2 }
	]);
	const comparison = {
		files,
		text: combined.text,
		auiText: combined.auiText!
	};
	const shown = (over: Partial<WorkDoc> = {}) =>
		doc({
			name: 'config.v1 + config.v2.json',
			text: combined.text,
			value: parseJson(combined.text),
			auiText: combined.auiText,
			...over
		});

	it('each file compared, with what was opened beside it, as read', () => {
		expect(comparisonFiles(comparison, shown())).toEqual(files);
	});

	it('the combined document once the data, options or CSS changed, or a mask hides something', () => {
		for (const over of [
			{ text: `${combined.text} ` },
			{ auiText: '{}' },
			{ css: 'td { color: red }' },
			{ auiOptions: { '$.v1.a': { mask: 'redact' as const } } }
		]) {
			const got = comparisonFiles(comparison, shown(over));
			expect(got).toEqual(workFiles(shown(over)));
			expect(got[0].name).toBe('config.v1 + config.v2.json');
		}
	});

	it.each([
		[
			'two files of one name: the second numbered',
			['a.json', 'a.json'],
			['a.json', 'a (2).json']
		],
		[
			// Or the zip would hold one of the two.
			'numbered past a name another file has',
			['a.json', 'a.json', 'a (2).json'],
			['a.json', 'a (3).json', 'a (2).json']
		]
	])('%s', (_, named, zipped) => {
		const same = named.map((name, i) => ({ name, data: String(i) }));
		expect(
			comparisonFiles(
				{ files: same, text: 'x', auiText: '' },
				doc({ text: 'x', value: 'x' })
			).map((f) => f.name)
		).toEqual(zipped);
	});
});

describe('a document a mask on "$" hides whole', () => {
	it('goes as the mask, with nothing beside it that tells what it holds', () => {
		const files = workFiles(
			doc({
				auiText: '{ "$": { "mask": "redact", "notes": { "Ann": "Left" } } }',
				auiOptions: {
					$: { mask: 'redact', heading: 'Orders', notes: { Ann: 'Left' } },
					name: { label: 'Ann or Bob' }
				},
				folderAui: [
					{ path: 'aui.json', text: '{ "name": { "label": "Ann" } }' }
				],
				schema:
					'{ "items": { "properties": { "name": { "enum": ["Ann"] } } } }',
				css: 'td { color: red }'
			})
		);
		expect(files.map((f) => f.name)).toEqual([
			'orders.json',
			'orders.aui.json',
			'orders.css'
		]);
		expect(files[0].data).toBe('"••••••••"\n');
		expect(parseJson(String(files[1].data))).toEqual({
			$: { mask: 'redact', heading: 'Orders' }
		});
	});
});

describe('workFiles of a file read from its bytes', () => {
	install({
		name: 'tunes',
		files: [
			{
				extensions: ['.tune'],
				mime: 'audio/x-tune',
				document: () => ({}),
				companion: { extension: '.lrc', join: (d) => d }
			}
		]
	});
	const original = new Uint8Array([80, 65, 82, 49, 0, 21]);
	const value = { rows: [{ card: '4111111111111111' }] };
	const bytes = (over: Partial<WorkDoc> = {}) =>
		doc({
			name: 'song.tune',
			text: JSON.stringify(value),
			value,
			original,
			...over
		});

	it('its own bytes under its own name, not the JSON they read as', () => {
		expect(workFiles(bytes())).toEqual([{ name: 'song.tune', data: original }]);
	});

	it('never those bytes once a mask hides a value in them, and never JSON under their name', () => {
		const files = workFiles(
			bytes({ auiOptions: { card: { mask: 'redact' } } })
		);
		expect(files.map((f) => f.name)).toEqual(['song.json']);
		expect(files[0].data).not.toContain('4111111111111111');
	});

	it('with the file beside it that joins its document: a song’s lyrics', async () => {
		const { files } = await workFilesWith(bytes(), {
			files: ['song.tune', 'song.lrc'],
			read: (path) => Promise.resolve(new TextEncoder().encode(path))
		});
		expect(files.map((f) => f.name)).toEqual(['song.tune', 'song.lrc']);
	});
});
