import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import flatsCsv from '@arbitrary-ui/examples/blocks/charts/flats.csv?raw';
import { auiOf, closeMenu, csvRows, menuLines, show } from '../table-testing';

const flats = csvRows(flatsCsv);

/** Opens the first table's … menu. */
async function openMore() {
	const more = () =>
		document.querySelector<HTMLElement>('.au-table-toolbar button.more');
	await expect.poll(more).toBeTruthy();
	more()!.click();
	await expect.element(page.getByRole('menu')).toBeVisible();
}

/** Opens the first table's Chart button: the charts it can draw. */
async function openCharts() {
	const button = () =>
		document.querySelector<HTMLElement>(
			'.au-table-toolbar button.chart-button'
		);
	await expect.poll(button).toBeTruthy();
	expect(button()!.getAttribute('aria-label')).toBe(t('table.chart'));
	button()!.click();
	await expect.element(page.getByRole('menu')).toBeVisible();
}

/** Opens a group of the open menu in place, by its name. */
const openGroup = (name: string) =>
	page.getByRole('menuitem', { name, exact: true }).click();

/** Picks a line of the open menu by its words. */
const pick = (name: string) =>
	page.getByRole('menuitemcheckbox', { name, exact: true }).click();

const captions = (figure: string) =>
	[...document.querySelectorAll(`figure.${figure}`)].map((f) =>
		f.querySelector('.chart-title')?.textContent?.replace(/\s+/g, ' ').trim()
	);

describe('the toolbar’s Chart button', () => {
	it('lists what the table can draw, and draws the one picked', async () => {
		await show(flats);
		await openMore();
		// The … menu keeps Group by; Chart has its own button.
		expect(menuLines()[0]).toBe(t('menu.groupBy'));
		expect(menuLines()).not.toContain(t('menu.chart'));
		await closeMenu();
		await openCharts();
		expect(menuLines()).toEqual(
			expect.arrayContaining([
				'Rooms against area',
				'Distribution of rooms',
				'Distribution of area',
				'Distribution of price'
			])
		);
		await pick('Rooms against area');
		await expect
			.poll(() => captions('au-scatter'))
			.toEqual(['Rooms against area']);
		await openCharts();
		// The scatter showing is checked, and picking it again closes it.
		expect(menuLines()).toContain('Rooms against area [x]');
		await pick('Rooms against area');
		await expect.poll(() => captions('au-scatter')).toEqual([]);
	});

	it('groups by the column picked under Group by', async () => {
		await show(flats);
		await openMore();
		await openGroup(t('menu.groupBy'));
		await page.getByRole('menuitem', { name: 'City', exact: true }).click();
		await expect
			.element(page.getByRole('combobox', { name: t('group.chartKind') }))
			.toBeVisible();
	});

	it("offers a grouped table's charts in its table's … menu", async () => {
		await show(flats, auiOf('{"$": {"groupBy": "area"}}'));
		await expect
			.element(page.getByRole('combobox', { name: t('group.chartKind') }))
			.toBeVisible();
		await openCharts();
		expect(menuLines()).toEqual(
			expect.arrayContaining([t('group.bar'), t('group.pie')])
		);
		await pick(t('group.bar'));
		// The grouping bar's drop-down shows the same choice.
		await expect
			.element(page.getByRole('combobox', { name: t('group.chartKind') }))
			.toHaveValue('bar');
		await openCharts();
		expect(menuLines()).toContain(`${t('group.bar')} [x]`);
		await closeMenu();
	});

	it('has no Group by or Chart in a small table', async () => {
		await show(flats.slice(0, 5));
		expect(
			document.querySelector('.au-table-toolbar button.chart-button')
		).toBeNull();
		// Its toolbar, where it has one, holds only the way to code.
		const more = document.querySelector<HTMLElement>(
			'.au-table-toolbar button.more'
		);
		if (!more) return;
		more.click();
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()).not.toContain(t('menu.chart'));
		expect(menuLines()).not.toContain(t('menu.groupBy'));
		await closeMenu();
	});
});

describe("a column filter's Chart", () => {
	it('opens the chart picker for the column', async () => {
		await show(flats);
		const th = [...document.querySelectorAll('th')].find((h) =>
			h.textContent?.includes('Area')
		)!;
		th.querySelector<HTMLButtonElement>('.au-th-filter')!.click();
		const dialog = page.getByRole('dialog', {
			name: t('filter.title', { column: 'Area' })
		});
		await expect.element(dialog).toBeVisible();
		await dialog
			.getByRole('button', { name: t('filter.chart'), exact: false })
			.click();
		await expect.element(dialog).not.toBeInTheDocument();
		expect(menuLines()).toEqual([
			'Area against rooms',
			'Area against price',
			'Distribution of area'
		]);
		await pick('Area against price');
		await expect
			.poll(() => captions('au-scatter'))
			.toEqual(['Area against price']);
	});
});
