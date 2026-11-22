import { describe, expect, it } from 'vitest';
import wide from '@arbitrary-ui/examples/01-tables/25-wide-export.json';
import { renderOnce, show, table } from './table-testing';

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
			expect(rows[0].querySelector('td[data-key="metric_117"]')).toBeTruthy();
		});
	});

	it('keeps pinned columns rendered wherever it is scrolled', async () => {
		await show(wide, { orderId: { pinned: 'left' } });
		const box = table().closest('.scroll-box')!;
		box.scrollLeft = box.scrollWidth;
		await expect.poll(headings).toContain('metric_117');
		expect(headings()[0]).toBe('orderId');
	});
	it('keeps a column pinned right rendered, last, wherever it is scrolled', async () => {
		await show(wide, { orderId: { pinned: 'right' } });
		await expect.poll(() => headings().at(-1)).toBe('orderId');
		const box = table().closest('.scroll-box')!;
		box.scrollLeft = box.scrollWidth;
		await expect.poll(headings).toContain('metric_117');
		expect(headings().at(-1)).toBe('orderId');
	});
});
