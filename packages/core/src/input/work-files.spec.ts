import { describe, expect, it } from 'vitest';
import { parseDelimited } from '../infer/formats/csv';
import { parseJson } from '../infer/json';
import { combineFiles } from './combine';
import { comparisonFiles, workFiles, type WorkDoc } from './work-files';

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

	it('its folders’ aui files go in their folders as written, the data in the nearest one, so no label is lost to merging them', () => {
		const near = '{ "card": { "label": { "en": "Card" } } }';
		const far = '{ "card": { "label": "Karta", "hidden": true } }';
		const files = workFiles(
			doc({
				auiText: '{ "name": { "label": "Name" } }',
				schemaFiles: { 'common.schema.json': '{}' },
				folderAui: [
					{ path: 'data/tables/aui.json', text: near },
					{ path: 'data/aui.json', text: far }
				]
			})
		);
		expect(files).toEqual([
			{ name: 'tables/orders.csv', data: csv },
			{
				name: 'tables/orders.aui.json',
				data: '{ "name": { "label": "Name" } }'
			},
			{ name: 'aui.json', data: far },
			{ name: 'tables/aui.json', data: near },
			{ name: 'tables/common.schema.json', data: '{}' }
		]);
	});

	it('one folder’s aui file goes beside the data', () => {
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

	it('two files of one name: the second numbered', () => {
		const same = [
			{ name: 'a.json', data: '1' },
			{ name: 'a.json', data: '2' }
		];
		expect(
			comparisonFiles(
				{
					files: same,
					text: 'x',
					auiText: ''
				},
				doc({ text: 'x', value: 'x' })
			).map((f) => f.name)
		).toEqual(['a.json', 'a (2).json']);
	});
});
