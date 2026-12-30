import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Formatted } from '@arbitrary-ui/core/infer/values';
import CounterTesting from '../CounterTesting.svelte';
import { bodyRows, show, withPlugin } from '../table-testing';

// A table reuses its rows from page to page and its cells as it scrolls sideways. What a reader did to
// a cell stays with that cell's row and column: the next page's rows, and the columns scrolled into
// view, start as they would on their own.

withPlugin({
	name: 'counter',
	values: [
		{
			kind: 'counter',
			fromOptions: (v): Formatted => ({ kind: 'counter', text: String(v) })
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
			? `Long note ${i}, ${'a word or two more '.repeat(13)}`
			: `Short note ${i}, a little over eighty characters long, so the cell clamps it to two lines.`,
	clicks: i,
	order: { sku: `S-${i}`, qty: i + 1 }
}));
const auiOptions = {
	$: { pageSize: PAGE },
	note: { width: 600 },
	clicks: { format: 'counter' }
};

const firstRow = () => bodyRows()[0];
const nextPage = () =>
	page.getByRole('button', { name: 'Next page' }).first().click();
const arrowOf = (row: Element) =>
	row.querySelector<HTMLButtonElement>(
		'.au-td[data-key="note"] [data-cut] > .au-open-below'
	);

describe('turning a page', () => {
	it('a note opened on one page starts closed on the next', async () => {
		await show(rows, auiOptions);
		await expect.poll(() => arrowOf(firstRow())).toBeTruthy();
		await userEvent.click(arrowOf(firstRow())!);
		expect(arrowOf(firstRow())!.getAttribute('aria-expanded')).toBe('true');
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		expect(document.querySelectorAll('.open-cell')).toHaveLength(0);
	});

	it('a note that fits its two lines offers nothing to open, after one that ran over', async () => {
		await show(rows, auiOptions);
		await expect.poll(() => arrowOf(firstRow())).toBeTruthy();
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		await expect.poll(() => arrowOf(firstRow())).toBeNull();
	});

	it('a plugin’s view starts afresh for the next page’s row', async () => {
		await show(rows, auiOptions);
		const counter = () =>
			firstRow().querySelector<HTMLButtonElement>('.counter-testing')!;
		await userEvent.click(counter());
		expect(counter().textContent?.trim()).toBe('0: 1');
		await nextPage();
		await expect.poll(() => counter().textContent?.trim()).toBe('3: 0');
	});

	it('an opened row stays with its row', async () => {
		await show(rows, auiOptions);
		const open = () =>
			firstRow().querySelector<HTMLButtonElement>(
				'.au-td[data-key="order"] button.au-expand'
			)!;
		await userEvent.click(open());
		await expect
			.poll(() => document.querySelectorAll('tbody .open-cell').length)
			.toBe(1);
		await nextPage();
		await expect.poll(() => firstRow().textContent).toContain('Short note 3');
		expect(document.querySelectorAll('tbody .open-cell')).toHaveLength(0);
		expect(open().getAttribute('aria-expanded')).toBe('false');
	});
});

describe('scrolling sideways', () => {
	/**
	 * Shows a table wide enough to draw a window of its columns, every column alike: a cell reused for
	 * another column then keeps its kind of view, and only its value changes.
	 */
	const COLUMNS = 80;
	function showWide(
		value: (r: number, c: number) => unknown,
		fieldOptions: object
	) {
		const columns = Array.from({ length: COLUMNS }, (_, c) => `c${c}`);
		return show(
			Array.from({ length: 3 }, (_, r) =>
				Object.fromEntries(columns.map((k, c) => [k, value(r, c)]))
			),
			Object.fromEntries([
				...columns.map((k) => [k, fieldOptions]),
				['$', { pageSize: 3 }]
			])
		);
	}

	const box = () => document.querySelector<HTMLElement>('.au-table-box')!;
	const firstKey = () =>
		firstRow().querySelector<HTMLElement>('.au-td[data-key]')?.dataset.key;
	/** Scrolls the table to `left` and waits for its window of columns to move. */
	async function scrollTo(left: number) {
		const before = firstKey();
		box().scrollLeft = left;
		box().dispatchEvent(new Event('scroll'));
		await expect.poll(firstKey).not.toBe(before);
	}
	const counted = () =>
		[...firstRow().querySelectorAll('.counter-testing')].filter((b) =>
			b.textContent?.trim().endsWith(': 1')
		);
	const shownWhole = () =>
		firstRow().querySelectorAll('.au-open-below[aria-expanded="true"]');

	it('a plugin’s view starts afresh for the column scrolled into its place', async () => {
		await showWide((r, c) => r * 1000 + c, { format: 'counter' });
		await userEvent.click(
			firstRow().querySelector<HTMLButtonElement>('.counter-testing')!
		);
		expect(counted()).toHaveLength(1);
		await scrollTo(box().scrollWidth);
		expect(counted()).toHaveLength(0);
	});

	it('a note opened doesn’t pass to the column scrolled into its place', async () => {
		await showWide(
			(r, c) => `Note ${r}.${c}: ${'a word or two more '.repeat(13)}`,
			{ width: 300 }
		);
		await expect
			.poll(() => firstRow().querySelector('[data-cut] > .au-open-below'))
			.toBeTruthy();
		await userEvent.click(
			firstRow().querySelector('[data-cut] > .au-open-below')!
		);
		expect(shownWhole()).toHaveLength(1);
		await scrollTo(box().scrollWidth);
		expect(shownWhole()).toHaveLength(0);
	});
});
