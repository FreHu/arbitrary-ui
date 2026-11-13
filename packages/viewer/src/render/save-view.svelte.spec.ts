import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/01-tables/01-orders.json';
import nested from '@arbitrary-ui/examples/01-tables/02-orders-with-nested-objects.json';
import large from '@arbitrary-ui/examples/01-tables/06-large-table.json';
import overTime from '@arbitrary-ui/examples/05-charts/28-columns-over-time.json';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { bodyRows, heading, hintsOf, show } from './table-testing';

/** The edits the preview last reported, read when asked. */
async function showReporting(hints = '{}') {
	let edits: HintEdit[] = [];
	await show(orders, hintsOf(hints), undefined, {
		onviewedits: (e) => (edits = e)
	});
	return () => edits;
}

/** Right-clicks a body cell of the column keyed `key` and clicks the menu choice `label`. */
async function fromCell(key: string, label: string) {
	const td = bodyRows()[0].querySelector(`td[data-key="${key}"]`)!;
	const r = td.getBoundingClientRect();
	td.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left + 5,
			clientY: r.top + 5
		})
	);
	await expect.element(page.getByRole('menu')).toBeVisible();
	[...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')]
		.find((b) => b.textContent?.trim() === label)!
		.click();
}

describe('the view as edits to the hints', () => {
	it('a sort and a filter clicked are written on the table and the column', async () => {
		const edits = await showReporting();
		expect(edits()).toEqual([]);
		await userEvent.click(heading('Items').querySelector('button')!);
		await fromCell('city', 'Only this value');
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

	it('a column hidden or shown is written as far as it differs from the rare-column rule', async () => {
		// 60 rows, one with a note: rare, so hidden without a word from the hints.
		const rows = Array.from({ length: 60 }, (_, i) => ({
			id: i,
			city: 'Brno',
			...(i === 0 && { note: 'fragile' })
		}));
		let edits: HintEdit[] = [];
		await show(rows, {}, undefined, { onviewedits: (e) => (edits = e) });
		await page.getByRole('button', { name: /^Choose columns/ }).click();
		await page.getByRole('menuitemcheckbox', { name: 'City' }).click();
		await page.getByRole('button', { name: /^Choose columns/ }).click();
		await page.getByRole('menuitemcheckbox', { name: 'Note' }).click();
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
		await page.getByRole('button', { name: /^Choose columns/ }).click();
		await page.getByRole('menuitemcheckbox', { name: 'Note' }).click();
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

	/** The edits reported over the dates example, grouped by date by the hints. */
	async function showDates(period?: string) {
		let edits: HintEdit[] = [];
		await show(
			overTime,
			hintsOf(JSON.stringify({ $: { groupBy: 'date', period } })),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		);
		return () => edits;
	}
	const byPeriod = () => page.getByRole('combobox', { name: 'Group dates by' });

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

	it('a hinted period is taken off once the table is grouped by another column', async () => {
		const edits = await showDates('quarter');
		await expect.element(byPeriod()).toHaveValue('quarter');
		expect(edits()).toEqual([]);
		await page
			.getByRole('combobox', { name: 'Grouped by' })
			.selectOptions('Region');
		await expect.poll(edits).toContainEqual({
			pattern: '$',
			option: 'period',
			value: undefined
		});
	});

	it('a pin and a grouping are written too', async () => {
		const edits = await showReporting();
		/** Right-clicks a heading and clicks the menu's item named `name`. */
		const choose = async (text: string, name: string) => {
			const th = heading(text);
			const r = th.getBoundingClientRect();
			th.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: r.left + 5,
					clientY: r.top + 5
				})
			);
			await expect.element(page.getByRole('menu')).toBeVisible();
			[...document.querySelectorAll<HTMLElement>('[role^=menuitem]')]
				.find(
					(b) =>
						b.getAttribute('aria-label') === name
						|| b.textContent?.trim() === name
				)!
				.click();
		};
		await choose('Customer', 'Pin left');
		await choose('City', 'Group');
		await expect.poll(edits).toEqual([
			{
				pattern: '$',
				option: 'groupBy',
				value: 'city'
			},
			{
				pattern: '$[].customer',
				option: 'pinned',
				value: 'left'
			}
		]);
	});

	it('a table opened in a row is written for every row’s, as they share one layout', async () => {
		let edits: HintEdit[] = [];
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
		let edits: HintEdit[] = [];
		await show(nested, {}, undefined, { onviewedits: (e) => (edits = e) });
		const th = heading('Customer');
		const r = th.getBoundingClientRect();
		th.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: r.left + 5,
				clientY: r.top + 5
			})
		);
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

	it('a page size picked is written; the default is no hint', async () => {
		let edits: HintEdit[] = [];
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

	it('what the hints already say is no edit; turning a hinted option off takes it off its key', async () => {
		const edits = await showReporting(
			'{ "$": { "sort": "items" }, "city": { "filter": ["Vienna"] } }'
		);
		expect(edits()).toEqual([]);
		// Ascending, the hinted sort: one click makes it descending.
		await userEvent.click(heading('Items').querySelector('button')!);
		await page.getByRole('button', { name: 'Remove the City filter' }).click();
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
