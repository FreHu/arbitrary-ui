import { describe, expect, it } from 'vitest';
import { sidecarHints } from './sidecar-hints';

describe('sidecarHints', () => {
	const hints = '{ "status": { "label": "Status" } }';
	const labels = { cs: '{ "status": "Stav" }', de: '{ "status": "Zustand" }' };

	it('lays the labels in the reader’s language, the nearest there is, over the hints', () => {
		expect(
			sidecarHints({
				hints,
				labels,
				language: 'cs-CZ'
			}).hints.status.label
		).toBe('Stav');
		expect(
			sidecarHints({
				hints,
				labels,
				language: 'en'
			}).hints.status.label
		).toBe('Status');
	});

	it('reads what the schema says, and nothing from one that doesn’t parse', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const read = sidecarHints({
			labels: {},
			schema,
			language: 'en'
		});
		expect(Object.values(read.schemaHints ?? {})).toContainEqual(
			expect.objectContaining({ label: 'Order total' })
		);
		expect(
			sidecarHints({
				labels: {},
				schema: '{ nope',
				language: 'en'
			}).schemaHints
		).toBeUndefined();
	});
	it('lays the folder’s labels and the data’s own in every language over the hints too', () => {
		const read = sidecarHints({
			hints: '{ "status": { "format": "chip" } }',
			labels: {},
			ownLabels: '{ "status": { "sk": "Stav objednávky" } }',
			folderLabels: [
				'{ "status": { "sk": "Stav" }, "amount": { "sk": "Suma" } }'
			],
			language: 'sk'
		});
		expect(read.hints).toEqual({
			status: { format: 'chip', label: 'Stav objednávky' },
			amount: { label: 'Suma' }
		});
	});

	it('names each file beside the data that says something wrong, the rest still read', () => {
		const read = sidecarHints({
			hints: '{ "status": { "format": "nope" } }',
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
			sidecarHints({
				hints,
				labels,
				language: 'cs',
				names: { data: 'orders.json' }
			}).problems
		).toEqual([]);
	});
});
