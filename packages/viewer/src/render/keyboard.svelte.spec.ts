// The main flows from the keyboard alone (WCAG 2.1.1, 2.4.3): what a mouse opens, keys open too, and
// closing anything puts focus back where it was, not at the top of the page.
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import { DisplaySettings } from '../settings.svelte';
import DisplaySettingsMenu from './DisplaySettingsMenu.svelte';
import { bodyRows, heading, renderOnce, show } from './table-testing';
import { focused, tabTo } from './keyboard-testing';

const menu = () => document.querySelector('[role=menu]');
const sortButton = (text: string) =>
	heading(text).querySelector<HTMLButtonElement>('.au-th-sort')!;

/** Arrows down the open menu until the item reading `text` has focus. */
async function arrowTo(text: string, most = 60) {
	const at = () => focused()?.textContent?.trim();
	for (let i = 0; i < most && at() !== text; i++)
		await userEvent.keyboard('{ArrowDown}');
	expect(at()).toBe(text);
}

/** Shift+F10 opens the focused control's menu, with focus on its first item. */
async function menuByKeyboard() {
	await userEvent.keyboard('{Shift>}{F10}{/Shift}');
	await expect.poll(menu).toBeTruthy();
	await expect.poll(() => focused()?.getAttribute('role')).toMatch(/^menuitem/);
	expect(menu()!.contains(focused())).toBe(true);
}

/** Esc closes the menu and gives focus back to `opener`. */
async function escapeMenuTo(opener: Element | null) {
	await userEvent.keyboard('{Escape}');
	await expect.poll(menu).toBeNull();
	expect(focused()).toBe(opener);
}

const city = () =>
	bodyRows().map((r) =>
		r.querySelector('.au-td[data-key="city"]')?.textContent?.trim()
	);

describe('a menu opened with the mouse', () => {
	it('takes the keyboard itself, no item focused and no tooltip, and the arrows walk it', async () => {
		await show(orders);
		const cell = bodyRows()[0].querySelector('.au-td[data-key="city"]')!;
		// On a clock the test moves: past a tooltip's delay without waiting for it.
		vi.useFakeTimers({
			toFake: ['setTimeout', 'clearTimeout', 'Date']
		});
		onTestFinished(() => void vi.useRealTimers());
		await userEvent.click(cell, { button: 'right' });
		await expect.poll(menu).toBeTruthy();
		await expect.poll(focused).toBe(menu());
		vi.advanceTimersByTime(800);
		expect(document.querySelector('.au-tooltip, [role=tooltip]')).toBeNull();
		vi.useRealTimers();
		await userEvent.keyboard('{ArrowDown}');
		const items = [
			...menu()!.querySelectorAll('[role^="menuitem"]:not(:disabled)')
		];
		expect(focused()).toBe(items[0]);
		await userEvent.keyboard('{Escape}');
		await expect.poll(menu).toBeNull();
		await userEvent.click(cell, { button: 'right' });
		await expect.poll(focused).toBe(menu());
		await userEvent.keyboard('{ArrowUp}');
		const again = [
			...menu()!.querySelectorAll('[role^="menuitem"]:not(:disabled)')
		];
		expect(focused()).toBe(again.at(-1));
		await userEvent.keyboard('{Escape}');
	});
});

