import { afterAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ValueViewer from '../ValueViewer.svelte';
import {
	anyMaximized,
	makeMaximizable,
	restoreAll
} from './maximize.svelte.ts';
import { fromMore, renderOnce, show } from './table-testing';

const orders = {
	shop: 'Novák & syn',
	orders: Array.from({ length: 30 }, (_, i) => ({
		id: `ORD-${1000 + i}`,
		status: i % 3 ? 'paid' : 'shipped',
		total: 10 + i
	}))
};

/** Lists what lies over the window, bottom to top: the document's root, a table's block. */
const shown = () =>
	[...document.querySelectorAll('.au-maximized')].map((o) =>
		o.firstElementChild?.classList.contains('au-table-block')
			? 'table'
			: 'document'
	);

const documentMaximize = () =>
	page
		.elementLocator(document.querySelector<HTMLElement>('.au-doc-tools')!)
		.getByRole('button', { name: 'Maximize' });
/** Fills the window with the table, from its toolbar's … menu. */
const maximizeTable = () =>
	fromMore('Maximize', document.querySelector('.au-table-block')!);

describe('maximizing', () => {
	const edits: unknown[][] = [];
	renderOnce(() =>
		show(orders, {}, undefined, { onviewedits: (e) => edits.push(e) })
	);

	it('keeps the larger page a maximized table shows out of the view’s changes: nothing to save', async () => {
		await maximizeTable();
		await expect
			.poll(() => document.querySelector('.au-maximized'))
			.toBeTruthy();
		expect(edits.at(-1) ?? []).toEqual([]);
		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual([]);
		expect(edits.at(-1) ?? []).toEqual([]);
	});

	it('fills the window with the document; a table maximized in it lies over it, and Esc restores one at a time', async () => {
		await userEvent.click(documentMaximize());
		expect(shown()).toEqual(['document']);

		await maximizeTable();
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

	it('gives the whole window back at once, for a host that left full screen', async () => {
		await userEvent.click(documentMaximize());
		await maximizeTable();
		expect(shown()).toEqual(['document', 'table']);
		expect(anyMaximized()).toBe(true);
		restoreAll();
		await expect.poll(shown).toEqual([]);
		expect(anyMaximized()).toBe(false);
		// Each is back in its own place, and opens again.
		expect(document.querySelector('.au-root .au-table-block')).toBeTruthy();
		await maximizeTable();
		await expect.poll(shown).toEqual(['table']);
		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual([]);
	});

	it('Shift+F11 maximizes the view last clicked, the innermost one, and restores it', async () => {
		// A cell of the table: the table, not the document around it.
		await userEvent.click(page.getByText('ORD-1003', { exact: true }));
		await userEvent.keyboard('{Shift>}{F11}{/Shift}');
		await expect.poll(shown).toEqual(['table']);
		await userEvent.keyboard('{Shift>}{F11}{/Shift}');
		await expect.poll(shown).toEqual([]);
		// The shop's name, outside the table: the document.
		await userEvent.click(page.getByText('Novák & syn', { exact: true }));
		await userEvent.keyboard('{Shift>}{F11}{/Shift}');
		await expect.poll(shown).toEqual(['document']);
		await userEvent.keyboard('{Escape}');
		await expect.poll(shown).toEqual([]);
	});

	it('restores the document by its button too', async () => {
		await userEvent.click(documentMaximize());
		await userEvent.click(page.getByRole('button', { name: 'Restore size' }));
		expect(shown()).toEqual([]);
	});
});

describe('the color under a maximized part', () => {
	it('paints the page color under a see-through tint, so what lies beneath stays hidden', () => {
		const card = document.createElement('div');
		card.style.backgroundColor = 'rgba(255, 0, 0, 0.5)';
		const part = document.createElement('div');
		card.append(part);
		document.body.append(card);

		const shownPart = makeMaximizable(part, true, () => {});
		try {
			const overlay = part.parentElement!;
			const probe = document.createElement('div');
			probe.className = 'au-root';
			probe.style.backgroundColor = 'var(--color-canvas)';
			document.body.append(probe);
			const pageColor = getComputedStyle(probe).backgroundColor;
			probe.remove();

			const style = getComputedStyle(overlay);
			expect(style.backgroundColor).toBe(pageColor);
			expect(style.backgroundImage).toContain('rgba(255, 0, 0, 0.5)');
		} finally {
			shownPart.destroy();
			card.remove();
		}
	});
});

describe("the document's corner buttons", () => {
	const root = () =>
		document.querySelector<HTMLElement>('.au-root:not(.au-maximized)')!;
	const tools = () =>
		root().querySelector<HTMLElement>(':scope > .au-doc > .au-doc-tools')!;
	const opacity = () => getComputedStyle(tools()).opacity;

	describe('of a document padded as a host pads it', () => {
		// The document (8px padding on top) and somewhere outside it to point at.
		const outside = document.createElement('p');
		outside.textContent = 'Outside the preview';
		renderOnce(async () => {
			await show(orders);
			document.body.prepend(outside);
		});
		afterAll(() => outside.remove());

		it('take no line: the content starts at the padding, the buttons beside it in the corner', () => {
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
		});

		it('show while the pointer is over the preview or the keyboard is on one of them', async () => {
			await userEvent.hover(outside);
			await expect.poll(opacity).toBe('0');

			await userEvent.hover(root().querySelector('.au-table-block')!);
			await expect.poll(opacity).toBe('1');

			await userEvent.hover(outside);
			await expect.poll(opacity).toBe('0');
			tools().querySelector('button')!.focus();
			await expect.poll(opacity).toBe('1');
		});

		it('stay shown while the document fills the window, so Restore is there', async () => {
			try {
				await userEvent.click(documentMaximize());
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
			}
		});
	});
	it.for([360, 800, 1400])(
		'cover nothing the reader can click, in a host %ipx wide',
		async (width) => {
			await page.viewport(width, 800);
			await render(ValueViewer, {
				value: orders,
				settings: {
					auiOptions: {},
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
});
