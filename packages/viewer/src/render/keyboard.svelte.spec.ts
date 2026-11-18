// The main flows from the keyboard alone (WCAG 2.1.1, 2.4.3): what a mouse opens, keys open too, and
// closing anything puts focus back where it was, not at the top of the page.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import orders from '@arbitrary-ui/examples/01-tables/01-orders.json';
import nested from '@arbitrary-ui/examples/01-tables/02-orders-with-nested-objects.json';
import first from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.first-call.json?raw';
import second from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.second-call.json?raw';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { DisplaySettings } from '../settings.svelte';
import DisplaySettingsMenu from './DisplaySettingsMenu.svelte';
import Outline from './Outline.svelte';
import { bodyRows, heading, hintsOf, show } from './table-testing';

const focused = () => document.activeElement;
const menu = () => document.querySelector('[role=menu]');
const sortButton = (text: string) =>
	heading(text).querySelector<HTMLButtonElement>('.au-th-sort')!;

/** Tabs forward until `target` has focus: the keyboard reaches it, in at most `most` steps. */
async function tabTo(target: () => Element | null, most = 80) {
	for (let i = 0; i < most && focused() !== target(); i++)
		await userEvent.keyboard('{Tab}');
	expect(focused()).toBe(target());
}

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
		r.querySelector('td[data-key="city"]')?.textContent?.trim()
	);

describe('a menu opened with the mouse', () => {
	it('takes the keyboard itself, no item focused and no tooltip, and the arrows walk it', async () => {
		await show(orders);
		const cell = bodyRows()[0].querySelector('td[data-key="city"]')!;
		await userEvent.click(cell, { button: 'right' });
		await expect.poll(menu).toBeTruthy();
		await expect.poll(focused).toBe(menu());
		await new Promise((r) => setTimeout(r, 800));
		expect(document.querySelector('.au-tooltip, [role=tooltip]')).toBeNull();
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

	it('Tab reaches a heading, Shift+F10 opens its menu, Enter sorts, and focus is back on the heading', async () => {
		await show(orders);
		await tabTo(() => sortButton('City'));
		await menuByKeyboard();

		await arrowTo('Descending');
		await userEvent.keyboard('{Enter}');
		await expect.poll(menu).toBeNull();
		expect(heading('City').getAttribute('aria-sort')).toBe('descending');
		expect(focused()).toBe(sortButton('City'));
	});

	it('Esc closes the column menu, focus back on the heading', async () => {
		await show(orders);
		await tabTo(() => sortButton('City'));
		await menuByKeyboard();
		await escapeMenuTo(sortButton('City'));
	});

	it('Enter on the funnel opens the filter in its search box; a filter set by keys, Esc puts focus back on the funnel', async () => {
		await show(orders);
		const funnel = () =>
			heading('City').querySelector<HTMLButtonElement>('.au-th-filter');
		await tabTo(funnel);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: 'Filter City' });
		await expect.element(dialog).toBeVisible();
		expect(focused()?.tagName).toBe('INPUT');

		expect(city()).toContain('Vienna');
		await userEvent.keyboard('Vienna');
		// To "Clear shown": the values found are filtered out.
		await userEvent.keyboard('{Tab}{Tab}');
		expect(focused()?.textContent?.trim()).toBe('Clear shown');
		await userEvent.keyboard('{Enter}');
		await expect.poll(city).not.toContain('Vienna');

		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(funnel());
	});

	it('Shift+F10 on a cell’s button opens the cell’s menu; Esc closes it, focus back on the button', async () => {
		await show(nested);
		const open = () =>
			bodyRows()[0].querySelector<HTMLButtonElement>('.au-expand');
		await tabTo(open);
		await menuByKeyboard();
		await escapeMenuTo(open());
	});

	it('Ctrl+F opens the document search; Esc closes it, focus back where it was', async () => {
		await show(orders);
		await tabTo(() => sortButton('City'));
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => focused()?.closest('.au-find')).toBeTruthy();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.querySelector('.au-find')).toBeNull();
		expect(focused()).toBe(sortButton('City'));
	});
});

describe('selecting rows from the keyboard', () => {
	it('the table is the grid that has focus, and names the row the arrows reached', async () => {
		await show(orders);
		await page.getByRole('button', { name: 'Select rows' }).click();
		const grid = document.querySelector('.au-table')!;
		await expect.poll(focused).toBe(grid);
		expect(grid.getAttribute('role')).toBe('grid');
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		const active = document.getElementById(
			grid.getAttribute('aria-activedescendant')!
		);
		expect(active).toBe(bodyRows()[1]);
	});
});

