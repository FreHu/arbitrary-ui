import { describe, expect, it } from 'vitest';
import orders from '@arbitrary-ui/examples/options-and-schemas/totals-across-currencies.json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { render } from 'vitest-browser-svelte';
import Preview from '../Preview.svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { bodyRows, renderOnce, renderView, show } from '../table-testing';

describe('a page size option', () => {
	describe('changed on the table shown', () => {
		let rerender: (props: { auiOptions: AuiOptions }) => Promise<void>;
		renderOnce(async () => {
			({ rerender } = await renderView(Preview, {
				value: orders,
				auiOptions: { $: { pageSize: 50 } }
			}));
		});

		it('goes back to the default when the option drops its size, as Reset to original does', async () => {
			// The option there from the start pages the table.
			await expect.poll(() => bodyRows().length).toBe(50);
			await rerender({ auiOptions: {} });
			await expect.poll(() => bodyRows().length).toBe(25);
		});

		// On the default size the test before left.
		it('follows an option that arrives after the table, as an example’s options do', async () => {
			await expect.poll(() => bodyRows().length).toBe(25);
			await rerender({ auiOptions: { $: { pageSize: 50 } } });
			await expect.poll(() => bodyRows().length).toBe(50);
		});
	});

	it('keeps the reader’s pick when other options change', async () => {
		const { rerender } = await render(Preview, { value: orders });
		await expect.poll(() => bodyRows().length).toBe(25);
		const pager = document.querySelector<HTMLSelectElement>('select')!;
		pager.value = '50';
		pager.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.poll(() => bodyRows().length).toBe(50);
		await rerender({
			auiOptions: {
				$: { sort: [{ by: columnKey('orderNumber'), dir: 'desc' }] }
			}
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
