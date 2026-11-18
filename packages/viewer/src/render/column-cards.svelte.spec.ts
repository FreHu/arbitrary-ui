import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/01-tables/01-orders.json';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { hintsOf, menuLines, show, table } from './table-testing';

/** The orders example, with the edits Save to hints would write, read when asked. */
async function showReporting(hints = '{}') {
	let edits: HintEdit[] = [];
	await show(orders, hintsOf(hints), undefined, {
		onviewedits: (e) => (edits = e)
	});
	return () => edits;
}

const chooser = () => page.getByRole('button', { name: /^Choose columns/ });
const headings = () =>
	[...table().querySelectorAll('thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);
/** Each row's details, the keys of the fields under it. */
const detailKeys = () =>
	[...table().querySelectorAll('tr.au-detail')].map((tr) =>
		[...tr.querySelectorAll('[data-key]')].map((d) =>
			d.getAttribute('data-key')
		)
	);
const cardsButton = () =>
	page.getByRole('menuitemcheckbox', { name: 'Show as cards', exact: true });

describe('a column shown below its row from the column chooser', () => {
	it('moves out of the columns into each row’s detail, and back', async () => {
		const edits = await showReporting();
		await chooser().click();
		expect(menuLines()).toContain('Status [x] [Show Status below the row]');
		await page
			.getByRole('menuitemcheckbox', { name: 'Show Status below the row' })
			.click();
		await expect.poll(headings).not.toContain('status');
		expect(detailKeys()[0]).toEqual(['status']);
		// Still shown, so still ticked; the button says where.
		expect(menuLines()).toContain('Status [x] [Show Status below the row] [x]');
		await expect.poll(edits).toEqual([
			{
				pattern: '$[].status',
				option: 'detail',
				value: true
			}
		]);

		await page
			.getByRole('menuitemcheckbox', { name: 'Show Status below the row' })
			.click();
		await expect.poll(headings).toContain('status');
		expect(detailKeys()).toEqual([]);
		await expect.poll(edits).toEqual([]);
	});

	it('a hidden column comes back below its row, not as a column', async () => {
		await showReporting('{ "status": { "hidden": true } }');
		await chooser().click();
		expect(menuLines()).toContain('Status [Show Status below the row]');
		await page
			.getByRole('menuitemcheckbox', { name: 'Show Status below the row' })
			.click();
		await expect.poll(() => detailKeys()[0]).toEqual(['status']);
		expect(headings()).not.toContain('status');
	});
});

describe('cards', () => {
	it('every column below its row, a card per row; pressed again, columns', async () => {
		const edits = await showReporting();
		await chooser().click();
		await cardsButton().click();
		await expect.poll(headings).toEqual([]);
		expect(table().classList).toContain('au-cards');
		const cards = detailKeys();
		expect(cards.length).toBe(table().querySelectorAll('tr.au-row').length);
		expect(cards[0]).toContain('orderNumber');
		expect(cards[0]).toContain('status');
		// Each field named in the card.
		expect(
			table().querySelector('tr.au-detail .detail-label')?.textContent?.trim()
		).toBe('ID');
		expect(menuLines()[0]).toBe('Show all columns [Show as cards] [x]');
		// Saved as each column's detail, as a single column's is.
		await expect.poll(() => edits().length).toBeGreaterThan(5);
		expect(
			edits().every((e) => e.option === 'detail' && e.value === true)
		).toBe(true);
		expect(edits().map((e) => e.pattern)).toContain('$[].status');

		await cardsButton().click();
		await expect.poll(headings).toContain('status');
		expect(table().classList).not.toContain('au-cards');
		expect(detailKeys()).toEqual([]);
		await expect.poll(edits).toEqual([]);
	});

	it('Show all columns ends them too, and keeps a detail chosen before', async () => {
		await showReporting();
		await chooser().click();
		await page
			.getByRole('menuitemcheckbox', { name: 'Show Status below the row' })
			.click();
		await cardsButton().click();
		await expect.poll(headings).toEqual([]);
		await page
			.getByRole('menuitem', { name: 'Show all columns', exact: true })
			.click();
		await expect.poll(headings).toContain('city');
		expect(headings()).not.toContain('status');
		expect(detailKeys()[0]).toEqual(['status']);
	});

	it('the keyboard reaches the cards button and a column’s', async () => {
		await showReporting();
		chooser().element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('menu')).toBeVisible();
		// Show all columns is off while nothing is hidden: the cards button takes the keyboard.
		await expect.element(cardsButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).toEqual([]);
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).toContain('status');
		// Down past the first column's line, to its button.
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect
			.element(
				page.getByRole('menuitemcheckbox', { name: 'Show ID below the row' })
			)
			.toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(headings).not.toContain('id');
	});
});
