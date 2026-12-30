// A table's `compute` option adds a column per formula, formatted by what the formula gives; the
// header's formula row writes them in place.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { heading, openHeadingMenu, show, table } from '../table-testing';

const orders = [
	{ id: 1, price: 2.5, qty: 4, placed: '2026-12-01', delivered: '2026-12-05' },
	{ id: 2, price: 10, qty: 1, placed: '2026-12-02', delivered: '2026-12-03' }
];

const cells = (key: string) =>
	[...table().querySelectorAll(`tbody .au-td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

const options = (compute: Record<string, string>) =>
	parseAui(JSON.stringify({ $: { compute } }), 'en').auiOptions;

describe('computed columns', () => {
	it('shows a column per formula, after the data’s, a duration as one', async () => {
		await show(
			orders,
			options({ total: 'price * qty', 'lead time': 'delivered - placed' })
		);
		expect(heading('total')).toBeTruthy();
		await expect.poll(() => cells('total')).toEqual(['10', '10']);
		const lead = cells('lead time');
		expect(lead[0]).toMatch(/4/);
		expect(lead[1]).toMatch(/1/);
		expect(lead[0]).not.toBe('345600000');
	});

	it('keeps an empty column for a formula with a mistake, marked on its heading, and keeps the table', async () => {
		await show(orders, options({ broken: 'price *', fine: 'qty + 1' }));
		await expect.poll(() => cells('fine')).toEqual(['5', '2']);
		expect(cells('broken')).toEqual(['·', '·']);
		expect(heading('broken').querySelector('.au-formula-broken')).toBeTruthy();
	});
});

describe('writing a formula on the page', () => {
	it('starts a new column from a column’s menu, and Save view writes it into the aui file', async () => {
		let edits: AuiEdit[] = [];
		await show(orders, {}, undefined, { onviewedits: (e) => (edits = e) });
		await openHeadingMenu('Price');
		await page
			.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
			.click();
		await page.getByRole('menuitem', { name: t('formula.startTimes') }).click();
		const field = page.getByRole('combobox', {
			name: t('formula.editTitle', { name: 'Price multiplied' })
		});
		await expect.element(field).toHaveFocus();
		await expect.element(field).toHaveValue('price * ');
		await userEvent.keyboard('qty');
		// The column follows as it's typed, before it's kept.
		await expect
			.poll(() => cells('Price multiplied'))
			.toEqual(['10.00', '10.00']);
		// Esc closes the suggestions only; Enter then keeps the formula.
		await userEvent.keyboard('{Escape}');
		await expect.element(field).toHaveValue('price * qty');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => edits)
			.toContainEqual({
				pattern: '$',
				option: 'compute',
				value: { 'Price multiplied': 'price * qty' }
			});
	});

	it('says what went wrong above the table, and its chip puts the cursor into the formula', async () => {
		await show(orders, options({ label: "id + '-' + qty" }));
		const chip = page.getByRole('button', { name: /^label: / });
		await expect.element(chip).toBeVisible();
		await chip.click();
		const field = page.getByRole('combobox', {
			name: t('formula.editTitle', { name: 'label' })
		});
		await expect.element(field).toHaveFocus();
		await expect.element(field).toHaveValue("id + '-' + qty");
	});
});

describe('a column’s New column, by formula', () => {
	it('adds a list’s total as a formula, beside the list, as money, and Save view writes it', async () => {
		let edits: AuiEdit[] = [];
		const withLines = [
			{ id: 1, lines: [{ total: 2 }, { total: 3 }], currency: 'EUR' },
			{ id: 2, lines: [{ total: 4 }], currency: 'EUR' }
		];
		await show(withLines, {}, undefined, { onviewedits: (e) => (edits = e) });
		await openHeadingMenu('Lines');
		await page
			.getByRole('menuitem', { name: t('formula.newColumn'), exact: true })
			.click();
		await page
			.getByRole('menuitemcheckbox', {
				name: t('table.sumOf', { column: 'Total' })
			})
			.click();
		await expect
			.poll(() => cells('Lines · ∑ Total'))
			.toEqual(['€5.00', '€4.00']);
		const headings = [...table().querySelectorAll('thead th')].map((th) =>
			th.textContent?.trim()
		);
		expect(headings.indexOf('Lines · ∑ Total')).toBe(
			headings.findIndex((h) => h?.startsWith('Lines')) + 1
		);
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { 'Lines · ∑ Total': 'sum(lines[].total)' }
		});
	});
});

/** Holds a table long enough for the toolbar's full More menu, where Add a column with a formula is. */
const many = Array.from({ length: 30 }, (_, i) => ({
	id: i + 1,
	price: 1,
	qty: (i % 3) + 1
}));

/** Shows the orders (or `rows`) with `compute`; the edits Save view would write, read when asked. */
async function showOrders(
	compute?: Record<string, string>,
	rows: readonly object[] = orders
) {
	let edits: AuiEdit[] = [];
	await show(rows, compute ? options(compute) : {}, undefined, {
		onviewedits: (e) => (edits = e)
	});
	return () => edits;
}

const fieldOf = (name: string) =>
	page.getByRole('combobox', { name: t('formula.editTitle', { name }) });

/** Opens the formula row on a computed column, by the mark on its heading. */
async function openFormula(heading: string) {
	await page
		.getByRole('columnheader', { name: new RegExp(heading) })
		.getByRole('button', { name: t('formula.editColumn') })
		.click();
}

/** Puts the keys into a formula field, its text selected for typing over. */
async function typeOver(name: string, text: string) {
	if (!table().querySelector('.au-formula-row')) await openFormula(name);
	await fieldOf(name).click();
	await userEvent.keyboard('{Control>}a{/Control}');
	await userEvent.keyboard(text);
}

/** Adds a column with a formula by the toolbar's Formulas button: the table has no computed column yet. */
async function addColumn() {
	await page
		.getByRole('button', { name: t('formula.toolbarButton'), exact: true })
		.click();
}

describe('the formula row', () => {
	it('has no formula row without a computed column', async () => {
		await showOrders();
		expect(table().querySelector('.au-formula-row')).toBeNull();
	});

	it('opens on a formula’s mark, and closes by its button or by Esc with nothing to put back, the keys back on the mark', async () => {
		await showOrders({ total: 'price * qty' });
		expect(table().querySelector('.au-formula-row')).toBeNull();
		await openFormula('total');
		await expect.element(fieldOf('total')).toHaveFocus();
		const mark = () =>
			heading('total').querySelector<HTMLElement>('.au-formula-open');
		await userEvent.keyboard('{Escape}');
		await expect
			.poll(() => table().querySelector('.au-formula-row'))
			.toBeNull();
		await expect.poll(() => document.activeElement).toBe(mark());
		await openFormula('total');
		await page.getByRole('button', { name: t('formula.closeRow') }).click();
		await expect
			.poll(() => table().querySelector('.au-formula-row'))
			.toBeNull();
	});

	it('shows a computed column’s name, then its formula, across the table', async () => {
		await showOrders({ total: 'price * qty' });
		await openFormula('total');
		await expect
			.poll(() => table().querySelector('.au-formula-row'))
			.toBeTruthy();
		await expect.element(fieldOf('total')).toHaveValue('price * qty');
		const row = table().querySelector('.au-formula-row')!;
		await expect
			.element(page.getByRole('combobox', { name: t('formula.nameLabel') }))
			.toHaveValue('total');
		expect(row.textContent?.trim()).toMatch(/= price \* qty/);
		expect(row.querySelectorAll('td')).toHaveLength(1);
	});

	it('shows the formula a column’s menu opens, of several', async () => {
		await showOrders({ total: 'price * qty', double: 'qty * 2' });
		await openFormula('total');
		await expect.element(fieldOf('total')).toHaveValue('price * qty');
		await openHeadingMenu('double');
		await page.getByRole('menuitem', { name: t('formula.editColumn') }).click();
		await expect.element(fieldOf('double')).toHaveFocus();
		await expect.element(fieldOf('double')).toHaveValue('qty * 2');
	});

	it('switches to another computed column from the list by its name, and New adds one', async () => {
		await showOrders({ total: 'price * qty', double: 'qty * 2' });
		await openFormula('total');
		const name = page.getByRole('combobox', { name: t('formula.nameLabel') });
		await name.click();
		await userEvent.keyboard('{ArrowDown}');
		await page.getByRole('option', { name: 'double' }).click();
		await expect.element(fieldOf('double')).toHaveFocus();
		await expect.element(fieldOf('double')).toHaveValue('qty * 2');
		await page
			.getByRole('button', { name: t('formula.newColumn'), exact: true })
			.click();
		await expect.element(name).toHaveFocus();
		await expect.element(name).toHaveValue('New column 1');
	});

	it('works the column out as the formula is typed, and Enter keeps it', async () => {
		const edits = await showOrders({ total: 'price * qty' });
		await typeOver('total', 'price * 2');
		await expect.poll(() => cells('total')).toEqual(['5', '20']);
		expect(edits()).toEqual([]);
		await userEvent.keyboard('{Enter}');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { total: 'price * 2' }
		});
		await expect.element(fieldOf('total')).toHaveFocus();
	});

	it('puts back what was there on Esc', async () => {
		const edits = await showOrders({ total: 'price * qty' });
		await typeOver('total', 'price + 1');
		await expect.poll(() => cells('total')).toEqual(['3.5', '11']);
		await userEvent.keyboard('{Escape}');
		await expect.element(fieldOf('total')).toHaveValue('price * qty');
		await expect.poll(() => cells('total')).toEqual(['10', '10']);
		expect(edits()).toEqual([]);
	});

	it('says what is wrong under the field, and a formula that can’t run keeps an empty column', async () => {
		await showOrders({ total: 'price * qty' });
		await typeOver('total', 'qtx * price');
		const field = fieldOf('total');
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
		await expect.element(field).toHaveAccessibleDescription(/qtx/);
		await typeOver('total', 'price *');
		await userEvent.keyboard('{Tab}');
		await expect.poll(() => cells('total')).toEqual(['·', '·']);
		expect(heading('total').querySelector('.au-formula-broken')).toBeTruthy();
	});

	it('adds a column: its name first, then its formula, in the formula row', async () => {
		const edits = await showOrders(undefined, many);
		await addColumn();
		// The row's name field, "New column 1" selected for typing over.
		const name = page.getByRole('combobox', { name: t('formula.nameLabel') });
		await expect.element(name).toHaveFocus();
		await expect.element(name).toHaveValue('New column 1');
		await userEvent.keyboard('Doubled{Enter}');
		await expect.element(fieldOf('Doubled')).toHaveFocus();
		await userEvent.keyboard('qty * 2');
		await expect
			.poll(() => cells('Doubled').slice(0, 3))
			.toEqual(['2', '4', '6']);
		await userEvent.keyboard('{Enter}');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { Doubled: 'qty * 2' }
		});
	});

	it('goes on to the formula from a new name by Tab and by a click, the row drawn again for the name', async () => {
		await showOrders(undefined, many);
		await addColumn();
		await userEvent.keyboard('Doubled{Tab}');
		await expect.element(fieldOf('Doubled')).toHaveFocus();
		await addColumn();
		await userEvent.keyboard('Tripled');
		await page
			.getByRole('combobox', {
				name: t('formula.editTitle', { name: 'New column 1' })
			})
			.click();
		await expect.element(fieldOf('Tripled')).toHaveFocus();
		await userEvent.keyboard('qty * 3');
		await expect.poll(() => cells('Tripled').slice(0, 2)).toEqual(['3', '6']);
	});

	it('drops a new column on Esc', async () => {
		const edits = await showOrders(undefined, many);
		await addColumn();
		await userEvent.keyboard('{Enter}');
		await expect
			.element(page.getByRole('combobox', { name: /new column 1/i }))
			.toHaveFocus();
		await userEvent.keyboard('qty');
		// The first Esc closes the suggestions typing opened; the second drops the column.
		await userEvent.keyboard('{Escape}{Escape}');
		await expect.poll(() => cells('New column 1')).toEqual([]);
		expect(table().querySelector('.au-formula-row')).toBeNull();
		expect(edits()).toEqual([]);
	});

	it('renames a computed column in the formula row: the formula’s name', async () => {
		const edits = await showOrders({ total: 'price * qty' });
		await openFormula('total');
		const name = page.getByRole('combobox', { name: t('formula.nameLabel') });
		await expect.element(name).toHaveValue('total');
		await name.click();
		await userEvent.keyboard('{Control>}a{/Control}Amount{Enter}');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { Amount: 'price * qty' }
		});
		await expect.element(fieldOf('Amount')).toHaveFocus();
	});

	it('says so where another column has the name', async () => {
		await showOrders({ total: 'price * qty' });
		await openFormula('total');
		const name = page.getByRole('combobox', { name: t('formula.nameLabel') });
		await name.click();
		await userEvent.keyboard('{Control>}a{/Control}price{Enter}');
		await expect
			.element(name)
			.toHaveAccessibleDescription(
				t('formula.columnExists', { name: 'price' })
			);
	});
});