describe('a comparison’s menus from the keyboard', () => {
	async function compared() {
		const c = combineFiles([
			{ name: 'get-order.first-call.json', text: first },
			{ name: 'get-order.second-call.json', text: second }
		]);
		await show(parseJson(c.text), hintsOf(c.hints!));
	}

	it('Ignore…: Enter opens it on its first choice, Esc closes it, focus back on its button', async () => {
		await compared();
		const button = () =>
			document.querySelector<HTMLButtonElement>('.au-compare-menu');
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: 'Differences to ignore' });
		await expect.element(dialog).toBeVisible();
		await expect.poll(focused).toBe(dialog.element().querySelector('input'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(button());
	});

	it('Copy differences…: Enter opens it on its first choice, arrows move, Esc closes it, focus back on its button', async () => {
		await compared();
		const button = () =>
			page.getByRole('button', { name: 'Copy differences…' }).element();
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		await expect.poll(menu).toBeTruthy();
		await expect.poll(() => focused()?.getAttribute('role')).toBe('menuitem');
		const firstItem = focused();
		await userEvent.keyboard('{ArrowDown}');
		expect(focused()).not.toBe(firstItem);
		expect(focused()?.getAttribute('role')).toBe('menuitem');
		await userEvent.keyboard('{Escape}');
		await expect.poll(menu).toBeNull();
		expect(focused()).toBe(button());
	});
});

describe('the display settings from the keyboard', () => {
	it('Enter opens them on the first setting, Esc closes them, focus back on their button', async () => {
		await render(DisplaySettingsMenu, { settings: new DisplaySettings() });
		const button = () =>
			document.querySelector<HTMLButtonElement>('button[aria-expanded]');
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: 'Display settings' });
		await expect.element(dialog).toBeVisible();
		await expect
			.element(page.getByRole('combobox', { name: 'Light or dark' }))
			.toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(button());
	});
});

describe('the outline from the keyboard', () => {
	const doc = {
		name: 'Order book',
		orders: [
			{ id: 1, total: 10 },
			{ id: 2, total: 20 }
		],
		meta: { owner: 'Ana' }
	};
	/** The focused line: its key or index and whether it is open. */
	const line = () => {
		const el = focused() as HTMLElement;
		const key = el
			?.querySelector('.au-outline-key, .au-outline-index')
			?.textContent?.trim();
		return `${el?.getAttribute('role')} ${key ?? '(root)'} ${el?.getAttribute('aria-expanded') ?? '-'}`;
	};

	it('is one tab stop, stepped through as a tree: arrows move, open and close; Home and End go to the ends', async () => {
		await render(Outline, { value: doc });
		await expect.element(page.getByRole('tree')).toBeVisible();
		await tabTo(() => document.querySelector('[role=treeitem][tabindex="0"]'));
		expect(
			document.querySelectorAll('[role=treeitem][tabindex="0"]')
		).toHaveLength(1);
		expect(line()).toBe('treeitem (root) true');

		await userEvent.keyboard('{ArrowDown}');
		expect(line()).toBe('treeitem name -');
		await userEvent.keyboard('{ArrowDown}');
		expect(line()).toBe('treeitem orders true');
		// Left closes an open branch; Right opens it, then steps into it.
		await userEvent.keyboard('{ArrowLeft}');
		expect(line()).toBe('treeitem orders false');
		await userEvent.keyboard('{ArrowRight}');
		expect(line()).toBe('treeitem orders true');
		await userEvent.keyboard('{ArrowRight}');
		expect(line()).toBe('treeitem 0 false');
		// Left on a closed one steps out to its parent.
		await userEvent.keyboard('{ArrowLeft}');
		expect(line()).toBe('treeitem orders true');
		await userEvent.keyboard('{End}');
		expect(line()).toBe('treeitem owner -');
		await userEvent.keyboard('{ArrowLeft}');
		expect(line()).toBe('treeitem meta true');
		// Enter opens and closes, as a click does.
		await userEvent.keyboard('{Enter}');
		expect(line()).toBe('treeitem meta false');
		await userEvent.keyboard('{Home}');
		expect(line()).toBe('treeitem (root) true');
	});

	it('Shift+F10 opens a line’s menu; Esc closes it, focus back on the line', async () => {
		await render(Outline, { value: doc });
		await expect.element(page.getByRole('tree')).toBeVisible();
		await tabTo(() => document.querySelector('[role=treeitem][tabindex="0"]'));
		await userEvent.keyboard('{ArrowDown}');
		const at = focused();
		await menuByKeyboard();
		await escapeMenuTo(at);
	});
});
