import { describe, expect, it } from 'vitest';
import { sidecarOptions } from './sidecar-options';

describe('sidecarOptions', () => {
	const aui = '{ "status": { "label": { "en": "Status", "cs": "Stav" } } }';

	it('words the options in the reader’s language, the nearest there is', () => {
		expect(
			sidecarOptions({ aui, language: 'cs-CZ' }).auiOptions.status.label
		).toBe('Stav');
		expect(
			sidecarOptions({ aui, language: 'de' }).auiOptions.status.label
		).toBe('Status');
	});

	it('reads what the schema says, and nothing from one that doesn’t parse', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const read = sidecarOptions({ schema, language: 'en' });
		expect(Object.values(read.schemaOptions ?? {})).toContainEqual(
			expect.objectContaining({ label: 'Order total' })
		);
		expect(
			sidecarOptions({ schema: '{ nope', language: 'en' }).schemaOptions
		).toBeUndefined();
	});

	it('lays the data’s own file over its folders’, the nearest folder over the farther, option by option and culture by culture', () => {
		const read = sidecarOptions({
			aui: '{ "status": { "format": "chip", "label": { "en": "Order status" } } }',
			folders: [
				{
					path: '2026/aui.json',
					text: '{ "status": { "label": { "sk": "Stav objednávky" } }, "amount": { "currency": "CZK" } }'
				},
				{
					path: 'aui.json',
					text: '{ "status": { "label": { "sk": "Stav", "en": "Status" }, "hidden": true }, "amount": { "currency": "EUR", "label": { "sk": "Suma" } } }'
				}
			],
			language: 'sk'
		});
		expect(read.auiOptions).toEqual({
			status: { format: 'chip', label: 'Stav objednávky', hidden: true },
			amount: { currency: 'CZK', label: 'Suma' }
		});
		expect(read.problems).toEqual([]);
	});

	it('names each file beside the data that says something wrong, the rest still read', () => {
		const read = sidecarOptions({
			aui: '{ "status": { "format": "nope" } }',
			folders: [
				{ path: 'aui.json', text: '{ "$.id": { "label": "Kód" } }' },
				{ path: '../aui.json', text: '{ broken' }
			],
			schema: '{ "type": ',
			schemaFiles: { 'defs/money.json': '{ nope' },
			language: 'cs',
			names: { data: 'orders.json' }
		});
		expect(read.problems.map((p) => p.name)).toEqual([
			'../aui.json',
			'aui.json',
			'orders.aui.json',
			'orders.schema.json',
			'defs/money.json'
		]);
		expect(read.problems.at(-1)?.error).toMatch(
			/^isn't JSON, so it was left out: /
		);
	});

	it('says nothing of files that read cleanly', () => {
		expect(
			sidecarOptions({ aui, language: 'cs', names: { data: 'orders.json' } })
				.problems
		).toEqual([]);
	});
});
