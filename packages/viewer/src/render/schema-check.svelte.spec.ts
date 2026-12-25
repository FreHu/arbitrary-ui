import { describe, expect, it } from 'vitest';
import { checkOnce, SchemaCheck } from './schema-check.svelte';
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
		await expect.poll(() => check.result?.total).toBe(1);
		check.run(undefined, schema, files, {
			text: '{ "title": "t", "value": [{ "n": 1 }, { "n": "a" }, { "n": "b" }] }',
			key: 'value'
		});
		await expect.poll(() => check.result?.total).toBe(2);
		check.stop();
	});

	it('a schema that isn’t JSON leaves the data unchecked, with the reason, not clean', async () => {
		const check = new SchemaCheck();
		check.run([{ n: 'x' }], '{ "type": ');
		await expect
			.poll(() =>
				check.unchecked === 'lost' ? 'lost' : check.unchecked?.reason
			)
			.toBeTruthy();
		expect(check.unchecked).not.toBe('lost');
		expect(check.result?.total).toBe(0);
		check.run([{ n: 'x' }], JSON.stringify({ items: { type: 'number' } }));
		await expect.poll(() => check.result?.total).toBe(1);
		expect(check.unchecked).toBeUndefined();
		check.stop();
	});

	it('checks a document a host holds in deep state: the proxies are copied, not refused', async () => {
		const check = new SchemaCheck();
		const { value, files } = proxied([{ n: 'x' }], {
			'n.json': JSON.stringify({ type: 'number' })
		});
		check.run(value, schema, files);
		// A worker starts slowly while the whole suite runs.
		await expect.poll(() => check.result?.total).toBe(1);
		expect([...(check.result?.at.keys() ?? [])]).toEqual(['["0","n"]']);
		check.stop();
	});

	it('checks the text it is handed where a host holds the schema’s files in deep state', async () => {
		const check = new SchemaCheck();
		const { value, files } = proxied(
			{ text: '[{ "n": "x" }]' },
			{ 'n.json': JSON.stringify({ type: 'number' }) }
		);
		check.run(undefined, schema, files, value as { text: string });
		await expect.poll(() => check.result?.total).toBe(1);
		expect(check.unchecked).toBeUndefined();
		check.stop();
	});
});

describe('checkOnce', () => {
	it('counts the values that break the schema, or says why it can’t', async () => {
		const schema = '{"items":{"type":"integer","maximum":5}}';
		expect(await checkOnce([1, 7.5, 9], schema)).toEqual({ broken: 2 });
		const { value, files } = proxied([1, 'x'], {
			'n.json': '{"type":"number"}'
		});
		expect(
			await checkOnce(value, '{"items":{"$ref":"n.json"}}', files)
		).toEqual({ broken: 1 });
		expect(await checkOnce([], '{ nope')).toHaveProperty('unchecked');
	});
});
