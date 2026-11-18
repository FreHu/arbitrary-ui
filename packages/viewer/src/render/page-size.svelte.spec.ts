import { describe, expect, it } from 'vitest';
import orders from '@arbitrary-ui/examples/01-tables/03-orders-with-exchange-rates.json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { bodyRows, renderOnce, renderView, show } from './table-testing';

describe('a page size hint', () => {
	describe('changed on the table shown', () => {
		let rerender: (props: { hints: Hints }) => Promise<void>;
		renderOnce(async () => {
			({ rerender } = await renderView(Preview, {
				value: orders,
				hints: { $: { pageSize: 50 } }
			}));
		});

		it('goes back to the default when the hint drops its size, as Reset to the original does', async () => {
			// The hint there from the start pages the table.
			await expect.poll(() => bodyRows().length).toBe(50);
			await rerender({ hints: {} });
			await expect.poll(() => bodyRows().length).toBe(25);
		});

		// On the default size the test before left.
		it('follows a hint that arrives after the table, as an example’s hints do', async () => {
			await expect.poll(() => bodyRows().length).toBe(25);
			await rerender({ hints: { $: { pageSize: 50 } } });
			await expect.poll(() => bodyRows().length).toBe(50);
		});
	});

	it('keeps the reader’s pick when other hints change', async () => {
		const { rerender } = await render(Preview, { value: orders });
		await expect.poll(() => bodyRows().length).toBe(25);
		const pager = document.querySelector<HTMLSelectElement>('select')!;
		pager.value = '50';
		pager.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.poll(() => bodyRows().length).toBe(50);
		await rerender({
			hints: { $: { sort: { by: columnKey('orderNumber'), dir: 'desc' } } }
		});
		await new Promise((r) => setTimeout(r, 100));
		expect(bodyRows()).toHaveLength(50);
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
