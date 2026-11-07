import { describe, expect, it } from 'vitest';
import { SchemaCheck } from './schema-check.svelte';
import { proxied } from './schema-check-testing.svelte';

const schema = JSON.stringify({
	items: { properties: { n: { $ref: 'n.json' } } }
});

describe('SchemaCheck', () => {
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