describe('a table from the keyboard', () => {
	beforeEach(async () => {
		scrollTo(0, 0);
		await new Promise(requestAnimationFrame);
	});

	describe('of orders', () => {
		renderOnce(() => show(orders));

		it('Esc closes the column menu, focus back on the heading', async () => {
			await tabTo(() => sortButton('City'));
			await menuByKeyboard();
			await escapeMenuTo(sortButton('City'));
		});

		it('Ctrl+F opens the document search; Esc closes it, focus back where it was', async () => {
			await tabTo(() => sortButton('City'));
			await userEvent.keyboard('{Control>}f{/Control}');
			await expect.poll(() => focused()?.closest('.au-find')).toBeTruthy();
			await userEvent.keyboard('{Escape}');
			await expect.poll(() => document.querySelector('.au-find')).toBeNull();
			expect(focused()).toBe(sortButton('City'));
		});

		it('Tab passes the rows in one step, to the line the arrows reached last', async () => {
			const toggles = () => [
				...document.querySelectorAll<HTMLElement>('tbody .au-expand')
			];
			const stops = () =>
				[...document.querySelectorAll('tbody a[href], tbody button')].filter(
					(e) => (e as HTMLElement).tabIndex >= 0
				);
			await expect.poll(() => toggles().length).toBeGreaterThan(3);
			expect(stops()).toEqual([toggles()[0]]);
			await tabTo(() => toggles()[0]);
			await userEvent.keyboard('{ArrowDown}{ArrowDown}');
			expect(focused()).toBe(toggles()[2]);
			await userEvent.keyboard('{Tab}');
			expect(focused()?.closest('tbody')).toBeNull();
			await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
			expect(focused()).toBe(toggles()[2]);
			expect(stops()).toEqual([toggles()[2]]);
		});

		it('the arrows move a cell on the table, Shift picks a block as a drag does, without selection mode', async () => {
			const grid = document.querySelector<HTMLElement>('table.au-table')!;
			const activeCell = () =>
				document.querySelector('.au-active-cell')?.getAttribute('data-key');
			grid.focus();
			await userEvent.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}');
			expect(activeCell()).toBe('orderNumber');
			await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}');
			expect(activeCell()).toBe('customer');
			expect(document.querySelectorAll('tbody .au-selected')).toHaveLength(2);
			expect(
				document.querySelectorAll('tbody .au-selected .au-picked-column')
			).toHaveLength(4);
			// No checkbox column: picking items stays selection mode's.
			expect(grid.querySelector('input.checkbox')).toBeNull();
			await userEvent.keyboard('{Escape}');
			expect(document.querySelectorAll('tbody .au-selected')).toHaveLength(0);
			expect(document.querySelectorAll('.au-picked-column')).toHaveLength(0);
		});

		it('Shift+F10 on the table opens the menu of the cell under its cursor; Esc puts focus back on the table', async () => {
			const grid = document.querySelector<HTMLElement>('table.au-table')!;
			grid.focus();
			// From the first cell, whatever the tests before left: then the second item's customer.
			await userEvent.keyboard(`{Home}${'{ArrowLeft}'.repeat(12)}`);
			await userEvent.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}');
			expect(
				document.querySelector('.au-active-cell')?.textContent.trim()
			).toBe('Jan Horvat');
			await menuByKeyboard();
			// The cell's menu: it filters by the cell's value.
			expect(menu()!.textContent).toContain(t('menu.filterOnly'));
			// The item the menu focused as it opened shows no tooltip; a key moving back to it does.
			const first = focused();
			const tipShown = () =>
				[...document.querySelectorAll('.au-tooltip')].some((tip) =>
					tip.checkVisibility()
				);
			expect(first?.getAttribute('aria-description')).toBeTruthy();
			expect(tipShown()).toBe(false);
			await userEvent.keyboard('{ArrowDown}{ArrowUp}');
			expect(focused()).toBe(first);
			await expect.poll(tipShown).toBe(true);
			await escapeMenuTo(grid);
		});

		// Sorts the table: last.
		it('Tab reaches a heading, Shift+F10 opens its menu, Enter sorts, and focus is back on the heading', async () => {
			await tabTo(() => sortButton('City'));
			await menuByKeyboard();

			await arrowTo(t('menu.sortDescending'));
			await userEvent.keyboard('{Enter}');
			await expect.poll(menu).toBeNull();
			expect(heading('City').getAttribute('aria-sort')).toBe('descending');
			expect(focused()).toBe(sortButton('City'));
		});
	});

	it('Enter on a formula’s mark opens it in the formula row; Shift+Tab reaches its name; Esc puts the formula back, then closes the row, the keys back on the mark', async () => {
		await show(
			orders,
			parseAui(
				JSON.stringify({ $: { compute: { doubled: 'items * 2' } } }),
				'en'
			).auiOptions
		);
		const mark = () =>
			document.querySelector<HTMLElement>('th .au-formula-open');
		const formula = () =>
			document.querySelector<HTMLTextAreaElement>('.au-formula-row textarea');
		await tabTo(mark);
		await userEvent.keyboard('{Enter}');
		await expect.poll(focused).toBe(formula());
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		expect(focused()?.getAttribute('aria-label')).toBe(t('formula.nameLabel'));
		await userEvent.keyboard('{Tab}');
		await userEvent.keyboard('{End} + 1');
		await expect.poll(() => formula()?.value).toBe('items * 2 + 1');
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => formula()?.value).toBe('items * 2');
		expect(focused()).toBe(formula());
		await userEvent.keyboard('{Escape}');
		await expect.poll(formula).toBeNull();
		await expect.poll(focused).toBe(mark());
	});

	it('Enter on the funnel opens the filter in its search box; Enter applies what keys set, Esc drops it and puts focus back on the funnel', async () => {
		await show(orders);
		const funnel = () =>
			heading('City').querySelector<HTMLButtonElement>('.au-th-filter');
		await tabTo(funnel);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', {
			name: t('filter.title', { column: 'City' })
		});
		await expect.element(dialog).toBeVisible();
		expect(focused()?.tagName).toBe('INPUT');

		expect(city()).toContain('Vienna');
		await userEvent.keyboard('Vienna');
		// To "Clear shown": the values found are filtered out.
		await userEvent.keyboard('{Tab}{Tab}');
		expect(focused()?.textContent?.trim()).toBe(t('filter.clearShown'));
		await userEvent.keyboard('{Enter}');
		// Esc: the table as it was.
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(funnel());
		expect(city()).toContain('Vienna');

		// Enter in the search box: the table takes the filter.
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog).toBeVisible();
		await userEvent.keyboard('Vienna{Tab}{Tab}{Enter}');
		await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}{Enter}');
		await expect.poll(() => dialog.query()).toBeNull();
		await expect.poll(city).not.toContain('Vienna');
	});

	it('Shift+F10 on a cell’s button opens the cell’s menu; Esc closes it, focus back on the button', async () => {
		await show(nested);
		const open = () =>
			bodyRows()[0].querySelector<HTMLButtonElement>('.au-expand');
		await tabTo(open);
		await menuByKeyboard();
		await escapeMenuTo(open());
	});
});

describe('the display settings from the keyboard', () => {
	it('Enter opens them on the first setting, Esc closes them, focus back on their button', async () => {
		await render(DisplaySettingsMenu, { settings: new DisplaySettings() });
		const button = () =>
			document.querySelector<HTMLButtonElement>('button[aria-expanded]');
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: t('app.displaySettings') });
		await expect.element(dialog).toBeVisible();
		await expect
			.element(page.getByRole('combobox', { name: t('app.theme') }))
			.toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(button());
	});
});
