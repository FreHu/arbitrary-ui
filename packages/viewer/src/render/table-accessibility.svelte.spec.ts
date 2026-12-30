// What a table tells a screen reader beyond its cells: its name, its true size, what a filter leaves.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import wide from '@arbitrary-ui/examples/fixtures/wide-export.json';
import { focused } from './keyboard-testing';
import Preview from './Preview.svelte';
import { table } from './table-testing';

const CITIES = ['Brno', 'Zlin', 'Praha'];
const orders = Array.from({ length: 60 }, (_, i) => ({
	id: i + 1,
	city: CITIES[i % 3],
	paid: i % 2 === 0 ? 'yes' : 'no'
}));
const shows = async (value: unknown, options: object = {}) => {
	const { auiOptions } = parseAui(JSON.stringify(options));
	await render(Preview, { value, auiOptions, name: 'orders' });
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
};
const said = () => document.querySelector('.au-table-said')?.textContent.trim();
const rowIndexes = () =>
	[...table().querySelectorAll('tr[aria-rowindex]')].map((r) =>
		Number(r.getAttribute('aria-rowindex'))
	);
const only = (column: string, ...filter: string[]) => ({
	[column]: { filter }
});

describe('the name of a table', () => {
	it('is the document’s, or that of the field it is under', async () => {
		await shows({ orders, stock: orders.slice(0, 3) });
		expect(
			[...document.querySelectorAll('.au-table')].map((e) =>
				e.getAttribute('aria-label')
			)
		).toEqual(['Orders', 'Stock']);
	});
	it('stands on the whole document’s table too', async () => {
		await shows(orders);
		expect(table().getAttribute('aria-label')).toBe('orders');
	});
});

describe('the size of a table drawn in part', () => {
	it('says how many rows there are, and which show, on each page', async () => {
		await shows(orders);
		// The heading is a row too.
		expect(table().getAttribute('aria-rowcount')).toBe('61');
		expect(rowIndexes().slice(0, 2)).toEqual([1, 2]);
		await page.getByRole('button', { name: t('table.nextPage') }).click();
		await expect.poll(() => rowIndexes()[1]).toBe(27);
		await expect.poll(said).toBe('26–50 of 60');
	});
	it('says how many columns there are, and which show', async () => {
		await shows(wide);
		const columns = Object.keys(wide[0]);
		expect(table().getAttribute('aria-colcount')).toBe(String(columns.length));
		const at = (el: Element) => [
			(el as HTMLElement).dataset.key,
			el.getAttribute('aria-colindex')
		];
		const box = table().closest('.scroll-box')!;
		box.scrollLeft = box.scrollWidth;
		const last = columns.at(-1)!;
		await expect
			.poll(() => table().querySelector(`th[data-key="${last}"]`))
			.toBeTruthy();
		for (const el of table().querySelectorAll('th[data-key], .au-td[data-key]'))
			expect(at(el)).toEqual([
				(el as HTMLElement).dataset.key,
				String(columns.indexOf((el as HTMLElement).dataset.key!) + 1)
			]);
	});
	it('says nothing of it where all of it shows', async () => {
		await shows(orders.slice(0, 5));
		for (const a of ['aria-rowcount', 'aria-colcount'])
			expect(table().hasAttribute(a)).toBe(false);
		expect(rowIndexes()).toEqual([]);
	});
});

describe('a filter', () => {
	it('taken off by keys says what shows, focus on the next one, then on the table', async () => {
		await shows(orders, { ...only('city', 'Brno'), ...only('paid', 'yes') });
		expect(said()).toBe('');
		const remove = (column: string) =>
			page.getByRole('button', { name: t('table.removeFilter', { column }) });
		(remove('City').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(said).toBe('1–25 of 30');
		await expect.poll(focused).toBe(remove('Paid').element());
		await userEvent.keyboard('{Enter}');
		await expect.poll(said).toBe('1–25 of 60');
		await expect.poll(focused).toBe(table());
	});
	it('that leaves nothing, cleared, gives focus to the table', async () => {
		await shows(orders, only('city', 'Nowhere'));
		const clear = page.getByRole('button', {
			name: t('table.clearFiltersButton')
		});
		(clear.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(focused).toBe(table());
	});
});

describe('null', () => {
	it('is told apart from the text "null"', async () => {
		await shows([
			{ id: 1, note: null },
			{ id: 2, note: 'null' }
		]);
		const cell = (row: number) =>
			table().querySelector(`tr[data-row="${row}"] .au-td[data-key="note"]`)!;
		expect(cell(0).querySelector('.au-null')?.getAttribute('aria-label')).toBe(
			t('value.nullSaid')
		);
		expect(cell(0).textContent.trim()).toBe('null');
		expect(cell(1).querySelector('[aria-label]')).toBeNull();
	});
});

describe('the heading of a row', () => {
	const headings = () =>
		[...table().querySelectorAll<HTMLElement>('tbody th[scope="row"]')].map(
			(th) => th.dataset.key
		);
	it('is one cell of each, which looks as the others do', async () => {
		await shows(orders.slice(0, 3));
		expect(headings()).toEqual(['id', 'id', 'id']);
		const look = (key: string) => {
			const { fontWeight, verticalAlign, paddingLeft, color } =
				getComputedStyle(table().querySelector(`.au-td[data-key="${key}"]`)!);
			return { fontWeight, verticalAlign, paddingLeft, color };
		};
		expect(look('id')).toEqual(look('city'));
	});
	it('is the title option’s column, a pivot’s key and a group', async () => {
		await shows(orders.slice(0, 3), { $: { title: 'city' } });
		expect(new Set(headings())).toEqual(new Set(['city']));
		await render(Preview, {
			value: orders,
			auiOptions: parseAui('{"$":{"groupBy":"city"}}').auiOptions
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('tbody th[scope="row"]')].map((th) =>
					th.textContent?.trim()
				)
			)
			.toEqual(expect.arrayContaining(CITIES));
	});
	it('is none where no column names the rows', async () => {
		await shows([
			{ city: 'Brno', sales: 1 },
			{ city: 'Brno', sales: 2 }
		]);
		expect(headings()).toEqual([]);
	});
});
