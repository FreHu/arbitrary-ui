import { describe, expect, it } from 'vitest';
import orders from '@arbitrary-ui/examples/01-tables/03-orders-with-exchange-rates.json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { bodyRows, show } from './table-testing';

describe('a page size hint', () => {
	it('pages a table', async () => {
		await show(orders, { $: { pageSize: 50 } });
		expect(bodyRows()).toHaveLength(50);
	});

	it('follows a hint that arrives after the table, as an example’s hints do', async () => {
		const { rerender } = await render(Preview, { value: orders });
		await expect.poll(() => bodyRows().length).toBe(25);
		await rerender({ hints: { $: { pageSize: 50 } } });
		await expect.poll(() => bodyRows().length).toBe(50);
	});

	it('pages a grouped table', async () => {
		await show(orders, {
			$: { pageSize: 50, groupBy: columnKey('orderNumber') }
		});
		await expect
			.poll(() => document.querySelectorAll('.au-grouped ~ * tbody tr').length)
			.toBe(50);
	});
});
