import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { auiOf, show } from './table-testing';
import ValueViewer from '../ValueViewer.svelte';
import './layout.css';

/** Holds the reader's display settings, numbers written as in German: 1.200, not 1,200. */
const german = {
	auiOptions: {},
	format: { locale: 'de-DE', timeZone: 'UTC' },
	theme: '',
	css: '',
	language: 'en'
};
const rows = Array.from({ length: 1200 }, (_, i) => ({
	id: i,
	hours: i < 3 ? i : 'soon'
}));

describe("counts in the reader's number format", () => {
	it('a total says how many values it left out', async () => {
		await show(
			rows,
			auiOf(JSON.stringify({ hours: { aggregate: 'sum' } })),
			german.format
		);
		const total = () =>
			document.querySelector<HTMLElement>('.au-tf.total[data-key="hours"]')
				?.dataset.tooltip;
		await expect.poll(total).toContain('1.197 values');
	});

	it('the structure counts a list’s items', async () => {
		await page.viewport(1200, 800);
		await render(ValueViewer, {
			value: { orders: rows },
			view: 'structure',
			settings: german
		});
		const heads = () =>
			[...document.querySelectorAll('.au-structure-box > div:first-child')].map(
				(h) => h.textContent?.replace(/\s+/g, ' ').trim()
			);
		await expect.poll(heads).toContain('orders 1.200 items');
	});

	it('the outline’s find counts its matches', async () => {
		await page.viewport(1200, 800);
		await render(ValueViewer, {
			value: { orders: rows },
			view: 'outline',
			settings: german
		});
		await page.getByRole('searchbox').fill('soon');
		await expect
			.poll(() => document.querySelector('.au-find-status')?.textContent)
			.toContain('1.197');
	});
});
