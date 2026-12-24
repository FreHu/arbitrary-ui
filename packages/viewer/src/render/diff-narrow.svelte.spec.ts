// A comparison where the table is wider than the screen: what a cell held and what it holds are seen
// together, in the page and in the plain copy of an exported one.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { plainPage } from '../export/plain-page';
import Preview from './Preview.svelte';
import './layout.css';

const value = {
	September: [
		{ sku: 'LMP-1', name: 'Desk lamp', price: 49.9 },
		{ sku: 'CHR-2', name: 'Office chair', price: 249 },
		{ sku: 'SHF-3', name: 'Bookshelf', price: 159 }
	],
	October: [
		{ sku: 'LMP-1', name: 'Desk lamp', price: 44.9 },
		{ sku: 'CHR-2', name: 'Office chair', price: 269 },
		{ sku: 'HOK-4', name: 'Headphone hook', price: 14.9 }
	]
};
const auiOptions = parseAui(
	JSON.stringify({ $: { view: 'diff', compare: { by: 'sku' } } })
).auiOptions;

/** Finds where the text `words` is drawn inside `el`. */
function drawn(el: Element, words: string): DOMRect {
	const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	for (let node = walk.nextNode(); node; node = walk.nextNode()) {
		const at = node.textContent!.indexOf(words);
		if (at < 0) continue;
		const range = document.createRange();
		range.setStart(node, at);
		range.setEnd(node, at + words.length);
		return range.getBoundingClientRect();
	}
	throw new Error(`no ${words} drawn`);
}

/** Says `now` is under `was`, or beside it on one line. */
const under = (was: DOMRect, now: DOMRect) => now.top >= was.bottom - 1;

const WIDTHS = [
	{ width: 360, stacked: true },
	{ width: 1200, stacked: false }
];

describe.each(WIDTHS)('a comparison $width px wide', ({ width, stacked }) => {
	it('shows what a changed cell held and what it holds, both on screen', async () => {
		await page.viewport(width, 800);
		await render(Preview, { value, auiOptions, format: { locale: 'en' } });
		const row = () =>
			[...document.querySelectorAll('.au-table tbody tr')].find((tr) =>
				tr.textContent?.includes('CHR-2')
			);
		await expect.poll(row).toBeTruthy();
		const cell = row()!.querySelector('td[data-key="price"]')!;
		const right = document
			.querySelector('.au-table-box')!
			.getBoundingClientRect().right;
		const was = drawn(cell, '249.00');
		await expect.poll(() => under(was, drawn(cell, '269.00'))).toBe(stacked);
		expect(drawn(cell, '269.00').right).toBeLessThanOrEqual(right);
		// An ID stays on its line.
		const sku = row()!.querySelector('td[data-key="sku"]')!;
		expect(drawn(sku, 'CHR-2').height).toBeLessThan(30);
	});

	it('does the same in the plain copy', async () => {
		await page.viewport(width, 800);
		const copy = document.createElement('div');
		copy.innerHTML = plainPage({
			title: 't',
			value,
			auiOptions,
			format: { locale: 'en' },
			theme: '',
			css: '',
			language: 'en'
		});
		document.body.append(copy);
		onTestFinished(() => copy.remove());
		const cell = [...copy.querySelectorAll('td')].find((td) =>
			td.textContent?.includes('269.00')
		)!;
		const was = drawn(cell, '249.00');
		const now = drawn(cell, '269.00');
		expect(under(was, now)).toBe(stacked);
		expect(now.right).toBeLessThanOrEqual(
			copy.querySelector('.t')!.getBoundingClientRect().right
		);
	});
});
