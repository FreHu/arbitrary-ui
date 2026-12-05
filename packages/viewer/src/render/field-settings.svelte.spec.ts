// A field that is no column (an object's, in a card or the document itself) takes a right-click of its
// own: its menu names it and what its settings apply to, and opens its settings panel.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import Preview from './Preview.svelte';
import {
	auiOf,
	closeMenu,
	menuLines,
	openPanelGroup,
	panelClick,
	renderOnce,
	renderView,
	rightClick,
	settingsPanel,
	show
} from './table-testing';

const orders = [
	{ id: 'A1', customer: { name: 'Dan Berg', city: 'Brno' } },
	{ id: 'A2', customer: { name: 'Eva Kral', city: 'Graz' } }
];

/** Shows a document with no table (`show` waits for one), the edits Save view would write going to `onviewedits`. */
async function showDocument(
	value: unknown,
	onviewedits?: (edits: AuiEdit[]) => void
) {
	await page.viewport(1400, 1000);
	return renderView(Preview, {
		value,
		auiOptions: {},
		format: { locale: 'en-US', timeZone: 'UTC' },
		onviewedits
	});
}

/** Finds the object fields named `key`, in the order they show. */
const fields = (key: string) => [
	...document.querySelectorAll<HTMLElement>(`.au-field[data-key="${key}"]`)
];

/** Right-clicks the first field named `key` and waits for a menu. */
async function fieldMenu(key: string) {
	rightClick(fields(key)[0].querySelector('.au-value') ?? fields(key)[0]);
	await expect.element(page.getByRole('menu')).toBeVisible();
}

describe('a customer’s fields in cards', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(orders, auiOf('{ "$": { "cards": true } }'), undefined, {
			onviewedits: (e) => (edits = e)
		})
	);

	it('a field’s right-click names that field in every item, not the customer column', async () => {
		await expect.poll(() => fields('name').length).toBe(2);
		await fieldMenu('name');
		expect(menuLines()[0]).toContain('Customer › Name');
		expect(menuLines()[0]).toContain(t('fieldSettings.scopeAny'));
		expect(menuLines()).toContain(t('fieldSettings.open'));
		expect(menuLines()).not.toContain(t('columnSettings.open'));
		await closeMenu();
	});

	it('its settings mask that field in every customer, and go to Save view', async () => {
		await fieldMenu('name');
		await userEvent.click(
			page.getByRole('menuitem', { name: t('fieldSettings.open') })
		);
		await expect.poll(settingsPanel).toBeTruthy();
		expect(
			settingsPanel()!.querySelector('.panel-title')?.textContent
		).toContain('Customer › Name');
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await expect
			.poll(() =>
				fields('name').map((f) =>
					f.querySelector('.au-value')?.textContent?.trim()
				)
			)
			.toEqual(['••••••••', '••••••••']);
		expect(edits).toContainEqual({
			pattern: '$[].customer.name',
			option: 'mask',
			value: 'redact'
		});
		await userEvent.keyboard('{Escape}');
	});
});

describe('a field of the document itself', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		showDocument(
			{ customer: { name: 'Dan Berg', city: 'Brno' }, total: 12 },
			(e) => (edits = e)
		)
	);

	it('an object field’s own title targets the whole object', async () => {
		const title = [
			...document.querySelectorAll<HTMLElement>('.au-section-title')
		].find((s) => s.textContent?.includes('Customer'));
		rightClick(title!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()[0]).toBe('» Customer');
		await closeMenu();
	});

	it('says no list, and its settings name it at its one place', async () => {
		await fieldMenu('city');
		expect(menuLines()[0]).toContain('Customer › City');
		expect(menuLines()[0]).not.toContain(t('fieldSettings.scopeAny'));
		await userEvent.click(
			page.getByRole('menuitem', { name: t('fieldSettings.open') })
		);
		await expect.poll(settingsPanel).toBeTruthy();
		const label =
			settingsPanel()!.querySelector<HTMLInputElement>('input.text')!;
		await userEvent.fill(label, 'Town');
		await userEvent.keyboard('{Enter}');
		expect(edits).toContainEqual({
			pattern: '$.customer.city',
			option: 'label',
			value: 'Town'
		});
		await userEvent.keyboard('{Escape}');
	});
});

describe('where nothing can save the view', () => {
	renderOnce(() => showDocument({ customer: { name: 'Dan Berg' } }));

	it('a field has no menu of its own', async () => {
		await expect.poll(() => fields('name').length).toBe(1);
		rightClick(fields('name')[0]);
		await new Promise((r) => setTimeout(r, 100));
		expect(document.querySelector('[role=menu]')).toBeNull();
	});
});
