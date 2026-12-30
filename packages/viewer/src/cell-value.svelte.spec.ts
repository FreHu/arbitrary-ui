import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '@arbitrary-ui/shipped/layout.css';
import ValueViewer from './ValueViewer.svelte';
import { touchScreen } from './render/touch-testing';

const orders = [
	{ id: 1, total: 12.5, lines: [{ sku: 'a' }] },
	{ id: 2, total: 40, lines: [{ sku: 'b' }, { sku: 'c' }] }
];

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('a cell’s --value on a phone %s', (_, width, height) => {
	it('is its number, a list of objects’ by how many it holds', async () => {
		await touchScreen();
		await page.viewport(width, height);
		await render(ValueViewer, {
			value: orders,
			settings: {
				auiOptions: { lines: { scale: 'shade' }, total: { scale: 'bar' } },
				format: { locale: 'en-US' },
				theme: '',
				css: '',
				language: 'en'
			}
		});
		const values = (column: string) =>
			[
				...document.querySelectorAll<HTMLElement>(
					`.au-td[data-key="${column}"]`
				)
			].map((td) => td.style.getPropertyValue('--value'));
		await expect.poll(() => values('total')).toEqual(['12.5', '40']);
		expect(values('lines')).toEqual(['1', '2']);
	});
});
