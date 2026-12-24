import { describe, expect, it } from 'vitest';
import { proxied } from '../schema-check-testing.svelte';
import { QuerySelect } from './query-select.svelte';

describe('QuerySelect', () => {
	it('runs over the text it is handed where a host holds that in deep state', async () => {
		const select = new QuerySelect();
		const text = '{ "rows": [{ "n": 1 }, { "n": 2 }] }';
		const { value: source } = proxied({ text }, {});
		select.run(
			JSON.parse(text),
			'$.rows[*].n',
			{},
			[],
			source as { text: string }
		);
		await expect.poll(() => select.result).toBeTruthy();
		expect(select.result!.result).toMatchObject({
			matches: [{ value: 1 }, { value: 2 }]
		});
		select.stop();
	});
});
