import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import large from '@arbitrary-ui/examples/tables/large-table.json';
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
	csvRows
} from './table-testing';
const overTime = csvRows(overTimeCsv);

/** Right-clicks a body cell of the column keyed `key` and clicks the menu choice `label`. */
async function fromCell(key: string, label: string) {
	const td = bodyRows()[0].querySelector(`td[data-key="${key}"]`)!;
	rightClick(td);
	await expect.element(page.getByRole('menu')).toBeVisible();
	[...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')]
		.find((b) => b.textContent?.trim() === label)!
		.click();
}

/** Shows or hides a column from the column chooser. */
async function chooseColumn(name: string) {
	await page
		.getByRole('button', { name: t('table.chooseColumns'), exact: false })
		.click();
	await page.getByRole('menuitemcheckbox', { name, exact: true }).click();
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
				value: { by: 'items', dir: 'asc' }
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
				value: { by: 'items', dir: 'asc' }
			}
		]);
	});

	it('a column hidden or shown is written as far as it differs from the rare-column rule', async () => {
		// 60 rows, one with a note: rare, so hidden without a word from the options.
		const rows = Array.from({ length: 60 }, (_, i) => ({
			id: i,
			city: 'Brno',
			...(i === 0 && { note: 'fragile' })
		}));
		let edits: AuiEdit[] = [];
		await show(rows, {}, undefined, { onviewedits: (e) => (edits = e) });
		await chooseColumn('City');
		await chooseColumn('Note');
		await expect
			.poll(() => edits)
			.toEqual([
				{
					pattern: '$[].city',
					option: 'hidden',
					value: true
				},
				{
					pattern: '$[].note',
					option: 'hidden',
					value: false
				}
			]);
		// Hidden again, the note is as the rule has it: nothing to write.
		await chooseColumn('Note');
		await expect
			.poll(() => edits)
			.toEqual([
				{
					pattern: '$[].city',
					option: 'hidden',
					value: true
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
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'groupBy',
				value: 'city'
			},
			{
				pattern: '$[].customer',
				option: 'pinned',
				value: 'start'
			}
		]);
	});

	describe("a measure of one currency's amounts", () => {
		const rows = [
			{ city: 'Prague', amount: 900, currency: 'CZK' },
			{ city: 'Prague', amount: 20, currency: 'EUR' },
			{ city: 'Brno', amount: 30, currency: 'CZK' },
			{ city: 'Brno', amount: 50, currency: 'EUR' }
		];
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
			expect(table.groups!.list.map((g) => g.measure)).toEqual([
				{ value: 20, text: '€20.00' },
				{ value: 50, text: '€50.00' }
			]);
		});
	});

	it('a table opened in a row is written for every row’s, as they share one layout', async () => {
		let edits: AuiEdit[] = [];
		await show(nested, {}, undefined, { onviewedits: (e) => (edits = e) });
		// An order with several line items, which show as a table (one shows as an object).
		const at = nested.findIndex((o) => o.lineItems.length > 1);
		bodyRows()
			[at].querySelector<HTMLElement>('td[data-key="lineItems"] .au-expand')!
			.click();
		const innerHeading = () =>
			[...document.querySelectorAll<HTMLElement>('td[colspan] th')].find((th) =>
				th.textContent?.includes('Quantity')
			);
		await expect.poll(innerHeading).toBeTruthy();
		const qty = innerHeading()!;
		await userEvent.click(qty.querySelector('button')!);
		await expect
			.poll(() => edits)
			.toEqual([
				{
					pattern: '$[].lineItems',
					option: 'sort',
					value: { by: 'quantity', dir: 'asc' }
				}
			]);
	});

	it('a field pulled up and a width dragged to are written too', async () => {
		let edits: AuiEdit[] = [];
		await show(nested, {}, undefined, { onviewedits: (e) => (edits = e) });
		const th = heading('Customer');
		rightClick(th);
		await page.getByRole('menuitemcheckbox', { name: 'Tier' }).click();
		// The grip on Status's edge, dragged 80 px wider.
		const grip = heading('Status').querySelector<HTMLElement>('.au-resize')!;
		const g = grip.getBoundingClientRect();
		const at = (x: number) => ({
			pointerId: 1,
			button: 0,
			clientX: x,
			clientY: g.top + g.height / 2,
			bubbles: true
		});
		const before = Math.round(heading('Status').getBoundingClientRect().width);
		grip.dispatchEvent(new PointerEvent('pointerdown', at(g.left)));
		grip.dispatchEvent(new PointerEvent('pointermove', at(g.left + 80)));
		grip.dispatchEvent(new PointerEvent('pointerup', at(g.left + 80)));
		await expect
			.poll(() => edits)
			.toEqual([
				{
					pattern: '$',
					option: 'add',
					value: ['customer.tier']
				},
				{
					pattern: '$[].status',
					option: 'width',
					value: before + 80
				}
			]);
	});

	it('a page size picked is written; the default is no option', async () => {
		let edits: AuiEdit[] = [];
		await show(large, {}, undefined, { onviewedits: (e) => (edits = e) });
		await userEvent.selectOptions(
			document.querySelector<HTMLSelectElement>('select')!,
			'100'
		);
		await expect
			.poll(() => edits)
			.toEqual([
				{
					pattern: '$',
					option: 'pageSize',
					value: 100
				}
			]);
		await userEvent.selectOptions(
			document.querySelector<HTMLSelectElement>('select')!,
			'25'
		);
		await expect.poll(() => edits).toEqual([]);
	});

	it('what the options already say is no edit; turning an option off takes it off its key', async () => {
		const edits = await showReporting(
			orders,
			'{ "$": { "sort": "items" }, "city": { "filter": ["Vienna"] } }'
		);
		expect(edits()).toEqual([]);
		// Ascending, the sort the options set: one click makes it descending.
		await userEvent.click(heading('Items').querySelector('button')!);
		await page
			.getByRole('button', {
				name: t('table.removeFilter', { column: 'City' })
			})
			.click();
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'sort',
				value: { by: 'items', dir: 'desc' }
			},
			{
				pattern: 'city',
				option: 'filter',
				value: undefined
			}
		]);
	});
});
