import { describe, expect, it } from 'vitest';
import wide from '@arbitrary-ui/examples/fixtures/wide-export.json';
import { renderOnce, show, table } from '../table-testing';
import { render } from 'vitest-browser-svelte';
import Preview from '../Preview.svelte';

const headings = () =>
	[...table().querySelectorAll<HTMLElement>('thead th[data-key]')].map(
		(th) => th.dataset.key
	);

describe('a wide table', () => {
	describe('scrolled', () => {
		renderOnce(() => show(wide));

		it('renders the columns near the view, not all 120', () => {
			const keys = headings();
			expect(keys[0]).toBe('orderId');
			expect(keys.length).toBeLessThan(40);
			// Spacers keep the full width, so the scrollbar spans every column.
			const box = table().closest('.scroll-box')!;
			expect(box.scrollWidth).toBeGreaterThan(10_000);
		});

		it('renders the last columns once scrolled to the end, in every row', async () => {
			const box = table().closest('.scroll-box')!;
			box.scrollLeft = box.scrollWidth;
			await expect.poll(headings).toContain('metric_117');
			expect(headings()).not.toContain('orderId');
			const rows = table().querySelectorAll('tbody tr');
			expect(
				rows[0].querySelector('.au-td[data-key="metric_117"]')
			).toBeTruthy();
		});
	});

	it('shows a value found in a column out of view, and one back at the start', async () => {
		const cell = (row: number, key: string) =>
			table().querySelector(
				`.au-td[data-path='${JSON.stringify([row, key])}']`
			);
		/** Tells whether the cell is inside the table's box, side to side. */
		const inView = (row: number, key: string) => {
			const box = table().closest('.scroll-box')!.getBoundingClientRect();
			const at = cell(row, key)?.getBoundingClientRect();
			return !!at && at.left >= box.left - 1 && at.right <= box.right + 1;
		};
		const { rerender } = await render(Preview, { value: wide });
		await expect.poll(headings).toContain('orderId');
		expect(cell(3, 'metric_117')).toBeNull();
		await rerender({ reveal: { path: [3, 'metric_117'], seq: 1 } });
		await expect.poll(() => inView(3, 'metric_117')).toBe(true);
		await rerender({ reveal: { path: [0, 'orderId'], seq: 2 } });
		await expect.poll(() => inView(0, 'orderId')).toBe(true);
	});

	it('keeps pinned columns rendered wherever it is scrolled', async () => {
		await show(wide, { orderId: { pinned: 'start' } });
		const box = table().closest('.scroll-box')!;
		box.scrollLeft = box.scrollWidth;
		await expect.poll(headings).toContain('metric_117');
		expect(headings()[0]).toBe('orderId');
	});
	it('keeps a column pinned right rendered, last, wherever it is scrolled', async () => {
		await show(wide, { orderId: { pinned: 'end' } });
		await expect.poll(() => headings().at(-1)).toBe('orderId');
		const box = table().closest('.scroll-box')!;
		box.scrollLeft = box.scrollWidth;
		await expect.poll(headings).toContain('metric_117');
		expect(headings().at(-1)).toBe('orderId');
	});
});
