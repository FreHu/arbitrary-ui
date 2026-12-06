// A table's `compute` option adds a column per formula, formatted by what the formula gives.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { heading, openHeadingMenu, show, table } from '../table-testing';

const orders = [
	{ id: 1, price: 2.5, qty: 4, placed: '2026-12-01', delivered: '2026-12-05' },
	{ id: 2, price: 10, qty: 1, placed: '2026-12-02', delivered: '2026-12-03' }
];

const cells = (key: string) =>
	[...table().querySelectorAll(`tbody td[data-key="${key}"]`)].map((td) =>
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
		expect(heading('Total')).toBeTruthy();
		await expect.poll(() => cells('total')).toEqual(['10', '10']);
		const lead = cells('lead time');
		expect(lead[0]).toMatch(/4/);
		expect(lead[1]).toMatch(/1/);
		expect(lead[0]).not.toBe('345600000');
	});

	it('adds no column for a formula with a mistake, and keeps the table', async () => {
		await show(orders, options({ broken: 'price *', fine: 'qty + 1' }));
		await expect.poll(() => cells('fine')).toEqual(['5', '2']);
		expect(cells('broken')).toEqual([]);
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
		const dialog = page.getByRole('dialog', { name: t('formula.columnTitle') });
		await expect.element(dialog).toBeVisible();
		await expect.element(dialog.getByRole('combobox')).toHaveValue('price * ');
		await userEvent.keyboard('qty');
		await expect
			.element(
				dialog.getByText(t('formula.gives', { values: '10.00 · 10.00' }))
			)
			.toBeVisible();
		// Esc closes the suggestions only; Enter then keeps the formula.
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog).toBeVisible();
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => cells('Price multiplied'))
			.toEqual(['10.00', '10.00']);
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { 'Price multiplied': 'price * qty' }
		});
	});

	it('says what went wrong above the table, and its chip opens the formula to fix it', async () => {
		await show(orders, options({ label: "id + '-' + qty" }));
		const chip = page.getByRole('button', { name: new RegExp(`^Label: `) });
		await expect.element(chip).toBeVisible();
		await chip.click();
		const dialog = page.getByRole('dialog', {
			name: t('formula.editTitle', { name: 'Label' })
		});
		await expect
			.element(dialog.getByRole('combobox'))
			.toHaveValue("id + '-' + qty");
		await dialog.getByRole('button', { name: t('formula.remove') }).click();
		await expect.element(chip).not.toBeInTheDocument();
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
			.poll(() => cells('Lines · Σ Total'))
			.toEqual(['€5.00', '€4.00']);
		const headings = [...table().querySelectorAll('thead th')].map((th) =>
			th.textContent?.trim()
		);
		expect(headings.indexOf('Lines · Σ Total')).toBe(
			headings.findIndex((h) => h?.startsWith('Lines')) + 1
		);
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'compute',
			value: { 'Lines · Σ Total': 'sum(lines[].total)' }
		});
	});
});
