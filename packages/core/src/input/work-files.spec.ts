import { describe, expect, it } from 'vitest';
import { parseDelimited } from '../infer/csv';
import { workFiles, type WorkDoc } from './work-files';

const csv = 'name,card\nAnn,4111111111111111\nBob,5500005555555559\n';
const doc = (over: Partial<WorkDoc> = {}): WorkDoc => ({
	name: 'orders.csv',
	text: csv,
	value: parseDelimited(csv).rows,
	hints: {},
	hintsText: '',
	css: '',
	schema: '',
	schemaFiles: {},
	labels: {},
	...over
});
const names = (d: WorkDoc) => workFiles(d).map((f) => f.name);

describe('workFiles', () => {
	it('the data as written, and beside it only what has content, by the names the app reads', () => {
		expect(workFiles(doc())).toEqual([{ name: 'orders.csv', data: csv }]);
		expect(
			names(
				doc({
					hintsText: '{ "card": { "label": "Card" } }',
					css: '.au-root { color: red }',
					schema: '{ "$ref": "common.schema.json" }',
					schemaFiles: { 'common.schema.json': '{}' },
					labels: { cs: '{ "name": "Jméno" }', sk: '  ' }
				})
			)
		).toEqual([
			'orders.csv',
			'orders.hints.json',
			'orders.css',
			'orders.schema.json',
			'orders.cs.labels.json',
			'common.schema.json'
		]);
	});

	it('masked data goes masked, as JSON, the hints beside it renamed to match', () => {
		const hintsText = '{ "card": { "mask": "ends" } }';
		const files = workFiles(
			doc({ hints: { card: { mask: 'ends' } }, hintsText })
		);
		expect(files.map((f) => f.name)).toEqual([
			'orders.json',
			'orders.hints.json'
		]);
		const data = files[0].data as string;
		expect(data).not.toContain('4111111111111111');
		expect(JSON.parse(data)).toEqual([
			{ name: 'Ann', card: expect.stringMatching(/^•+1111$/) },
			{ name: 'Bob', card: expect.stringMatching(/^•+5559$/) }
		]);
	});
});
