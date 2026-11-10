import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import StructureView from './StructureView.svelte';
import './layout.css';

const heads = () =>
	[...document.querySelectorAll('.au-structure-box > div:first-child')].map(
		(h) => h.textContent?.replace(/\s+/g, ' ').trim()
	);

describe('StructureView', () => {
	it('draws a list of objects as one box, its fields summed up', async () => {
		await page.viewport(1200, 800);
		const rows = Array.from({ length: 1000 }, (_, i) => ({
			id: i,
			status: ['paid', 'shipped'][i % 2],
			...(i % 200 ? {} : { coupon: `C${i}` }),
			lines: [{ sku: 'a' }]
		}));
		await render(StructureView, { value: { orders: rows } });
		await expect
			.poll(heads)
			.toEqual(['$ object', 'orders 1,000 items', 'lines 1,000 items']);
		await expect.element(page.getByText('0 to 999')).toBeInTheDocument();
		await expect.element(page.getByText('paid · shipped')).toBeInTheDocument();
		// 5 of 1,000 orders have a coupon.
		await expect.element(page.getByText('<1%')).toBeInTheDocument();
	});

	it('opens a closed row into its box, and puts it away again', async () => {
		await page.viewport(1200, 800);
		// Past the first levels drawn: 30 boxes at the top, each with a nested object.
		const value = Object.fromEntries(
			Array.from({ length: 30 }, (_, i) => [
				`kind${i}`,
				{ inner: { deeper: i } }
			])
		);
		await render(StructureView, { value });
		await expect.poll(() => heads().length).toBe(25);
		// A row of the second level, whose box isn't drawn.
		const opener = document.querySelector<HTMLButtonElement>(
			'button[aria-expanded="false"]'
		)!;
		opener.click();
		await expect.poll(() => heads().length).toBe(26);
		expect(opener.getAttribute('aria-expanded')).toBe('true');
		opener.click();
		await expect.poll(() => heads().length).toBe(25);
	});
});
