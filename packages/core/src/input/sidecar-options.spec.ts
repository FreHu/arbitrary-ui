import { describe, expect, it } from 'vitest';
import { sidecarOptions } from './sidecar-options';

describe('sidecarOptions', () => {
	const auiOptions = '{ "status": { "label": "Status" } }';
	const labels = { cs: '{ "status": "Stav" }', de: '{ "status": "Zustand" }' };

	it('lays the labels in the reader’s language, the nearest there is, over the options', () => {
		expect(
			sidecarOptions({
				auiOptions,
				labels,
				language: 'cs-CZ'
			}).auiOptions.status.label
		).toBe('Stav');
		expect(
			sidecarOptions({
				auiOptions,
				labels,
				language: 'en'
			}).auiOptions.status.label
		).toBe('Status');
	});

	it('reads what the schema says, and nothing from one that doesn’t parse', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const read = sidecarOptions({
			labels: {},
			schema,
			language: 'en'
		});
		expect(Object.values(read.schemaOptions ?? {})).toContainEqual(
			expect.objectContaining({ label: 'Order total' })
		);
		expect(
			sidecarOptions({
				labels: {},
				schema: '{ nope',
				language: 'en'
			}).schemaOptions
		).toBeUndefined();
	});
	it('lays the folder’s labels and the data’s own in every language over the options too', () => {
		const read = sidecarOptions({
			auiOptions: '{ "status": { "format": "chip" } }',
			labels: {},
			ownLabels: '{ "status": { "sk": "Stav objednávky" } }',
			folderLabels: [
				'{ "status": { "sk": "Stav" }, "amount": { "sk": "Suma" } }'
			],
			language: 'sk'
		});
		expect(read.auiOptions).toEqual({
			status: { format: 'chip', label: 'Stav objednávky' },
			amount: { label: 'Suma' }
		});
	});

	it('names each file beside the data that says something wrong, the rest still read', () => {
		const read = sidecarOptions({
			auiOptions: '{ "status": { "format": "nope" } }',
			labels: { cs: '{ "status": "Stav", ' },
			ownLabels: '[1]',
			folderLabels: ['{ "id": { "sk": "Kód" } }', '{ broken'],
			schema: '{ "type": ',
			schemaFiles: { 'defs/money.json': '{ nope' },
			language: 'cs',
			names: {
				data: 'orders.json',
				folderLabels: ['labels.json', '../labels.json']
			}
		});
		expect(read.problems.map((p) => p.name)).toEqual([
			'orders.hints.json',
			'orders.cs.labels.json',
			'orders.labels.json',
			'../labels.json',
			'orders.schema.json',
			'defs/money.json'
		]);
		expect(read.problems.at(-1)?.error).toMatch(
			/^isn't JSON, so it was left out: /
		);
	});

	it('says nothing of files that read cleanly', () => {
		expect(
			sidecarOptions({
				auiOptions,
				labels,
				language: 'cs',
				names: { data: 'orders.json' }
			}).problems
		).toEqual([]);
	});
});
