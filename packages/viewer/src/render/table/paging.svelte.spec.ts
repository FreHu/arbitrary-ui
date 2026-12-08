import { describe, expect, it } from 'vitest';
import orders from '@arbitrary-ui/examples/options-and-schemas/totals-across-currencies.json';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Paging } from '../context';
import Preview from '../Preview.svelte';
import { bodyRows } from '../table-testing';

const paging = (p: Partial<Paging> = {}): Paging => ({
	controls: 'both',
	...p
});
const above = () =>
	document.querySelectorAll('.au-table-toolbar .pager').length;
const below = () => document.querySelectorAll('.pager-row .pager').length;

/** Starts the orders table with a page of ten rows. */
async function tenRows() {
	const shown = await render(Preview, {
		value: orders,
		paging: paging({ pageSize: 10 })
	});
	await expect.poll(() => bodyRows().length).toBe(10);
	return shown;
}

describe('the reader’s default page size', () => {
	it('moves tables the reader hasn’t resized when it changes', async () => {
		const { rerender } = await tenRows();
		await rerender({ paging: paging({ pageSize: 50 }) });
		await expect.poll(() => bodyRows().length).toBe(50);
		await rerender({ paging: paging() });
		await expect.poll(() => bodyRows().length).toBe(25);
	});

	it('leaves a table the reader resized alone', async () => {
		const { rerender } = await tenRows();
		const size = document.querySelector<HTMLSelectElement>('select')!;
		size.value = '50';
		size.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.poll(() => bodyRows().length).toBe(50);
		await rerender({ paging: paging({ pageSize: 25 }) });
		await new Promise((r) => setTimeout(r, 100));
		expect(bodyRows()).toHaveLength(50);
	});

	it('yields to a table’s own pageSize option', async () => {
		await render(Preview, {
			value: orders,
			auiOptions: { $: { pageSize: 15 } },
			paging: paging({ pageSize: 50 })
		});
		await expect.poll(() => bodyRows().length).toBe(15);
	});
});

// Each case of the placement is pager-places.spec.ts's: here, that each input reaches it.
describe('where the page controls sit', () => {
	it('below by default', async () => {
		await render(Preview, { value: orders });
		await expect.poll(below).toBe(1);
		expect(above()).toBe(0);
	});

	it('above and below where the reader picks both', async () => {
		await render(Preview, { value: orders, paging: paging() });
		await expect.poll(above).toBe(1);
		expect(below()).toBe(1);
	});

	it('where the table’s pager option says, over the reader’s pick', async () => {
		await render(Preview, {
			value: orders,
			auiOptions: { $: { pager: 'bottom' } },
			paging: paging({ controls: 'top' })
		});
		await expect.poll(below).toBe(1);
		expect(above()).toBe(0);
	});

	it('only below, a table that fits one page still shows its row count', async () => {
		await render(Preview, {
			value: orders.slice(0, 40),
			paging: paging({ controls: 'bottom', pageSize: 50 })
		});
		await expect.poll(below).toBe(1);
		expect(above()).toBe(0);
	});

	it('only above, the search covers them, so the page buttons sit below meanwhile', async () => {
		await render(Preview, {
			value: orders,
			paging: paging({ controls: 'top' })
		});
		await expect.poll(above).toBe(1);
		expect(below()).toBe(0);
		await page.getByRole('button', { name: 'Search items' }).click();
		await expect.poll(below).toBe(1);
		expect(above()).toBe(0);
	});
});
