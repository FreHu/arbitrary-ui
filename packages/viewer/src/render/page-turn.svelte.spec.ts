import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Formatted } from '@arbitrary-ui/core/infer/values';
import CounterTesting from './CounterTesting.svelte';
import { bodyRows, show, withPlugin } from './table-testing';

// What a reader did to a row stays with that row: the next page's rows, drawn where the last page's
// were, start as they would on their own.

withPlugin({
	name: 'counter',
	values: [
		{
			kind: 'counter',
			hinted: (v): Formatted => ({ kind: 'counter', text: String(v) })
		}
	],
	components: { counter: CounterTesting }
});

const PAGE = 3;
/**
 * Holds two pages of notes a cell clamps to two lines (over 80 characters, up to 280, past which they
 * open below): the first page's run over the two lines of a 600 px column, the second's fit them.
 */
const rows = Array.from({ length: PAGE * 2 }, (_, i) => ({
	id: i,
	note:
		i < PAGE
			? `Long note ${i}: ${'a word or two more '.repeat(13)}`
			: `Short note ${i}, a little over eighty characters long, so the cell clamps it to two lines.`,
	clicks: i,
	order: { sku: `S-${i}`, qty: i + 1 }
}));
const hints = {
	$: { pageSize: PAGE },
	note: { width: 600 },
	clicks: { format: 'counter' }
};

const firstRow = () => bodyRows()[0];
const nextPage = () =>
	page.getByRole('button', { name: 'Next page' }).first().click();
const noteOf = (row: Element) =>
	row.querySelector<HTMLButtonElement>('td[data-key="note"] button.cell-text')!;

describe('turning a page', () => {
	it('a note shown whole on one page starts cut short on the next', async () => {
		await show(rows, hints);
		await userEvent.click(noteOf(firstRow()));
		expect(noteOf(firstRow()).getAttribute('aria-expanded')).toBe('true');
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		expect(noteOf(firstRow()).getAttribute('aria-expanded')).not.toBe('true');
	});

	it('a note that fits its two lines offers nothing to open, after one that ran over', async () => {
		await show(rows, hints);
		await expect
			.poll(() => noteOf(firstRow()).getAttribute('aria-disabled'))
			.toBe('false');
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		await expect
			.poll(() => noteOf(firstRow()).getAttribute('aria-disabled'))
			.toBe('true');
	});

	it('a plugin’s view starts afresh for the next page’s row', async () => {
		await show(rows, hints);
		const counter = () =>
			firstRow().querySelector<HTMLButtonElement>('.counter-testing')!;
		await userEvent.click(counter());
		expect(counter().textContent?.trim()).toBe('0: 1');
		await nextPage();
		await expect.poll(() => counter().textContent?.trim()).toBe('3: 0');
	});

	it('an opened row stays with its row', async () => {
		await show(rows, hints);
		const open = () =>
			firstRow().querySelector<HTMLButtonElement>(
				'td[data-key="order"] button.au-expand'
			)!;
		await userEvent.click(open());
		await expect
			.poll(() => document.querySelectorAll('tbody td.open-cell').length)
			.toBe(1);
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		expect(document.querySelectorAll('tbody td.open-cell')).toHaveLength(0);
		expect(open().getAttribute('aria-expanded')).toBe('false');
	});
});
