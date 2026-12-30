// Save view's edits where the page has a part in them. What a click on a table's own controls leaves
// (a sort, a width, a page size) is in table/table-state.spec.ts.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import overTimeCsv from '@arbitrary-ui/examples/blocks/charts/by-quarter.csv?raw';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { reportOf } from '../report';
import {
	bodyRows,
	heading,
	auiOf,
	rightClick,
	show,
	showReporting,
	csvRows,
	settled
} from './table-testing';
import { euroGroupMeasures, mixedCurrencyRows } from './currency-testing';
const overTime = csvRows(overTimeCsv);

/** Right-clicks a body cell of the column keyed `key` and clicks the menu choice `label`. */
async function fromCell(key: string, label: string) {
	const td = bodyRows()[0].querySelector(`.au-td[data-key="${key}"]`)!;
	rightClick(td);
	await expect.element(page.getByRole('menu')).toBeVisible();
	[...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')]
		.find((b) => b.textContent?.trim() === label)!
		.click();
}

describe('the view as edits to the options', () => {
	it('a sort and a filter clicked are written on the table and the column', async () => {
		const edits = await showReporting(orders);
		expect(edits()).toEqual([]);
		await userEvent.click(heading('Items').querySelector('button')!);
		await fromCell('city', t('menu.filterOnly'));
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'sort',
				value: [{ by: 'items', dir: 'asc' }]
			},
			{
				pattern: '$[].city',
				option: 'filter',
				value: ['Vienna']
			}
		]);
	});

	it('a markdown file’s block is written by the name on its fence, and its named options apply', async () => {
		const md = parseMarkdown(
			[
				'Intro.',
				'',
				'```csv #sales',
				'city,items',
				'Brno,3',
				'Vienna,1',
				'```',
				''
			].join('\n')
		);
		const edits = await showReporting(
			md,
			'{"$.blocks.sales[].city": {"label": "Town"}}'
		);
		await expect.element(heading('Town')).toBeVisible();
		await userEvent.click(heading('Items').querySelector('button')!);
		await expect.poll(edits).toEqual([
			{
				pattern: '$.blocks.sales',
				option: 'sort',
				value: [{ by: 'items', dir: 'asc' }]
			}
		]);
	});

	/** Shows the dates example, reporting its edits grouped by date by the options. */
	async function showDates(period?: string) {
		let edits: AuiEdit[] = [];
		await show(
			overTime,
			auiOf(JSON.stringify({ $: { groupBy: 'date', period } })),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		);
		return () => edits;
	}
	const byPeriod = () =>
		page.getByRole('combobox', { name: t('group.groupDatesBy') });

	it("a date grouping's period is written once picked", async () => {
		const edits = await showDates();
		await expect.element(byPeriod()).toHaveValue('month');
		expect(edits()).toEqual([]);
		await byPeriod().selectOptions('week');
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'period',
				value: 'week'
			}
		]);
	});

	it('a period the options set is taken off once the table is grouped by another column', async () => {
		const edits = await showDates('quarter');
		await expect.element(byPeriod()).toHaveValue('quarter');
		expect(edits()).toEqual([]);
		await page
			.getByRole('combobox', { name: t('group.groupedBy') })
			.selectOptions('Region');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'period',
			value: undefined
		});
	});

	it('a pin and a grouping are written too', async () => {
		const edits = await showReporting(orders);
		/** Right-clicks a heading and clicks the menu's item named `name`. */
		const choose = async (text: string, name: string) => {
			const th = heading(text);
			rightClick(th);
			await expect.element(page.getByRole('menu')).toBeVisible();
			[...document.querySelectorAll<HTMLElement>('[role^=menuitem]')]
				.find(
					(b) =>
						b.getAttribute('aria-label') === name
						|| b.textContent?.trim() === name
				)!
				.click();
		};
		await choose('Customer', t('menu.pinStart'));
		await choose('City', t('menu.group'));
		// In the order they were made.
		await expect.poll(edits).toEqual([
			{
				pattern: '$[].customer',
				option: 'pinned',
				value: 'start'
			},
			{
				pattern: '$',
				option: 'groupBy',
				value: 'city'
			}
		]);
	});

	describe("a measure of one currency's amounts", () => {
		const rows = mixedCurrencyRows;
		const grouped = { groupBy: 'city', chart: 'pie' };
		const written = { column: 'amount', currency: 'EUR' };
		const inEur = () =>
			t('table.inCurrency', {
				measure: t('table.sumOf', { column: 'Amount' }),
				currency: 'EUR'
			});
		const measure = () =>
			page.getByRole('combobox', { name: t('group.chartMeasure') });

		it('is written as the column and the currency', async () => {
			const edits = await showReporting(rows, JSON.stringify({ $: grouped }));
			await measure().selectOptions(inEur());
			await expect
				.poll(edits)
				.toEqual([{ pattern: '$', option: 'measure', value: written }]);
		});

		it('is read back as written', async () => {
			const edits = await showReporting(
				rows,
				JSON.stringify({ $: { ...grouped, measure: written } })
			);
			await expect.element(measure()).toHaveDisplayValue(inEur());
			expect(edits()).toEqual([]);
			// The report sums that currency's amounts alone too.
			const [table] = reportOf(
				rows,
				auiOf(JSON.stringify({ $: { ...grouped, measure: written } })),
				{ locale: 'en-US', timeZone: 'UTC' }
			);
			expect(table.groups!.measure).toEqual(written);
			expect(table.groups!.list.map((g) => g.measure)).toEqual(
				euroGroupMeasures
			);
		});
	});
});

