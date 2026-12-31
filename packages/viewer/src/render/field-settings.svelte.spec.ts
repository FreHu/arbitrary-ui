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
	onviewedits?: (edits: AuiEdit[]) => void,
	options = '{}'
) {
	await page.viewport(1400, 1000);
	return renderView(Preview, {
		value,
		auiOptions: auiOf(options),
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

describe('a field hidden from its menu', () => {
	const line = (count: number) =>
		page.getByRole('button', {
			name: t('value.hiddenFields', { n: String(count), count })
		});
	const customer = { name: 'Dan Berg', city: 'Brno', phone: '123' };

	it('goes, a line under the others brings it back, and Save view writes only what is hidden', async () => {
		let edits: AuiEdit[] = [];
		await showDocument({ customer, total: 12 }, (e) => (edits = e));
		for (const key of ['city', 'phone']) {
			await fieldMenu(key);
			await userEvent.click(
				page.getByRole('menuitem', { name: t('menu.hide') })
			);
			await expect.poll(() => fields(key)).toHaveLength(0);
		}
		const hides = (key: string) => ({
			pattern: `$.customer.${key}`,
			option: 'hidden',
			value: true
		});
		await expect.poll(() => edits).toEqual([hides('city'), hides('phone')]);
		await line(2).click();
		await page
			.getByRole('button', { name: t('value.showField', { field: 'City' }) })
			.click();
		await expect.poll(() => fields('city')).toHaveLength(1);
		expect(edits).toEqual([hides('phone')]);
		// The button clicked is gone: the keys are on the line, for the next one.
		await expect.element(line(1)).toHaveFocus();
	});

	it('one the file hides comes back too, its option taken off; hidden again, nothing is written', async () => {
		let edits: AuiEdit[] = [];
		await showDocument(
			{ customer },
			(e) => (edits = e),
			'{"$.customer.city": {"hidden": true}}'
		);
		await line(1).click();
		await page
			.getByRole('button', { name: t('value.showField', { field: 'City' }) })
			.click();
		await expect
			.poll(() => edits)
			.toEqual([
				{ pattern: '$.customer.city', option: 'hidden', value: undefined }
			]);
		await fieldMenu('city');
		await userEvent.click(page.getByRole('menuitem', { name: t('menu.hide') }));
		await expect.poll(() => edits).toEqual([]);
	});
});

describe('hidden fields of a list’s items', () => {
	const options = '{"$": {"cards": true}, "city": {"hidden": true}}';
	const group = (name: string) =>
		page.getByRole('menuitem', { name, exact: true });
	const one = { n: '1', count: 1 };

	async function showCards(more = options) {
		let edits: AuiEdit[] = [];
		await show(orders, auiOf(more), undefined, {
			onviewedits: (e) => (edits = e)
		});
		return () => edits;
	}

	it('have no line in each item; a field’s menu brings them back in every one', async () => {
		const edits = await showCards();
		await expect.poll(() => fields('name')).toHaveLength(2);
		expect(document.querySelector('.au-hidden-fields')).toBeNull();
		await fieldMenu('name');
		await group(t('value.hiddenFields', one)).click();
		await page.getByRole('menuitem', { name: 'City', exact: true }).click();
		await expect.poll(() => fields('city')).toHaveLength(2);
		expect(edits()).toEqual([
			{ pattern: 'city', option: 'hidden', value: undefined }
		]);
	});

	it('all hidden, are listed by the object’s own menu', async () => {
		await showCards(
			'{"$": {"cards": true}, "city": {"hidden": true}, "name": {"hidden": true}}'
		);
		const said = page.getByText(
			t('value.allFieldsHidden', { n: '2', count: 2 })
		);
		await expect.element(said.first()).toBeVisible();
		rightClick(said.first().element());
		await expect.element(page.getByRole('menu')).toBeVisible();
		await group(
			t('value.hiddenFieldsIn', { n: '2', count: 2, name: 'Customer' })
		).click();
		await page.getByRole('menuitem', { name: 'Name', exact: true }).click();
		await expect.poll(() => fields('name')).toHaveLength(2);
	});

	it('a section’s menu lists those of its object and those beside it', async () => {
		await showDocument(
			{ customer: { name: 'Dan Berg', city: 'Brno' }, total: 1, paid: true },
			() => {},
			'{"city": {"hidden": true}, "total": {"hidden": true}}'
		);
		rightClick(document.querySelector('.au-section-title')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await expect
			.element(group(t('value.hiddenFieldsIn', { ...one, name: 'Customer' })))
			.toBeVisible();
		await expect.element(group(t('value.hiddenFields', one))).toBeVisible();
		await closeMenu();
	});
});

describe('a date field’s settings', () => {
	it('offer the date styles and its label, as a column’s do; a section has no label to turn off', async () => {
		let edits: AuiEdit[] = [];
		await showDocument(
			{ order: { placed: '2026-03-02', city: 'Brno' }, total: 1 },
			(e) => (edits = e)
		);
		await fieldMenu('placed');
		await userEvent.click(
			page.getByRole('menuitem', { name: t('fieldSettings.open') })
		);
		await expect.poll(settingsPanel).toBeTruthy();
		// One title and one ✕: the field's settings are the whole panel.
		expect(
			document.querySelectorAll('.au-side-panel .panel-title')
		).toHaveLength(1);
		expect(
			document.querySelectorAll('.au-side-panel header button')
		).toHaveLength(1);
		await openPanelGroup(t('menu.dates'));
		// Said in one word, explained by its tooltip and to a screen reader.
		await expect
			.element(
				page.getByRole('button', { name: t('menu.dateRelative'), exact: true })
			)
			.toHaveAccessibleDescription(t('menu.dateRelativeTitle'));
		await panelClick(t('menu.dateIso'));
		await panelClick(t('menu.showLabel'));
		await expect
			.poll(() => edits)
			.toEqual([
				{ pattern: '$.order.placed', option: 'dateFormat', value: 'iso' },
				{ pattern: '$.order.placed', option: 'labelHidden', value: true }
			]);
		expect(fields('placed')[0].querySelector('dt')!.className).toContain(
			'sr-only'
		);
		rightClick(
			[...document.querySelectorAll('.au-section-title')].find((e) =>
				e.textContent?.includes('Order')
			)!
		);
		await userEvent.click(
			page.getByRole('menuitem', { name: t('fieldSettings.open') })
		);
		await expect
			.poll(() => settingsPanel()?.querySelector('.panel-title')?.textContent)
			.toContain('Order');
		expect(settingsPanel()!.textContent).not.toContain(t('menu.showLabel'));
		expect(settingsPanel()!.textContent).not.toContain(t('menu.dates'));
	});
});

describe('what a field’s settings offer', () => {
	/** Lists the panel's groups of the first field named `key`, each with what it is set to. */
	async function groupsOf(parent: Record<string, unknown>, key: string) {
		await showDocument({ part: parent, total: 1 }, () => {});
		await fieldMenu(key);
		await userEvent.click(
			page.getByRole('menuitem', { name: t('fieldSettings.open') })
		);
		await expect.poll(settingsPanel).toBeTruthy();
		return new Map(
			[...settingsPanel()!.querySelectorAll('.summary')].map((g) => [
				g.querySelector('.name')?.textContent?.trim(),
				g.querySelector('.choice')?.textContent?.trim()
			])
		);
	}

	it('a date in seconds has its dates, and no unit or decimals', async () => {
		const groups = await groupsOf(
			{ created_at: 1_772_359_200, by: 'Eva' },
			'created_at'
		);
		expect(groups.has(t('menu.dates'))).toBe(true);
		expect(groups.has(t('menu.unit'))).toBe(false);
		expect(groups.has(t('menu.number'))).toBe(false);
	});

	it('names the field beside it that states its unit', async () => {
		const groups = await groupsOf({ weight: 5, unit: 'kg' }, 'weight');
		expect(groups.get(t('menu.unit'))).toBe(
			t('menu.unitBeside', { field: 'unit' })
		);
	});

	it('money that states its currency takes decimals', async () => {
		const groups = await groupsOf(
			{ price: { amount: 3, currency: 'EUR' }, by: 'Eva' },
			'price'
		);
		expect(groups.has(t('menu.number'))).toBe(true);
	});
});

describe('where nothing can save the view', () => {
	it('hidden fields go without a line; an object of them alone says so', async () => {
		await showDocument(
			{ customer: { name: 'Dan Berg', city: 'Brno' }, total: 1 },
			undefined,
			'{"city": {"hidden": true}, "total": {"hidden": true}}'
		);
		await expect.poll(() => fields('name')).toHaveLength(1);
		expect(document.querySelector('.au-hidden-fields')).toBeNull();
		await showDocument(
			{ a: { city: 'Brno' }, b: 1 },
			undefined,
			'{"city": {"hidden": true}}'
		);
		await expect
			.element(page.getByText(t('value.allFieldsHidden', { n: '1', count: 1 })))
			.toBeVisible();
	});
});

describe('where nothing can save the view, a right-click', () => {
	renderOnce(() => showDocument({ customer: { name: 'Dan Berg' } }));

	it('a field has no menu of its own', async () => {
		await expect.poll(() => fields('name').length).toBe(1);
		rightClick(fields('name')[0]);
		await new Promise((r) => setTimeout(r, 100));
		expect(document.querySelector('[role=menu]')).toBeNull();
	});
});
