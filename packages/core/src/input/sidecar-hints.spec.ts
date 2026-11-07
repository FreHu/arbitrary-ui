import { describe, expect, it } from 'vitest';
import { sidecarHints } from './sidecar-hints';

describe('sidecarHints', () => {
	const hints = '{ "status": { "label": "Status" } }';
	const labels = { cs: '{ "status": "Stav" }', de: '{ "status": "Zustand" }' };

	it('lays the labels in the reader’s language, the nearest there is, over the hints', () => {
		expect(
			sidecarHints({ hints, labels, language: 'cs-CZ' }).hints.status.label
		).toBe('Stav');
		expect(
			sidecarHints({ hints, labels, language: 'en' }).hints.status.label
		).toBe('Status');
	});

	it('reads what the schema says, and nothing from one that doesn’t parse', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const read = sidecarHints({ labels: {}, schema, language: 'en' });
		expect(Object.values(read.schemaHints ?? {})).toContainEqual(
			expect.objectContaining({ label: 'Order total' })
		);
		expect(
			sidecarHints({ labels: {}, schema: '{ nope', language: 'en' }).schemaHints
		).toBeUndefined();
	});
});
