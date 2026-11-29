import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

describe("a host's notes on keys, marked beside them", () => {
	it('marks the key, its note on hover, and joins two notes on one key', async () => {
		await render(Preview, {
			value: {
				title: 'Mug',
				canonical: 'https://shop.test/mugs',
				alternates: [{ hreflang: 'cs', href: 'https://shop.test/cs/hrnek' }]
			},
			keyNotes: [
				{ path: ['canonical'], text: 'Names another address.' },
				{ path: ['alternates'], text: 'No x-default.' },
				{ path: ['alternates'], text: 'None points here.' }
			]
		});
		await expect.element(page.getByText('Mug')).toBeVisible();
		const marked = [...document.querySelectorAll<HTMLElement>('.au-key-note')];
		const tips = marked.map(
			(el) =>
				el.closest('[data-tooltip]')?.getAttribute('data-tooltip')
				?? el.dataset.tooltip
		);
		expect(marked).toHaveLength(2);
		expect(tips.join(' | ')).toContain('Names another address.');
		expect(tips.join(' | ')).toMatch(/No x-default\.[\s\S]*None points here\./);
		expect(document.querySelector('.au-repeated')).toBeNull();
	});

	it('says a note on the document itself in a line above its fields', async () => {
		await render(Preview, {
			value: { description: 'A mug.' },
			keyNotes: [{ path: [], text: 'No title.' }]
		});
		await expect.element(page.getByText('No title.')).toBeVisible();
		expect(
			document.querySelector('.au-object > p.au-key-note')?.textContent?.trim()
		).toBe('No title.');
	});
});
