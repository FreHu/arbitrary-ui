// A document that is one table, in a host the viewer fills, runs edge to edge: no padding, no frame.
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

const rows = [
	{ sku: 'A-1', price: 10 },
	{ sku: 'B-2', price: 20 }
];

/** Renders `value` with the root's class, and reads the frame of its first table and the root's padding. */
async function frame(value: unknown, className: string) {
	const { container } = await render(Preview, {
		value,
		class: `${className} padded`
	});
	await expect
		.poll(() => container.querySelector('.au-table-box'))
		.toBeTruthy();
	const box = container.querySelector('.au-table-box') as HTMLElement;
	const root = container.querySelector('.au-root') as HTMLElement;
	return {
		border: getComputedStyle(box).borderTopWidth,
		padding: getComputedStyle(root).paddingLeft
	};
}

describe('a lone table', () => {
	// The padding a host gives the viewer's root, in the layer ValueViewer gives it there.
	const style = document.createElement('style');
	style.textContent =
		'@layer components { .au-root.padded { padding: 16px; } }';
	document.head.append(style);

	it('runs edge to edge where the viewer fills the window', async () => {
		expect(await frame(rows, 'fills')).toEqual({
			border: '0px',
			padding: '0px'
		});
	});

	it('keeps its frame and padding on a page of someone else', async () => {
		const shown = await frame(rows, '');
		expect(shown.border).not.toBe('0px');
		expect(shown.padding).toBe('16px');
	});

	it('changes nothing where the table sits beside other content', async () => {
		const value = { shop: 'Brno', items: rows };
		expect(await frame(value, 'fills')).toEqual(await frame(value, ''));
	});
});
