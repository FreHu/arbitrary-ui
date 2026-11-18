import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ValueViewer from '../ValueViewer.svelte';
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

describe("the document's corner buttons", () => {
	const root = () =>
		document.querySelector<HTMLElement>('.au-root:not(.au-maximized)')!;
	const tools = () =>
		root().querySelector<HTMLElement>(':scope > .au-doc-tools')!;
	const opacity = () => getComputedStyle(tools()).opacity;

	/** The document (padded as a host pads it, 8px on top) and somewhere outside it to point at. */
	async function showPadded() {
		await show(orders);
		const outside = document.createElement('p');
		outside.textContent = 'Outside the preview';
		document.body.prepend(outside);
		return outside;
	}

	it('show while the pointer is over the preview or the keyboard is on one of them', async () => {
		const outside = await showPadded();
		try {
			await userEvent.hover(outside);
			await expect.poll(opacity).toBe('0');

			await userEvent.hover(root().querySelector('.au-table-block')!);
			await expect.poll(opacity).toBe('1');

			await userEvent.hover(outside);
			await expect.poll(opacity).toBe('0');
			tools().querySelector('button')!.focus();
			await expect.poll(opacity).toBe('1');
		} finally {
			outside.remove();
		}
	});

	it('take no line: the content starts at the padding, the buttons beside it in the corner', async () => {
		const outside = await showPadded();
		try {
			const box = root().getBoundingClientRect();
			const first = tools().nextElementSibling!.getBoundingClientRect();
			expect(first.top).toBe(box.top + 8);
			const corner = tools().getBoundingClientRect();
			expect(corner.top).toBe(box.top + 4);
			// In the gutter: nothing of the content under them, 4px clear of it.
			expect(corner.left).toBe(first.right + 4);
			for (const b of tools().querySelectorAll('button')) {
				const r = b.getBoundingClientRect();
				expect([r.width, r.height]).toEqual([24, 24]);
			}
		} finally {
			outside.remove();
		}
	});

	it.for([360, 800, 1400])(
		'cover nothing the reader can click, in a host %ipx wide',
		async (width) => {
			await page.viewport(width, 800);
			await render(ValueViewer, {
				value: orders,
				settings: {
					hints: {},
					format: { locale: 'en-US', timeZone: 'UTC' },
					theme: '',
					css: '',
					language: 'en'
				}
			});
			await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
			const corner = tools().getBoundingClientRect();
			const under = [
				...root().querySelectorAll('button, a, summary, input, select, th')
			].filter((e) => {
				const r = e.getBoundingClientRect();
				return (
					!tools().contains(e)
					&& r.width > 0
					&& r.right > corner.left
					&& r.left < corner.right
					&& r.bottom > corner.top
					&& r.top < corner.bottom
				);
			});
			expect(under.map((e) => e.outerHTML.slice(0, 80))).toEqual([]);
		}
	);

	it('stay shown while the document fills the window, so Restore is there', async () => {
		const outside = await showPadded();
		try {
			await userEvent.click(
				page.getByRole('button', { name: 'Maximize document' })
			);
			expect(shown()).toEqual(['document']);
			// The pointer off the document (in the overlay's padding) and the keyboard off them.
			await userEvent.hover(document.querySelector('.au-maximized')!, {
				position: { x: 2, y: 2 }
			});
			(document.activeElement as HTMLElement | null)?.blur();
			expect(root().matches(':hover')).toBe(false);
			await expect.poll(opacity).toBe('1');
		} finally {
			await userEvent.keyboard('{Escape}');
			outside.remove();
		}
	});
});