describe('a table opened in a row', () => {
	/** Opens or closes the line items of order `at`, a table of several. */
	const toggleLines = (at: number) =>
		bodyRows()
			[at].querySelector<HTMLElement>(
				'.au-td[data-key="lineItems"] .au-expand'
			)!
			.click();
	const several = nested
		.map((o, i) => (o.lineItems.length > 1 ? i : -1))
		.filter((i) => i >= 0);
	/** Finds a heading of the tables opened in rows, by its text. */
	const inner = (text: string) =>
		[...document.querySelectorAll<HTMLElement>('td[colspan] th')].find((th) =>
			th.textContent?.includes(text)
		);
	const sortedEdit = {
		pattern: '$[].lineItems',
		option: 'sort',
		value: [{ by: 'quantity', dir: 'asc' }]
	};
	const hiddenEdit = {
		pattern: '$[].lineItems[].unitPrice',
		option: 'hidden',
		value: true
	};

	/** Sorts the opened table by Quantity and hides its Unit Price column. */
	async function sortAndHide() {
		await expect.poll(() => inner('Quantity')).toBeTruthy();
		await userEvent.click(inner('Quantity')!.querySelector('button')!);
		rightClick(inner('Unit')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		[...document.querySelectorAll<HTMLElement>('[role^=menuitem]')]
			.find((b) => b.getAttribute('aria-label') === t('menu.hide'))!
			.click();
		await expect.poll(() => inner('Unit')).toBeUndefined();
	}

	it('is written for every row’s, and stays so in Save view and in every row once closed', async () => {
		let edits: AuiEdit[] = [];
		await show(nested, {}, undefined, { onviewedits: (e) => (edits = e) });
		toggleLines(several[0]);
		await sortAndHide();
		await expect.poll(() => edits).toEqual([sortedEdit, hiddenEdit]);
		toggleLines(several[0]);
		await expect.poll(() => inner('Quantity')).toBeUndefined();
		await settled();
		expect(edits).toEqual([sortedEdit, hiddenEdit]);
		for (const at of several.slice(0, 2)) {
			toggleLines(at);
			await expect.poll(() => inner('Quantity')).toBeTruthy();
			expect(inner('Quantity')!.getAttribute('aria-sort')).toBe('ascending');
			expect(inner('Unit')).toBeUndefined();
			toggleLines(at);
			await expect.poll(() => inner('Quantity')).toBeUndefined();
		}
	});
});
