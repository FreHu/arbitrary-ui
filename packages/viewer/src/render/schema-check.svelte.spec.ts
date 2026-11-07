import { describe, expect, it } from 'vitest';
import { SchemaCheck } from './schema-check.svelte';
import { proxied } from './schema-check-testing.svelte';

const schema = JSON.stringify({
	items: { properties: { n: { $ref: 'n.json' } } }
});

describe('SchemaCheck', () => {
	it('checks the text it is handed for the value, and a field of it (an exported page’s JSON)', async () => {
		const check = new SchemaCheck();
		const files = { 'n.json': JSON.stringify({ type: 'number' }) };
		// No value at all: the worker reads the document from the text.
		check.run(undefined, schema, files, { text: '[{ "n": "x" }, { "n": 1 }]' });
		await expect.poll(() => check.result?.total, { timeout: 5000 }).toBe(1);
		check.run(undefined, schema, files, {
			text: '{ "title": "t", "value": [{ "n": 1 }, { "n": "a" }, { "n": "b" }] }',
			key: 'value'
		});
		await expect.poll(() => check.result?.total, { timeout: 5000 }).toBe(2);
		check.stop();
	});

	it('checks a document a host holds in deep state: the proxies are copied, not refused', async () => {
		const check = new SchemaCheck();
		const { value, files } = proxied([{ n: 'x' }], {
			'n.json': JSON.stringify({ type: 'number' })
		});
		check.run(value, schema, files);
		// A worker starts slowly while the whole suite runs.
		await expect.poll(() => check.result?.total, { timeout: 5000 }).toBe(1);
		expect([...(check.result?.at.keys() ?? [])]).toEqual(['["0","n"]']);
		check.stop();
	});
});
