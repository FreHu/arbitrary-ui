import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import {
	openColumnsPanel,
	panelColumns,
	showReporting,
	sidePanel,
	table
} from './table-testing';
import './layout.css';

// The side panel: where it docks, by the viewer's own width, and what its column list does.

/** Finds the table's columns button, clicked as the DOM does: the page scrolls under it in these specs. */
const columnsButton = () =>
	table()
		.closest('.au-table-block')!
		.querySelector<HTMLButtonElement>('button[aria-label^="Choose columns"]')!;

const headings = () =>
	[...table().querySelectorAll(':scope > thead th[data-key]')].map((th) =>
		th.getAttribute('data-key')
	);

describe('the side panel', () => {
	it('sits beside the table where the viewer has room, its top-left corner staying put', async () => {
		await page.viewport(1400, 900);
		await showReporting(orders);
		const before = table().getBoundingClientRect();
		await openColumnsPanel();
		const panel = sidePanel()!.getBoundingClientRect();
		const after = table().getBoundingClientRect();
		expect([after.left, after.top]).toEqual([before.left, before.top]);
		expect(panel.left).toBeGreaterThan(after.left);
		expect(panel.top).toBeLessThan(after.bottom);
	});

	it('goes below the table in a narrow viewer, as on a phone', async () => {
		await showReporting(orders);
		// Narrowed after it opened, as a pane a host narrows: the panel follows the viewer's width.
		await page.viewport(420, 800);
		await expect.poll(() => innerWidth).toBe(420);
		const before = table().getBoundingClientRect();
		await openColumnsPanel();
		await expect
			.poll(() => document.querySelector('.au-root.below'))
			.toBeTruthy();
		const panel = sidePanel()!.getBoundingClientRect();
		const after = table().getBoundingClientRect();
		expect([after.left, after.top]).toEqual([before.left, before.top]);
		expect(panel.top).toBeGreaterThanOrEqual(after.top);
		expect(panel.left).toBeLessThan(after.right);
		await page.viewport(1400, 900);
	});

	it('docked below, scrolls a table it would hide up into sight, and leaves one in sight alone', async () => {
		await showReporting(orders);
		await page.viewport(420, 800);
		await expect.poll(() => innerWidth).toBe(420);
		// The page above the table, as a document's other blocks are: its top just above the window's bottom.
		const spacer = document.createElement('div');
		spacer.style.height = '1600px';
		document.body.prepend(spacer);
		try {
			scrollTo(0, 0);
			scrollBy(0, table().getBoundingClientRect().top - (innerHeight - 60));
			columnsButton().click();
			await expect
				.poll(() => document.querySelector('.au-root.below'))
				.toBeTruthy();
			// The page may end before the table reaches the top: enough of it shows above the panel.
			const room = () =>
				sidePanel()!.getBoundingClientRect().top
				- table().closest('.au-table-block')!.getBoundingClientRect().top;
			await expect.poll(room).toBeGreaterThanOrEqual(8 * 16);
			// The scroll is smooth: it ends before the next step reads where the page is.
			let last = -1;
			await expect
				.poll(async () => {
					const was = last;
					last = scrollY;
					await new Promise((r) => setTimeout(r, 100));
					return scrollY === was;
				})
				.toBe(true);
			// Opened again with the table in sight, the page stays put.
			sidePanel()!.querySelector<HTMLButtonElement>('header button')!.click();
			const top = scrollY;
			columnsButton().click();
			await expect
				.poll(() => document.querySelector('.au-root.below'))
				.toBeTruthy();
			await new Promise((r) => setTimeout(r, 300));
			expect(scrollY).toBe(top);
		} finally {
			spacer.remove();
			await page.viewport(1400, 900);
		}
	});

	it('moves a column from the keys, and Save view writes the order with the rest after it', async () => {
		await page.viewport(1400, 900);
		const edits = await showReporting(orders);
		await openColumnsPanel();
		const first = headings()[0]!;
		const second = headings()[1]!;
		// Alt+↓ on the first column's line moves it below the second.
		sidePanel()!.querySelector<HTMLElement>('.list li .pick')!.focus();
		await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
		await expect.poll(() => headings().slice(0, 2)).toEqual([second, first]);
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'columns',
			value: [...panelColumns().map(() => expect.any(String)), '...']
		});
		const written = edits().find((e) => e.option === 'columns')!
			.value as string[];
		expect(written.slice(0, 2)).toEqual([second, first]);
		expect(written.at(-1)).toBe('...');
	});

	it('opens a column’s settings under its line, and closes them from it again', async () => {
		await showReporting(orders);
		await openColumnsPanel();
		const line = () =>
			sidePanel()!.querySelectorAll<HTMLElement>('.list > li')[1];
		const pick = () => line().querySelector<HTMLElement>('.pick')!;
		pick().click();
		await expect
			.poll(() => line().querySelector('.au-column-settings'))
			.toBeTruthy();
		expect(pick().getAttribute('aria-expanded')).toBe('true');
		// One open at a time, and only under its own line.
		expect(sidePanel()!.querySelectorAll('.au-column-settings')).toHaveLength(
			1
		);
		pick().click();
		await expect
			.poll(() => sidePanel()!.querySelector('.au-column-settings'))
			.toBeNull();
	});

	it('closes from its ✕ and with Esc', async () => {
		await showReporting(orders);
		await openColumnsPanel();
		await page.getByRole('button', { name: 'Close the panel' }).click();
		await expect.poll(sidePanel).toBeNull();
		await openColumnsPanel();
		sidePanel()!.querySelector<HTMLElement>('.list li .pick')!.focus();
		await userEvent.keyboard('{Escape}');
		await expect.poll(sidePanel).toBeNull();
	});
});
