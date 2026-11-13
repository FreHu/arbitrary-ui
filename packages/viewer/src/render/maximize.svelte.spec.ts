import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { show } from './table-testing';

const orders = {
	shop: 'Novák & syn',
	orders: Array.from({ length: 30 }, (_, i) => ({
		id: `ORD-${1000 + i}`,
		status: i % 3 ? 'paid' : 'shipped',
		total: 10 + i
	}))
};

/** What lies over the window, bottom to top: the document's root, a table's block. */
const shown = () =>
	[...document.querySelectorAll('.au-maximized')].map((o) =>
		o.firstElementChild?.classList.contains('au-table-block')
			? 'table'
			: 'document'
	);

describe('maximizing', () => {
	it('fills the window with the document; a table maximized in it lies over it, and Esc restores one at a time', async () => {
		await show(orders);
		await userEvent.click(
			page.getByRole('button', { name: 'Maximize document' })
		);
		expect(shown()).toEqual(['document']);

		await userEvent.click(page.getByRole('button', { name: 'Maximize table' }));
		expect(shown()).toEqual(['document', 'table']);

		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual(['document']);
		// The table is back in the document, which still fills the window.
		expect(
			document.querySelector('.au-maximized .au-root .au-table-block')
		).toBeTruthy();

		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual([]);
	});

	it('keeps the larger page a maximized table shows out of the view’s changes: nothing to save', async () => {
		const edits: unknown[][] = [];
		await show(orders, {}, undefined, { onviewedits: (e) => edits.push(e) });
		await userEvent.click(page.getByRole('button', { name: 'Maximize table' }));
		await expect
			.poll(() => document.querySelector('.au-maximized'))
			.toBeTruthy();
		expect(edits.at(-1) ?? []).toEqual([]);
		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual([]);
		expect(edits.at(-1) ?? []).toEqual([]);
	});

	it('restores the document by its button too', async () => {
		await show(orders);
		await userEvent.click(
			page.getByRole('button', { name: 'Maximize document' })
		);
		await userEvent.click(page.getByRole('button', { name: 'Restore size' }));
		expect(shown()).toEqual([]);
	});
});
