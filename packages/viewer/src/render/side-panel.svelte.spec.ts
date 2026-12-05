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
