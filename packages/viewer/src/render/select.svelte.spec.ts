import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { hintsOf, text } from './table-testing';
import './layout.css';

describe('a part selected from a document', () => {
	it('shows where it sits in the document: hints, masks and paths name it from there', async () => {
		await render(Preview, {
			value: [
				{ name: 'Mug', price: 9, code: 'sk-12345' },
				{ name: 'Pen', price: 2, code: 'sk-67890' }
			],
			path: ['data', 'products'],
			hints: hintsOf(`{
				"$.data.products[].price": { "currency": "EUR" },
				"$.data.products[].code": { "mask": "redact" }
			}`),
			format: { locale: 'en-US', timeZone: 'UTC' },
			markPaths: true
		});
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(text()).toContain('€9.00');
		expect(text()).not.toContain('sk-12345');
		const cell = [...document.querySelectorAll<HTMLElement>('[data-path]')]
			.map((el) => JSON.parse(el.dataset.path!) as unknown[])
			.find((p) => p.at(-1) === 'name');
		expect(cell).toEqual(['data', 'products', 0, 'name']);
	});
});
