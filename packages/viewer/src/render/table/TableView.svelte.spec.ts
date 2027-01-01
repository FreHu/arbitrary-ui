import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { watchCopies } from '../clipboard-testing';
import orders from '@arbitrary-ui/examples/tables/orders.json';
import { cellReading, parseAui } from '@arbitrary-ui/core/infer/aui';
import { render } from 'vitest-browser-svelte';
import legacy from '@arbitrary-ui/examples/fixtures/codes-named-by-a-schema.json';
import legacySchema from '@arbitrary-ui/examples/fixtures/codes-named-by-a-schema.schema.json?raw';
import { schemaOptions } from '@arbitrary-ui/core/infer/schema/schema';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import shopCsv from '@arbitrary-ui/examples/tables/csv-export.csv?raw';
import shopOptions from '@arbitrary-ui/examples/tables/csv-export.aui.json?raw';
import Preview from '../Preview.svelte';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import addedText from '@arbitrary-ui/examples/blocks/shaping-a-table/arranged.json?raw';
import addedOptions from '@arbitrary-ui/examples/blocks/shaping-a-table/arranged.aui.json?raw';
import { withAddedFields } from '@arbitrary-ui/core/infer/added-fields';
import { KEY_COLUMN } from '@arbitrary-ui/core/infer/shape';
import translations from '@arbitrary-ui/examples/comparisons/translations.json';
import environments from '@arbitrary-ui/examples/fixtures/environment-config.json';
import rated from '@arbitrary-ui/examples/fixtures/orders-with-rates.json';
import ratedOptions from '@arbitrary-ui/examples/fixtures/orders-with-rates.aui.json?raw';
import large from '@arbitrary-ui/examples/tables/2000-orders.json';
import customers from '@arbitrary-ui/examples/blocks/how-values-show/empty.json';
import pinnedUnits from '@arbitrary-ui/examples/tables/wide-table-with-pinned-columns.json';
import pinnedOptions from '@arbitrary-ui/examples/tables/wide-table-with-pinned-columns.aui.json?raw';
import {
	fromMore,
	bodyRows,
	closeMenu,
	menuLines,
	showReporting,
	dragSideways,
	heading,
	auiOf,
	openHeadingMenu as openMenu,
	renderOnce,
	rightClick,
	selectedCount,
	show,
	table,
	text
} from '../table-testing';
import { MIN_COLUMN_WIDTH } from './column-window';
import {
	DEFAULT_SAMPLE_SIZE,
	sampleSize,
	setSampleSize
} from '@arbitrary-ui/core/infer/sample.svelte';
import { reportOf } from '../../report';

/** Holds enough rows for a toolbar, few enough for one page. */
const twelveOrders = Array.from({ length: 12 }, (_, i) => ({
	id: i + 1,
	city: ['Brno', 'Praha', 'Wien'][i % 3],
	status: i % 2 ? 'shipped' : 'open',
	amount: (i + 1) * 10
}));

describe('opening cells', () => {
	it('cells in different rows stay open together; another cell of the same row takes its place', async () => {
		await show(nested);
		const buttons = () => [
			...table().querySelectorAll<HTMLButtonElement>('.au-expand')
		];
		const customerOf = (row: number) =>
			buttons().filter((b) => b.closest('tr') === bodyRows()[row])[0];
		const open = () =>
			buttons().filter((b) => b.getAttribute('aria-expanded') === 'true');

		customerOf(0).click();
		await expect.poll(() => open().length).toBe(1);
		// The first row's detail sits right under it, so the second data row moves down one.
		const second = bodyRows().filter((r) => r.querySelector('.au-expand'))[1];
		buttons()
			.filter((b) => b.closest('tr') === second)[0]
			.click();
		await expect.poll(() => open().length).toBe(2);

		const lineItems = buttons().filter((b) => b.closest('tr') === second)[1];
		lineItems.click();
		await expect.poll(() => open().length).toBe(2);
		expect(lineItems.getAttribute('aria-expanded')).toBe('true');
	});

	it('a table opened in a row keeps its hidden columns when closed and opened again', async () => {
		await show(nested);
		// The second order has three items: a table, where one item would show as an object.
		const lineItems = () =>
			[...bodyRows()[1].querySelectorAll<HTMLButtonElement>('.au-expand')][1];
		const innerHeadings = () =>
			[...table().querySelectorAll('tbody .au-table thead th')].map((th) =>
				th.textContent?.trim()
			);
		lineItems().click();
		await expect.poll(innerHeadings).toContain('Unit Price');
		const th = [...table().querySelectorAll('tbody .au-table thead th')].find(
			(t) => t.textContent?.trim() === 'Unit Price'
		)!;
		rightClick(th);
		await page
			.getByRole('menuitemcheckbox', { name: t('menu.hide'), exact: true })
			.click();
		await expect.poll(innerHeadings).not.toContain('Unit Price');

		lineItems().click();
		await expect.poll(innerHeadings).toEqual([]);
		lineItems().click();
		await expect.poll(innerHeadings).toContain('Total');
		expect(innerHeadings()).not.toContain('Unit Price');
	});

	it('a $ref opens what it points at in the full-width row below, not inside its cell', async () => {
		await show({
			defs: { money: { type: 'number', minimum: 0 } },
			fields: [
				{ name: 'total', schema: { $ref: '#/defs/money' } },
				{ name: 'tax', schema: { $ref: '#/defs/money' } },
				{ name: 'note', schema: { $ref: '#/defs/missing' } }
			]
		});
		const ref = [
			...table().querySelectorAll<HTMLButtonElement>('button.au-ref')
		];
		expect(ref.map((b) => b.textContent?.trim())).toEqual(['money', 'money']);
		ref[0].click();
		await expect
			.poll(() => table().querySelector('td[colspan]')?.textContent)
			.toMatch(/Minimum\s*0/);
		expect(ref[0].closest('.au-td')?.textContent?.trim()).toBe('money');
		expect(text()).toContain(t('value.refNotFound'));
	});

	it('what opens as one section and nothing else opens that section too, level after level', async () => {
		await show({
			defs: {
				pattern: {
					oneOf: [{ anyOf: [{ type: 'string' }, { type: 'number' }] }]
				}
			},
			fields: [
				{ name: 'include', schema: { $ref: '#/defs/pattern' } },
				{ name: 'exclude', schema: { $ref: '#/defs/pattern' } }
			]
		});
		const ref = document.querySelector<HTMLButtonElement>('button.au-ref')!;
		const fieldsTable = ref.closest('table')!;
		ref.click();
		const detail = () => fieldsTable.querySelector('td[colspan]');
		await expect.poll(() => detail()?.textContent).toMatch(/number/);
		const sections = [...detail()!.querySelectorAll('details.au-section')];
		expect(sections.map((s) => s.hasAttribute('open'))).toEqual([true, true]);
	});

	it('so does a $ref column, where references sit beside other fields', async () => {
		await show({
			defs: { money: { type: 'number', minimum: 0 } },
			fields: [
				{
					name: 'total',
					$ref: '#/defs/money',
					description: 'Gross'
				},
				{
					name: 'tax',
					$ref: '#/defs/money',
					description: 'VAT'
				},
				{ name: 'note', type: 'string' }
			]
		});
		const ref = table().querySelector<HTMLButtonElement>('button.au-ref')!;
		expect(ref.textContent?.trim()).toBe('money');
		ref.click();
		await expect
			.poll(() => table().querySelector('td[colspan]')?.textContent)
			.toMatch(/Minimum\s*0/);
	});
});

/** Reads the pager's range, as the pager words it. */
const range = () => text().match(/\d[\d,.]*–\d[\d,.]* of [\d,.]+/)?.[0];

/** Words a figure the way a summary line does, e.g. "Sum 90". */
const figure = (
	name:
		| 'count'
		| 'min'
		| 'median'
		| 'average'
		| 'max'
		| 'stdev'
		| 'p95'
		| 'sum',
	value: string
) => t('table.figure', { figure: t(`aggregate.${name}`), value });

/** Words a pager range the way the pager does, from numbers already formatted. */
const rangeOf = (first: string, last: string, total: string) =>
	t('table.range', { first, last, total });

/** Reads a column's cells on the page shown, as their text. */
const cells = (key: string) =>
	bodyRows().map((r) =>
		r.querySelector(`.au-td[data-key="${key}"]`)?.textContent?.trim()
	);

describe('paging', () => {
	it('the next page starts at its top, clicked from the bottom of the last', async () => {
		await show(large, auiOf('{ "$": { "pageSize": 100 } }'));
		const box = document.querySelector<HTMLElement>('.au-table-box')!;
		const first = () => bodyRows()[0].querySelector('.au-td')?.textContent;
		box.scrollTop = box.scrollHeight;
		// Taller than the window, so there is a bottom to be at.
		expect(box.scrollTop).toBeGreaterThan(0);
		const page1 = first();
		const next = page.getByRole('button', { name: t('table.nextPage') }).last();
		await next.click();
		await expect.poll(first).not.toBe(page1);
		expect(box.scrollTop).toBe(0);
	});
});

describe('hovering', () => {
	it('tints the cell under the pointer, over its color scale', async () => {
		await show(
			[
				{ name: 'a', n: 1 },
				{ name: 'b', n: 5 }
			],
			auiOf('{ "n": { "scale": "shade" } }')
		);
		const cell = bodyRows()[1].querySelector<HTMLElement>(
			'.au-td[data-key="n"]'
		)!;
		const before = getComputedStyle(cell).backgroundImage;
		await userEvent.hover(cell);
		const after = getComputedStyle(cell).backgroundImage;
		expect(after).not.toBe(before);
		// The scale's own image is still the bottom layer.
		expect(after.endsWith(before)).toBe(true);
		const other = bodyRows()[0].querySelector('.au-td[data-key="name"]')!;
		expect(getComputedStyle(other).backgroundImage).toBe('none');
	});
});

describe('sorting', () => {
	it('a heading cycles ascending, descending, unsorted', async () => {
		await show(orders);
		const states = [];
		for (let i = 0; i < 3; i++) {
			await userEvent.click(heading('Customer').querySelector('button')!);
			states.push(heading('Customer').getAttribute('aria-sort'));
		}
		expect(states).toEqual(['ascending', 'descending', null]);
	});

	it('opens sorted and filtered as the options say; the reader can turn either off', async () => {
		await show(
			orders,
			auiOf(
				'{ "$": { "sort": [{ "by": "items", "dir": "desc" }] }, "city": { "filter": { "except": ["Vienna"] } } }'
			)
		);
		expect(heading('Items').getAttribute('aria-sort')).toBe('descending');
		const items = cells('items').map(Number);
		expect(items).toEqual([...items].sort((a, b) => b - a));
		expect(cells('city')).toHaveLength(5);
		expect(cells('city')).not.toContain('Vienna');

		// Descending is the cycle's last step: one click turns the sort the options set off, and it stays off.
		await userEvent.click(heading('Items').querySelector('button')!);
		expect(heading('Items').getAttribute('aria-sort')).toBe(null);
		expect(cells('items').map(Number)).not.toEqual(items);
		await page
			.getByRole('button', {
				name: t('table.removeFilter', { column: 'City' })
			})
			.click();
		await expect.poll(() => cells('city')).toHaveLength(8);
	});

	const idsByCurrency = [
		{ id: 'a', amount: 900, currency: 'CZK' },
		{ id: 'b', amount: 20, currency: 'EUR' },
		{ id: 'c', amount: 30, currency: 'CZK' },
		{ id: 'd', amount: 50, currency: 'EUR' }
	];

	it('amounts in several currencies sort within each currency, and the heading says so', async () => {
		await show(idsByCurrency);
		const button = heading('Amount').querySelector('button')!;
		await userEvent.click(button);
		await userEvent.click(button);
		// By the number alone, descending would be a, d, c, b.
		const ids = bodyRows().map((r) =>
			r.querySelector('.au-td[data-key="id"]')?.textContent?.trim()
		);
		expect(ids).toEqual(['a', 'c', 'd', 'b']);
		expect(
			heading('Amount')
				.querySelector('.au-sorted-by-currency')
				?.getAttribute('aria-label')
		).toContain(t('table.sortedByCurrency'));
		expect(table().querySelectorAll('.au-sorted-by-currency')).toHaveLength(1);
	});

	it('a total that leaves values out names them on hover', async () => {
		await show(
			[
				{ id: 'a', price: 10 },
				{ id: 'b', price: 'about 20' },
				{ id: 'c', price: 5 },
				{ id: 'd', price: 'TBD' },
				{ id: 'e', price: 'about 20' }
			],
			auiOf(JSON.stringify({ price: { aggregate: 'sum' } }))
		);
		const total = table().querySelector<HTMLElement>(
			'tfoot td[data-key="price"]'
		)!;
		expect(total.dataset.tooltip).toBe(
			'3 values are left out: “about 20” and “TBD”.'
		);
	});

	it('a sum over amounts in several currencies gives one total per currency', async () => {
		await show(
			idsByCurrency,
			auiOf(JSON.stringify({ amount: { aggregate: 'sum' } }))
		);
		const total = table().querySelector<HTMLElement>(
			'tfoot td[data-key="amount"]'
		)!;
		expect(total.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'CZK 930.00 · €70.00'
		);
		expect(total.dataset.tooltip).toBe(t('table.mixedCurrenciesTotal'));
		// The report gives each currency's total too, as shown on the page.
		const [report] = reportOf(
			[
				{ amount: 900, currency: 'CZK' },
				{ amount: 50, currency: 'EUR' }
			],
			auiOf(JSON.stringify({ amount: { aggregate: 'sum' } })),
			{ locale: 'en-US', timeZone: 'UTC' }
		);
		expect(report.totals[0].value).toEqual({ CZK: 900, EUR: 50 });
		expect(report.totals[0].text.replace(/\s+/g, ' ')).toBe(
			'CZK 900.00 · €50.00'
		);
	});

	it('the summary of every column sums each currency up in a row of its own', async () => {
		// Enough items for the toolbar, whose … menu summarizes.
		await show(
			twelveOrders.map((o, i) => ({
				...o,
				currency: i % 2 ? 'EUR' : 'CZK'
			}))
		);
		await fromMore(t('table.summarizeColumns'));
		const means = () =>
			Object.fromEntries(
				bodyRows().map((r) => [
					r.querySelector('.au-td[data-key="column"]')?.textContent?.trim(),
					r
						.querySelector('.au-td[data-key="mean"]')
						?.textContent?.replace(/\s+/g, ' ')
						.trim()
				])
			);
		const inCurrency = (currency: string) =>
			t('table.inCurrency', { measure: 'Amount', currency });
		// CZK: 10, 30, … 110; EUR: 20, 40, … 120.
		await expect.poll(means).toMatchObject({
			[inCurrency('CZK')]: 'CZK 60.00',
			[inCurrency('EUR')]: '€70.00'
		});
	});

	/** Holds rows that tie by city, for a second column to order. */
	const TIED = [
		{ id: 'a', city: 'Brno', amount: 30 },
		{ id: 'b', city: 'Praha', amount: 10 },
		{ id: 'c', city: 'Brno', amount: 10 },
		{ id: 'd', city: 'Praha', amount: 20 },
		{ id: 'e', city: 'Brno', amount: 20 }
	];
	const ids = () =>
		bodyRows().map((r) =>
			r.querySelector('.au-td[data-key="id"]')?.textContent?.trim()
		);
	const places = () =>
		[...table().querySelectorAll('.au-sort-place')].map((p) => p.textContent);

	it('a sort listing several columns in the options sorts by each in turn', async () => {
		await show(
			TIED,
			parseAui(
				'{ "$": { "sort": [{ "by": "city" }, { "by": "amount", "dir": "desc" }] } }'
			).auiOptions
		);
		expect(ids()).toEqual(['a', 'e', 'c', 'd', 'b']);
		expect(places()).toEqual(['1', '2']);
	});

	it('Shift+click orders the ties by another column: ascending, descending, then out', async () => {
		await show(TIED);
		const amount = heading('Amount').querySelector('button')!;
		await userEvent.click(heading('City').querySelector('button')!);
		await userEvent.click(amount, { modifiers: ['Shift'] });
		expect(ids()).toEqual(['c', 'e', 'a', 'b', 'd']);
		expect(places()).toEqual(['1', '2']);
		// The leading column alone tells assistive technology how the table is sorted.
		expect(heading('City').getAttribute('aria-sort')).toBe('ascending');
		expect(heading('Amount').getAttribute('aria-sort')).toBe(null);

		await userEvent.click(amount, { modifiers: ['Shift'] });
		expect(ids()).toEqual(['a', 'e', 'c', 'd', 'b']);
		await userEvent.click(amount, { modifiers: ['Shift'] });
		expect(places()).toEqual([]);
		expect(ids()).toEqual(['a', 'c', 'e', 'b', 'd']);

		// A plain click sorts by that column alone.
		await userEvent.click(amount, { modifiers: ['Shift'] });
		await userEvent.click(heading('ID').querySelector('button')!);
		expect(places()).toEqual([]);
		expect(ids()).toEqual(['a', 'b', 'c', 'd', 'e']);
	});

	it('a column’s menu adds it to the sort while another column leads', async () => {
		await show(orders);
		expect(await openMenu('Items')).not.toContain('  Then by this column');
		await closeMenu();
		await userEvent.click(heading('City').querySelector('button')!);
		expect(await openMenu('Items')).toContain('  Then by this column');
		await page.getByText(t('menu.sortThenBy')).click();
		await expect
			.poll(() => heading('Items').querySelector('.au-sort-place')?.textContent)
			.toBe('2');
	});
});

describe('selecting rows', () => {
	it('clicks and shift-clicks select; Ctrl+A all; Escape clears, then leaves', async () => {
		await show(orders);
		await fromMore(t('table.selectItems'));
		await userEvent.click(bodyRows()[0]);
		await userEvent.click(bodyRows()[3], { modifiers: ['Shift'] });
		expect(selectedCount()).toBe(4);
		// …without the text on the way selected too, which the browser would offer to copy.
		expect(document.getSelection()?.isCollapsed).toBe(true);
		await userEvent.click(bodyRows()[5]);
		expect(selectedCount()).toBe(5);
		await userEvent.keyboard('{Control>}a{/Control}');
		expect(selectedCount()).toBe(bodyRows().length);
		await userEvent.keyboard('{Escape}');
		expect(selectedCount()).toBe(0);
		await userEvent.keyboard('{Escape}');
		expect(table().querySelectorAll('tbody input[type=checkbox]')).toHaveLength(
			0
		);
	});

	describe('a block of cells', () => {
		const data = twelveOrders;
		const cell = (row: number, key: string) =>
			bodyRows()[row].querySelector<HTMLElement>(`.au-td[data-key="${key}"]`)!;
		/** Presses Ctrl+C and gives the text it copied. */
		const copiedOnCtrlC = async () => (await copiesOnCtrlC()).text;
		/** Presses Ctrl+C and gives what it copied: text, and HTML beside it. */
		const copiesOnCtrlC = async () => {
			const copies = watchCopies();
			await userEvent.keyboard('{Control>}c{/Control}');
			await expect.poll(() => copies.copies.length).toBe(1);
			copies.restore();
			return copies.copies[0];
		};

		const at = (el: Element, type: string) =>
			el.dispatchEvent(
				new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })
			);
		/** Counts the cells in the block: picked rows' cells in picked columns. */
		const blockCells = () =>
			table().querySelectorAll('.au-selected > .au-picked-column').length;

		it('without selecting items, a drag that leaves its cell picks a block; Ctrl+C copies it, Escape lets go', async () => {
			await show(data);
			// The press lets the text in the cell be selected, as anywhere else.
			expect(at(cell(1, 'city'), 'mousedown')).toBe(true);
			at(cell(1, 'city'), 'mouseover');
			expect(blockCells()).toBe(0);
			at(cell(2, 'status'), 'mouseover');
			await expect
				.poll(() => table().classList.contains('au-picking-cells'))
				.toBe(true);
			at(cell(2, 'status'), 'mouseup');
			await expect.poll(blockCells).toBe(4);
			expect(table().classList).not.toContain('au-picking-cells');
			// No checkbox column comes in under the pointer.
			expect(
				table().querySelectorAll('tbody input[type=checkbox]')
			).toHaveLength(0);
			table().focus();
			expect(await copiedOnCtrlC()).toBe(
				'City\tStatus\nPraha\tshipped\nWien\topen\n'
			);
			await userEvent.keyboard('{Escape}');
			await expect.poll(blockCells).toBe(0);
		});

		it('without selecting items, a click after a drag lets go of the block, and no row stays marked', async () => {
			await show(data);
			table().focus();
			at(cell(1, 'city'), 'mousedown');
			at(cell(3, 'status'), 'mouseover');
			at(cell(3, 'status'), 'mouseup');
			await expect.poll(blockCells).toBe(6);
			// The release's own click picks nothing more; a click of its own lets go.
			at(cell(3, 'status'), 'click');
			await new Promise((r) => setTimeout(r));
			await userEvent.click(cell(0, 'city'));
			await expect.poll(blockCells).toBe(0);
			expect(table().querySelectorAll('tbody .au-active')).toHaveLength(0);
		});

		it('a drag from one cell to another picks the rows and columns between them', async () => {
			await show(data);
			await fromMore(t('table.selectItems'));
			at(cell(1, 'city'), 'mousedown');
			at(cell(2, 'status'), 'mouseover');
			at(cell(3, 'amount'), 'mouseover');
			at(cell(3, 'amount'), 'mouseup');
			await expect.poll(selectedCount).toBe(3);
			expect(await copiedOnCtrlC()).toBe(
				'City\tStatus\tAmount\nPraha\tshipped\t20\nWien\topen\t30\nBrno\tshipped\t40\n'
			);

			// Along one row, the click its release makes lands on that row: it picks nothing more.
			at(cell(6, 'city'), 'mousedown');
			at(cell(6, 'status'), 'mouseover');
			at(cell(6, 'status'), 'mouseup');
			at(cell(6, 'status'), 'click');
			await expect.poll(selectedCount).toBe(1);
			expect(bodyRows()[6].classList).toContain('au-selected');
		});

		it('Ctrl+C puts an HTML table of the cells as shown beside the TSV; Ctrl+Shift+C asks for a format', async () => {
			await show([
				{ city: 'Brno', price: { amount: 1830.91, currency: 'EUR' } },
				{ city: 'Wien', price: { amount: 2, currency: 'EUR' } }
			]);
			table().focus();
			at(cell(0, 'city'), 'mousedown');
			at(cell(1, 'price'), 'mouseover');
			at(cell(1, 'price'), 'mouseup');
			await expect.poll(blockCells).toBe(4);
			const { text, html } = await copiesOnCtrlC();
			// The TSV keeps the data's values, an object as JSON; the HTML, what the cells show.
			expect(text.split('\n')[1]).toMatch(/^Brno\t\{/);
			const pasted = new DOMParser().parseFromString(html!, 'text/html');
			expect(
				[...pasted.querySelectorAll('tr')].map((r) =>
					[...r.cells].map((c) => c.textContent)
				)
			).toEqual([
				['City', 'Price'],
				['Brno', cell(0, 'price').textContent?.trim()],
				['Wien', cell(1, 'price').textContent?.trim()]
			]);
			expect(cell(0, 'price').textContent).toContain('1,830.91');
			// A spreadsheet takes the amount under the text: a number it sums.
			const amount = pasted.querySelector('tbody td:nth-child(2)');
			expect(amount?.getAttribute('x:num')).toBe('1830.91');
			// …shown there as here: two decimals, grouped, the currency around it.
			expect(
				JSON.parse(amount?.getAttribute('data-sheets-numberformat') ?? '{}')[2]
			).toMatch(/^.*#,##0\.00.*$/);
			expect(amount?.getAttribute('style')).toContain('mso-number-format:"');

			const copies = watchCopies();
			await userEvent.keyboard('{Control>}{Shift>}c{/Shift}{/Control}');
			// Its formats are numbered after the table, which has Ctrl+C: 3 picks Markdown.
			const markdown = page.getByRole('menuitem', { name: 'Markdown' });
			await expect.element(markdown).toHaveAttribute('aria-keyshortcuts', '3');
			expect(
				markdown.element().querySelector('kbd.key-cap')?.textContent?.trim()
			).toBe('3');
			await userEvent.keyboard('3');
			await expect.element(markdown).not.toBeInTheDocument();
			await expect
				.poll(copies.lastText)
				.toBe(
					`| City | Price |\n| --- | ---: |\n| Brno | ${cell(0, 'price').textContent?.trim()} |\n| Wien | ${cell(1, 'price').textContent?.trim()} |\n`
				);
			copies.restore();
		});

		it('under the table, says what the picked cells sum up to; letting go of them ends it', async () => {
			await show(data);
			const figures = () =>
				document
					.querySelector('.pick-figures')
					?.textContent?.replace(/\s+/g, ' ')
					.trim();
			expect(figures()).toBeUndefined();
			at(cell(1, 'city'), 'mousedown');
			at(cell(3, 'amount'), 'mouseover');
			at(cell(3, 'amount'), 'mouseup');
			// Three rows by city, status and amount; the one column of amounts gives the figures.
			await expect
				.poll(figures)
				.toBe(
					[
						t('table.pickedCells', { count: 9, n: '9' }),
						figure('sum', '90'),
						figure('average', '30'),
						figure('min', '20'),
						figure('max', '40')
					].join(' · ')
				);
			table().focus();
			await userEvent.keyboard('{Escape}');
			await expect.poll(figures).toBeUndefined();
		});

		it('a click starts the keyboard’s cell; Shift with the arrows grows the block', async () => {
			await show(data);
			await fromMore(t('table.selectItems'));
			await userEvent.click(cell(1, 'city'));
			expect(cell(1, 'city').classList).toContain('au-active-cell');
			await userEvent.keyboard(
				'{Shift>}{ArrowRight}{ArrowRight}{ArrowDown}{/Shift}'
			);
			expect(cell(2, 'amount').classList).toContain('au-active-cell');
			expect(await copiedOnCtrlC()).toBe(
				'City\tStatus\tAmount\nPraha\tshipped\t20\nWien\topen\t30\n'
			);
			// Without Shift the cell moves and the picks stay.
			await userEvent.keyboard('{ArrowLeft}');
			expect(cell(2, 'status').classList).toContain('au-active-cell');
			expect(table().querySelectorAll('th.au-picked-column')).toHaveLength(3);
		});
	});

	it('Shift on a row’s checkbox picks the run, its own box ticked with the rest', async () => {
		await show(orders);
		await fromMore(t('table.selectItems'));
		const box = (i: number) =>
			bodyRows()[i].querySelector<HTMLInputElement>('input[type=checkbox]')!;
		await userEvent.click(box(0));
		await userEvent.click(box(3), { modifiers: ['Shift'] });
		expect(selectedCount()).toBe(4);
		expect([0, 1, 2, 3].map((i) => box(i).checked)).toEqual([
			true,
			true,
			true,
			true
		]);
	});

	it('arrows move the active row, Space ticks it, Shift+arrow extends; the table is the grid that has focus, and names the row the arrows reached', async () => {
		await show(orders);
		await fromMore(t('table.selectItems'));
		await expect.poll(() => document.activeElement).toBe(table());
		expect(table().getAttribute('role')).toBe('grid');
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		const active = () =>
			bodyRows().findIndex((r) => r.classList.contains('au-active'));
		expect(active()).toBe(1);
		expect(
			document.getElementById(table().getAttribute('aria-activedescendant')!)
		).toBe(bodyRows()[1]);
		await userEvent.keyboard(' ');
		expect(selectedCount()).toBe(1);
		await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
		expect(selectedCount()).toBe(2);
		expect(active()).toBe(2);
	});

	it('Copy → Items as… copies every matching item in the format picked: a Markdown table of them all', async () => {
		await show(twelveOrders);
		const copies = watchCopies();
		rightClick(bodyRows()[0].querySelector('.au-td[data-key="city"]')!);
		await page
			.getByRole('menuitemradio', { name: t('menu.copyItemsAs') })
			.click();
		await page.getByRole('menuitem', { name: 'Markdown' }).click();
		await expect.poll(() => copies.copies.length).toBe(1);
		const lines = copies.copies[0].text.trim().split('\n');
		// A heading line, the line under it, and one line per item.
		expect(lines).toHaveLength(2 + twelveOrders.length);
		expect(lines[0]).toContain('City');
		expect(lines.at(-1)).toContain('Wien');
	});

	it('a heading’s checkbox picks its column: copying takes the picked rows’ cells in it, with headings', async () => {
		const data = twelveOrders;
		await show(data);
		const copies = watchCopies();
		const copied = async () => {
			await page.getByRole('button', { name: t('table.copyAsButton') }).click();
			await page.getByRole('menuitem', { name: 'CSV' }).click();
			await expect.poll(() => copies.copies.length).toBe(1);
			return copies.copies.pop()!.text;
		};
		const pick = (column: string, shift = false) =>
			userEvent.click(
				page.getByRole('checkbox', { name: t('table.pickColumn', { column }) }),
				{
					modifiers: shift ? ['Shift'] : []
				}
			);
		await fromMore(t('table.selectItems'));

		// Columns alone: every row, in those columns, the cells washed.
		await pick('City');
		await pick('Amount');
		expect(await copied()).toBe(
			['City,Amount', ...data.map((r) => `${r.city},${r.amount}`), ''].join(
				'\r\n'
			)
		);
		expect(table().querySelectorAll('.au-td.au-picked-column')).toHaveLength(
			24
		);
		await expect.element(page.getByText('· 2 columns')).toBeVisible();

		// Shift picks the run from the last column clicked, in place of what was picked.
		await pick('City');
		await pick('Status', true);
		// The box Shift reached shows as picked too, not flipped back by its own click.
		await expect
			.element(
				page.getByRole('checkbox', {
					name: t('table.pickColumn', { column: 'Status' })
				})
			)
			.toBeChecked();
		await userEvent.click(bodyRows()[1]);
		await userEvent.keyboard('{Control>}c{/Control}');
		await expect.poll(copies.lastText).toBe('City\tStatus\nPraha\tshipped\n');

		await userEvent.keyboard('{Escape}');
		expect(table().querySelectorAll('.au-picked-column')).toHaveLength(0);
		copies.restore();
	});
});

describe('paging', () => {
	it('pages, picks a page size, and while selecting jumps the active row', async () => {
		await show(large);
		expect(range()).toBe(rangeOf('1', '25', '2,000'));
		await page
			.getByRole('button', { name: t('table.nextPage') })
			.first()
			.click();
		expect(range()).toBe(rangeOf('26', '50', '2,000'));
		await page
			.getByRole('button', { name: t('table.previousPage') })
			.first()
			.click();
		expect(range()).toBe(rangeOf('1', '25', '2,000'));
		await page
			.getByRole('combobox', { name: t('common.itemsPerPage') })
			.first()
			.selectOptions('100');
		expect(range()).toBe(rangeOf('1', '100', '2,000'));

		await fromMore(t('table.selectItems'));
		const down = page
			.getByRole('button', { name: t('table.nextPage') })
			.first();
		await expect.element(down).toHaveTextContent('PgDn');
		// As the key: to the page's last row, then a page on.
		await down.click();
		expect(range()).toBe(rangeOf('1', '100', '2,000'));
		await down.click();
		expect(range()).toBe(rangeOf('101', '200', '2,000'));
		expect(table().querySelectorAll('tbody tr.au-active')).toHaveLength(1);
	});

	it('counts in the locale picked, not the browser’s', async () => {
		await show(large, {}, { locale: 'de-DE', timeZone: 'UTC' });
		expect(range()).toBe(rangeOf('1', '25', '2.000'));
	});
});

describe('filters', () => {
	it('limits on cents are typed as the cells show them, in the file’s column and a formula’s', async () => {
		await show(
			[1999, 500, 2500, 12000].map((total_cents, id) => ({
				id,
				total_cents,
				currency: 'EUR'
			})),
			auiOf(JSON.stringify({ $: { compute: { half: 'total_cents / 2' } } }))
		);
		for (const [column, limit, kept] of [
			['Total Cents', '20', 2],
			['half', '10', 2]
		] as const) {
			await page
				.getByRole('button', { name: t('filter.title', { column }) })
				.click();
			const least = page
				.getByRole('dialog')
				.getByRole('textbox', { name: t('filter.atLeast') });
			await least.fill(limit);
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => bodyRows().length).toBe(kept);
			await expect
				.element(page.getByText(new RegExp(`≥ ${limit}`)))
				.toBeVisible();
			await page
				.getByRole('button', { name: t('table.removeFilter', { column }) })
				.click();
		}
	});

	it('dates among "unpaid" have a from–to above the checklist, and a latest one', async () => {
		await show(
			['2024-01-05', 'unpaid', 'unpaid', '2024-02-05', 'unpaid'].map(
				(paid_on, id) => ({ id, paid_on })
			)
		);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Paid on' }) })
			.click();
		const menu = page.getByRole('dialog');
		await expect.element(menu.getByRole('searchbox')).toHaveFocus();
		await expect
			.element(menu.getByRole('checkbox', { name: /^unpaid/ }))
			.toBeVisible();
		await menu.getByLabelText(t('common.from')).fill('2024-02-01');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBe(1);
		const lines = await openMenu('Paid on');
		expect(lines.join('\n')).toContain('Latest');
	});

	it('a checklist drops rows; its chip names what’s kept and removes it', async () => {
		await show(orders);
		const before = bodyRows().length;
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Status' }) })
			.click();
		const boxes = page.getByRole('dialog').getByRole('checkbox');
		await boxes.nth(1).click();
		// The table takes the filter when the menu closes, once for every box ticked.
		expect(bodyRows()).toHaveLength(before);
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBeLessThan(before);
		const chip = page.getByRole('button', { name: /^Status:/ });
		await expect.element(chip).toBeVisible();
		await page
			.getByRole('button', {
				name: t('table.removeFilter', { column: 'Status' })
			})
			.click();
		expect(bodyRows()).toHaveLength(before);
		await expect.element(chip).not.toBeInTheDocument();
	});

	it('a long filter’s chip wraps inside the table’s width', async () => {
		const long = Array(12).fill('handle with care').join(' ');
		const { auiOptions } = parseAui(
			JSON.stringify({ customer: { filter: { contains: [long] } } }),
			'en'
		);
		await show(orders, auiOptions);
		await page.viewport(420, 800);
		const chip = page.getByRole('button', { name: /^Customer:/ });
		await expect.element(chip).toBeVisible();
		const box = chip.element().closest('.chip')!.getBoundingClientRect();
		const room = table().parentElement!.getBoundingClientRect();
		expect(box.right).toBeLessThanOrEqual(room.right + 1);
		expect(box.height).toBeGreaterThan(40);
		await page.viewport(1400, 1000);
	});

	it('only keeps one value; a click outside applies it, Esc leaves the table as it was', async () => {
		await show(orders);
		const before = bodyRows().length;
		const status = () =>
			bodyRows().map(
				(r) => r.querySelector('.au-td[data-key="status"]')?.textContent
			);
		const shown = status()[0]!.trim();
		const onlyShown = async () => {
			await page
				.getByRole('button', { name: t('filter.title', { column: 'Status' }) })
				.click();
			await page
				.getByRole('button', { name: t('filter.onlyValue', { value: shown }) })
				.click();
		};
		await onlyShown();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
		expect(bodyRows()).toHaveLength(before);

		await onlyShown();
		await userEvent.click(document.body, { position: { x: 5, y: 995 } });
		await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
		await expect
			.poll(() => new Set(status().map((s) => s?.trim())))
			.toEqual(new Set([shown]));
	});

	it('empty only tells no field, null and "" apart; not empty keeps the rest', async () => {
		// 80 customers: 9 without a phone field, 9 with null, 8 with "".
		await show(customers);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Phone' }) })
			.click();
		const dialog = page.getByRole('dialog');
		await dialog
			.getByRole('checkbox', { name: new RegExp(`^${t('filter.emptyOnly')}`) })
			.click();
		await userEvent.keyboard('{Enter}');
		await expect.poll(range).toBe(rangeOf('1', '25', '26'));
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Phone' }) })
			.click();
		// The kinds show once the filter is on, each with its count.
		await dialog
			.getByRole('checkbox', { name: new RegExp(`^${t('common.missing')}`) })
			.click();
		await page
			.elementLocator(
				document.querySelector(
					`[role=dialog] [data-tooltip="${t('filter.emptyStringTitle')}"] input`
				)!
			)
			.click();
		// The last kind left can't be unticked: that would keep nothing.
		await expect
			.element(dialog.getByRole('checkbox', { name: /^null/ }))
			.toBeDisabled();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBe(9);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Phone' }) })
			.click();
		await dialog
			.getByRole('checkbox', {
				name: new RegExp(`^${t('filter.notEmptyOnly')}`)
			})
			.click();
		await userEvent.keyboard('{Enter}');
		await expect.poll(range).toBe(rangeOf('1', '25', '54'));
		await expect
			.element(
				page.getByRole('button', {
					name: t('table.filterChip', {
						column: 'Phone',
						filter: t('filter.notEmpty')
					})
				})
			)
			.toBeVisible();
	});

	it('a number column offers empty only, and an option opens the table with it', async () => {
		const rows = Array.from({ length: 30 }, (_, i) => ({
			id: i,
			amount: i % 3 ? i * 10 : null
		}));
		await show(rows);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Amount' }) })
			.click();
		await page
			.getByRole('dialog')
			.getByRole('checkbox', { name: new RegExp(`^${t('filter.emptyOnly')}`) })
			.click();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBe(10);
		document.body.replaceChildren();
		await show(rows, auiOf('{ "amount": { "filter": "notEmpty" } }'));
		await expect.poll(() => bodyRows().length).toBe(20);
	});
});

describe('the date filter', () => {
	const dialog = () => page.getByRole('dialog');
	const field = (name: string) => dialog().getByRole('textbox', { name });

	it('reads days in the locale’s order, says what it read, Up steps a day', async () => {
		// A day typed without its year is this year's: the clock stands in 2026.
		vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
		onTestFinished(() => void vi.useRealTimers());
		// Slovak dates: day first, whatever language the browser runs in.
		await show(large, {}, { locale: 'sk-SK', timeZone: 'UTC' });
		await page
			.getByRole('button', {
				name: t('filter.title', { column: 'Created At' })
			})
			.click();
		await field(t('common.from')).fill('31.2.2026');
		await expect
			.poll(() => document.querySelector('.au-filter')?.textContent)
			.toContain(t('filter.notADate'));
		await field(t('common.from')).fill('1. 3. 2026');
		// No year: this one.
		await field(t('common.to')).fill('30.3.');
		await userEvent.keyboard('{ArrowUp}');
		await expect.element(field(t('common.to'))).toHaveValue('31. 3. 2026');
		await userEvent.keyboard('{Enter}');
		await expect.poll(range).toBe(rangeOf('1', '25', '207'));
	});

	it('the number range reads numbers in the locale picked', async () => {
		const rows = [1, 1.5, 2, 2.5].map((amount, id) => ({ id, amount }));
		// Slovak writes 1,5 where English writes 1.5, whatever language the browser runs in.
		await show(rows, {}, { locale: 'sk-SK', timeZone: 'UTC' });
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Amount' }) })
			.click();
		await expect
			.element(field(t('filter.atLeast')))
			.toHaveAttribute('placeholder', '≥ 1');
		await expect
			.element(field(t('filter.atMost')))
			.toHaveAttribute('placeholder', '≤ 2,5');
		await field(t('filter.atLeast')).fill('1,5');
		await field(t('filter.atMost')).fill('2.');
		await expect
			.element(field(t('filter.atMost')))
			.toHaveAttribute('aria-invalid', 'true');
		await field(t('filter.atMost')).fill('2');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBe(2);
	});

	it('the number range of a column under a multiplier takes numbers as its cells show them', async () => {
		const rows = [1234, 1, 10].map((load, id) => ({ id, load }));
		await show(rows, { load: { multiplier: 10_000 } }, { locale: 'en-US' });
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Load' }) })
			.click();
		await expect
			.element(field(t('filter.atMost')))
			.toHaveAttribute('placeholder', '≤ 12340000');
		await field(t('filter.atLeast')).fill('100000');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => bodyRows().length).toBe(2);
		await expect.poll(() => document.body.textContent).toContain('≥ 100,000');
	});

	/** Drags across the filter's bars from one share of their width to another. */
	function drag(from: number, to: number) {
		const bars = document.querySelector<HTMLElement>('.au-filter .range-bars')!;
		const r = bars.getBoundingClientRect();
		const at = (type: string, share: number) =>
			bars.dispatchEvent(
				new PointerEvent(type, {
					bubbles: true,
					pointerId: 1,
					clientX: r.left + r.width * share,
					clientY: r.top + r.height / 2
				})
			);
		at('pointerdown', from);
		at('pointermove', to);
		at('pointerup', to);
	}
	const lit = () =>
		document.querySelectorAll('.au-filter .range-bars .in').length;

	it('a span of days dragged keeps the bars dragged, no more', async () => {
		// Far from UTC: a day there starts at no round hour in UTC.
		await show(large, {}, { locale: 'en-US', timeZone: 'Pacific/Auckland' });
		await page
			.getByRole('button', {
				name: t('filter.title', { column: 'Created At' })
			})
			.click();
		const n = document.querySelectorAll('.au-filter .range-bars .bar').length;
		// The second bar to the fourth.
		drag(1.5 / n, 3.5 / n);
		await expect.poll(lit).toBe(3);
		await expect.element(field(t('common.from'))).not.toHaveValue('');
	});

	it('a drag across the bars fills in the span', async () => {
		await show(large);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Items' }) })
			.click();
		// Items run 1 to 9, a bar each: the first three bars are 1 to 3.
		drag(0.05, 0.3);
		await expect.poll(lit).toBe(3);
		await expect.element(field(t('filter.atLeast'))).toHaveValue('1');
		await expect.element(field(t('filter.atMost'))).toHaveValue('3');
		await userEvent.keyboard('{Escape}');
		expect(range()).toBe(rangeOf('1', '25', '2,000'));
	});
});

describe('value distribution', () => {
	const distribution = (key: string, part: string) => [
		...document.querySelectorAll<HTMLButtonElement>(
			`th[data-key="${key}"] .au-value-distribution ${part}`
		)
	];
	const labels = (key: string) =>
		distribution(key, '.segment').map((s) => s.getAttribute('aria-label'));

	it('values shown as chips keep their chip’s color beside an empty cell', async () => {
		const types = ['md', 'json', 'yaml', ''];
		await show(
			Array.from({ length: 24 }, (_, i) => ({
				path: `file-${i}`,
				type: types[i % 4]
			}))
		);
		const chipHue = (text: string) =>
			[...document.querySelectorAll<HTMLElement>('.au-td .au-chip')]
				.find((c) => c.textContent?.trim() === text)
				?.style.getPropertyValue('--h');
		const segment = (value: string) =>
			distribution('type', '.segment').find((s) =>
				s.getAttribute('aria-label')?.startsWith(`${value} ·`)
			)?.style.backgroundColor;
		for (const t of ['md', 'json', 'yaml'])
			expect(segment(t)).toBe(`oklch(0.6 0.14 ${chipHue(t)})`);
		expect(segment(t('common.empty'))).toBe('var(--color-muted)');
	});

	it('its “Other” segment names the values it holds, most common first, as a pie’s does', async () => {
		const cities = Array.from({ length: 14 }, (_, i) => `City ${i}`);
		await show(
			cities.flatMap((city, i) =>
				Array.from({ length: 20 - i }, (_, j) => ({ id: `${i}-${j}`, city }))
			)
		);
		const other = labels('city').at(-1);
		expect(other).toContain(t('group.other', { count: 7 }));
		expect(other).toContain(
			t('group.otherHolds', {
				names: listOf(cities.slice(7, 12), 'unit'),
				count: 2,
				n: '2'
			})
		);
	});

	it('a small table has none: you read its rows', async () => {
		await show(orders);
		expect(document.querySelector('.au-value-distribution')).toBeNull();
	});

	it('a table past the rows a guess reads has none, unless "valueDistribution": true asks', async () => {
		const many = Array.from({ length: sampleSize() + 1 }, (_, i) => ({
			score: i % 7
		}));
		await show(many);
		expect(document.querySelector('.au-value-distribution')).toBeNull();
		await show(many, { $: { valueDistribution: true } });
		expect(document.querySelector('.au-value-distribution')).not.toBeNull();
	});

	it('the limit follows the reader’s setting', async () => {
		setSampleSize(19);
		onTestFinished(() => setSampleSize(DEFAULT_SAMPLE_SIZE));
		await show(Array.from({ length: 20 }, (_, i) => ({ score: i % 7 })));
		expect(document.querySelector('.au-value-distribution')).toBeNull();
		setSampleSize(20);
		await expect
			.poll(() => document.querySelector('.au-value-distribution'))
			.not.toBeNull();
	});

	it('a table with "valueDistribution": false has none, however many items', async () => {
		const scores = Array.from({ length: 20 }, (_, i) => ({ score: i + 1 }));
		await show(scores, { $: { valueDistribution: false } });
		expect(document.querySelector('.au-value-distribution')).toBeNull();
	});

	describe('the … menu’s line', () => {
		const scores = Array.from({ length: 20 }, (_, i) => ({
			id: `s-${i}`,
			score: i % 7
		}));
		const charts = () => document.querySelector('.au-value-distribution');
		const option = (value: boolean | undefined) => ({
			pattern: '$',
			option: 'valueDistribution',
			value
		});

		it('turns the charts off for this table and on again', async () => {
			const edits = await showReporting(scores);
			await fromMore(t('table.headingCharts'));
			await expect.poll(charts).toBeNull();
			await expect.poll(edits).toEqual([option(false)]);
			await fromMore(t('table.headingCharts'));
			await expect.poll(charts).not.toBeNull();
			await expect.poll(edits).toEqual([]);
		});

		it('takes the file’s own option off, and gives it back', async () => {
			const edits = await showReporting(
				scores,
				'{"$": {"valueDistribution": false}}'
			);
			await fromMore(t('table.headingCharts'));
			await expect.poll(charts).not.toBeNull();
			await expect.poll(edits).toEqual([option(undefined)]);
			await fromMore(t('table.headingCharts'));
			await expect.poll(charts).toBeNull();
			await expect.poll(edits).toEqual([]);
		});

		it('turns them on past the rows a guess reads', async () => {
			setSampleSize(19);
			onTestFinished(() => setSampleSize(DEFAULT_SAMPLE_SIZE));
			const edits = await showReporting(scores);
			expect(charts()).toBeNull();
			await fromMore(t('table.headingCharts'));
			await expect.poll(charts).not.toBeNull();
			await expect.poll(edits).toEqual([option(true)]);
		});

		it.each([
			['with too few items', scores.slice(0, 19)],
			[
				'of columns that have no chart',
				scores.map(({ id }) => ({ id, of: `${id}!` }))
			]
		])('is not in the menu of a table %s', async (_, rows) => {
			await showReporting(rows);
			document
				.querySelector<HTMLElement>('.au-table-toolbar button.more')!
				.click();
			await expect.element(page.getByRole('menu')).toBeVisible();
			expect(menuLines().join()).not.toContain(t('table.headingCharts'));
			await closeMenu();
		});
	});

	// What the figures say, for numbers and dates, is value-distribution.spec.ts's: here, that a bar shows them.
	it('a column of numbers says how they spread on hover; dates their median', async () => {
		await show(
			Array.from({ length: 20 }, (_, i) => ({
				score: i + 1,
				day: `2026-01-${String(i + 1).padStart(2, '0')}`
			}))
		);
		const tip = distribution('score', '.bin')[0].dataset.tooltip!;
		const [bar, count] = tip.split('\n');
		expect(bar).toBe(
			t('table.distributionBin', { from: '0', to: '4', n: '4' })
		);
		expect(count).toBe(figure('count', '20'));
		const dates = distribution('day', '.bin')[0].dataset.tooltip!.split('\n');
		expect(dates[2]).toMatch(/^Earliest .+ · Median .+ · Latest .+$/);
	});

	it('a click keeps one value, the others faint and counted; again clears it', async () => {
		await show(large);
		expect(distribution('id', '*')).toHaveLength(0);
		expect(distribution('items', '.bin').length).toBeGreaterThan(1);
		// Euros, crowns and dollars: no bars that would set them side by side.
		expect(distribution('amount', '*')).toHaveLength(0);
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Amount' }) })
			.click();
		expect(document.querySelector('.au-filter .range-bars')).toBeNull();
		await userEvent.keyboard('{Escape}');
		// Each status in its chip's color, not a palette slot.
		const color = (value: string) =>
			distribution('status', '.segment').find((s) =>
				s.getAttribute('aria-label')?.startsWith(`${value} ·`)
			)?.style.backgroundColor;
		expect(color('cancelled')).toBe('var(--color-bad)');
		expect(color('pending')).toBe('var(--color-warn)');
		const first = labels('status')[0]!;
		const value = first.split(' · ')[0];
		distribution('status', '.segment')[0].click();
		await expect.poll(range).toBe(rangeOf('1', '25', first.split(' · ')[1]));
		expect(
			labels('status').filter((l) => !l?.endsWith('filtered out'))
		).toEqual([first]);
		expect(page.getByRole('button', { name: `Status: ${value}` })).toBeTruthy();
		// Down to a few rows, each order its own number: still identifiers, still no value distribution.
		const city = labels('city')[0]!;
		distribution('city', '.segment')[0].click();
		await expect.poll(range).toMatch(` of ${city.split(' · ')[1]}`);
		expect(distribution('id', '*')).toHaveLength(0);
		expect(distribution('orderNumber', '*')).toHaveLength(0);
		distribution('city', '.segment')[0].click();
		distribution('status', '.segment')[0].click();
		await expect.poll(range).toBe(rangeOf('1', '25', '2,000'));
	});

	it('a bar of whole numbers keeps its one value', async () => {
		await show(large);
		const bar = distribution('items', '.bin')[0];
		const [value, n] = bar.getAttribute('aria-label')!.split(' · ');
		bar.click();
		await expect.poll(range).toBe(rangeOf('1', '25', n));
		expect(new Set(cells('items'))).toEqual(new Set([value]));
	});
});

describe('the summary of every column', () => {
	it('shows a row per column in the rows’ place: counts as numbers, figures as shown in each column', async () => {
		await show(
			Array.from({ length: 12 }, (_, i) => ({
				city: ['Brno', 'Praha', 'Wien'][i % 3],
				amount: (i + 1) * 10,
				note: i % 4 ? 'ok' : null
			}))
		);
		await fromMore(t('table.summarizeColumns'));
		await expect
			.element(
				page.getByText(
					t('table.summaryOf', {
						columns: '3',
						columnCount: 3,
						rows: '12',
						rowCount: 12
					})
				)
			)
			.toBeVisible();
		const row = (name: string) => {
			const tr = bodyRows().find(
				(r) =>
					r.querySelector('.au-td[data-key="column"]')?.textContent?.trim()
					=== name
			)!;
			return (key: string) =>
				tr.querySelector(`.au-td[data-key="${key}"]`)?.textContent?.trim();
		};
		const amount = row('Amount');
		expect(
			['count', 'empty', 'distinct', 'min', 'median', 'mean', 'max'].map(amount)
		).toEqual(['12', '0', '12', '10', '65', '65', '120']);
		const city = row('City');
		expect(['count', 'distinct'].map(city)).toEqual(['12', '3']);
		// Text has counts alone: its figure cells are empty.
		expect(city('mean')).not.toMatch(/\d/);
		expect(row('Note')('empty')).toBe('3');

		// It's a table: it sorts, here by how many are empty.
		await userEvent.click(
			heading(t('table.emptyCount')).querySelector('button')!
		);
		await userEvent.click(
			heading(t('table.emptyCount')).querySelector('button')!
		);
		expect(
			bodyRows()[0]
				.querySelector('.au-td[data-key="column"]')
				?.textContent?.trim()
		).toBe('Note');

		await page.getByRole('button', { name: t('table.showItems') }).click();
		await expect.poll(() => bodyRows().length).toBe(12);
	});
});

describe('search', () => {
	it('finds a value by what the column’s options make it show: a renamed one by its name', async () => {
		await show(
			orders,
			auiOf('{ "$[].status": { "values": { "paid": "Settled" } } }')
		);
		await page.getByRole('button', { name: t('table.searchItems') }).click();
		await userEvent.keyboard('settled{Enter}');
		await expect
			.poll(() => new Set(cells('status')))
			.toEqual(new Set(['Settled']));
	});

	it('searches once typing pauses; Enter and an emptied box don’t wait', async () => {
		await show(orders);
		const before = bodyRows().length;
		await page.getByRole('button', { name: t('table.searchItems') }).click();
		await userEvent.keyboard('Vienna');
		await expect.poll(() => cells('city')).not.toContain('Brno');

		const box = page.getByRole('searchbox');
		await box.fill('');
		// Well within the pause: these don't wait for it.
		await expect.poll(() => bodyRows().length, { timeout: 100 }).toBe(before);
		await box.fill('Brno');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => new Set(cells('city')), { timeout: 100 })
			.toEqual(new Set(['Brno']));
	});

	it('an emptied table offers to clear what emptied it', async () => {
		await show(
			orders,
			auiOf('{ "city": { "filter": { "except": ["Vienna"] } } }')
		);
		const before = bodyRows().length;
		await page.getByRole('button', { name: t('table.searchItems') }).click();
		await userEvent.keyboard('Vienna{Enter}');
		await expect
			.element(page.getByRole('cell', { name: /^No matches/ }))
			.toBeVisible();

		await page
			.getByRole('button', { name: t('table.clearFiltersButton') })
			.click();
		await expect
			.poll(() => new Set(cells('city')))
			.toEqual(new Set(['Vienna']));
		await page.getByRole('searchbox').fill('nowhere at all');
		await userEvent.keyboard('{Enter}');
		await expect
			.element(
				page.getByRole('button', { name: t('table.clearFiltersButton') })
			)
			.not.toBeInTheDocument();
		await page.getByRole('button', { name: t('common.clearSearch') }).click();
		await expect.poll(() => bodyRows().length).toBeGreaterThan(before);
	});
});

describe('cells', () => {
	it('empty lists and objects read as [] and {}, with a tooltip, and don’t open', async () => {
		await show(
			Array.from({ length: 8 }, (_, id) => ({
				id,
				meta: {},
				tags: []
			}))
		);
		const empties = [...table().querySelectorAll('.au-td .au-empty')];
		expect(empties).toHaveLength(16);
		expect(new Set(empties.map((e) => e.getAttribute('data-tooltip')))).toEqual(
			new Set([t('value.emptyObject'), t('value.emptyList')])
		);
		expect(table().querySelectorAll('.au-expand')).toHaveLength(0);
	});
});

describe('pinned columns', () => {
	renderOnce(() => show(pinnedUnits, auiOf(pinnedOptions)));

	// The menu whole, so a change to any entry, tick or order shows in the snapshot's diff.
	it('a pinned column’s menu offers Unpin', async () => {
		expect(await openMenu('SKU')).toMatchSnapshot();
		await closeMenu();
	});

	it('a column pinned right comes last and stays at the right edge as the table scrolls', async () => {
		const box = table().closest<HTMLElement>('.scroll-box')!;
		const total = () =>
			table().querySelector<HTMLElement>('th[data-key="total"]')!;
		/** Measures the gap between the column's right side and the box's visible right edge. */
		const gap = () =>
			Math.round(
				box.getBoundingClientRect().left
					+ box.clientLeft
					+ box.clientWidth
					- total().getBoundingClientRect().right
			);
		expect(total().matches('th:last-child.pinned.pin-edge-end')).toBe(true);
		await expect.poll(gap).toBe(0);
		box.scrollLeft = box.scrollWidth / 3;
		await expect.poll(gap).toBe(0);
		box.scrollLeft = 0;
	});

	// Turns selecting on: last.
	it('stick at offsets that add up the widths before them, checkboxes included', async () => {
		const pinned = () =>
			[
				...table().querySelectorAll<HTMLElement>('thead th[data-pin-start]')
			].map((th) => ({
				left: parseFloat(th.style.left),
				width: th.getBoundingClientRect().width
			}));
		/** Measures how far each sticky cell sits from where the widths before it put it; measured as it resizes. */
		const drift = () => {
			let x = 0;
			return pinned().map((p) => {
				const d = Math.round(Math.abs(p.left - x));
				x += p.width;
				return d;
			});
		};
		await expect.poll(drift).toEqual([0, 0]);

		await fromMore(t('table.selectItems'));
		await expect.poll(drift).toEqual([0, 0, 0]);
	});
});

describe('resizing columns', () => {
	const th = (key: string) =>
		table().querySelector<HTMLElement>(`thead th[data-key="${key}"]`)!;
	const width = (key: string) =>
		Math.round(th(key).getBoundingClientRect().width);
	/** Drags the column's grip sideways by `dx` px. */
	async function drag(key: string, dx: number) {
		dragSideways(th(key).querySelector('.au-resize')!, dx);
		await new Promise(requestAnimationFrame);
	}

	it('a column opens as wide as its width option says', async () => {
		await show(orders, auiOf('{ "customer": { "width": 300 } }'));
		expect(width('customer')).toBe(300);
	});

	it('a column follows its grip, narrower than its content, which wraps; a double-click fits it again', async () => {
		await show(orders);
		const before = width('customer');
		const rowHeight = () => bodyRows()[0].clientHeight;
		const oneLine = rowHeight();
		await drag('customer', 100);
		expect(width('customer')).toBe(before + 100);
		await drag('customer', -1000);
		// The heading's sort and filter icons hold it a little above the grip's own floor.
		expect(width('customer')).toBeLessThan(MIN_COLUMN_WIDTH * 2);
		expect(rowHeight()).toBeGreaterThan(oneLine);
		th('customer')
			.querySelector('.au-resize')!
			.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await expect.poll(() => width('customer')).toBe(before);
	});
	it('a column pinned right widens as its grip, on its left side, is dragged left', async () => {
		await show(pinnedUnits, auiOf(pinnedOptions));
		const before = width('total');
		await drag('total', -60);
		expect(width('total')).toBe(before + 60);
	});
});

describe('comparisons', () => {
	it('a missing translation is marked by its badge alone; a differing setting keeps its wash', async () => {
		await show(translations);
		await expect
			.poll(() => table().querySelectorAll('.au-missing').length)
			.toBeGreaterThan(0);
		expect(table().querySelectorAll('.au-diff')).toHaveLength(0);
		expect(table().querySelectorAll('.au-differs').length).toBeGreaterThan(0);
	});
	it('a comparison has no value distribution: its columns are sides, each holding unrelated fields', async () => {
		const side = (v: string) =>
			Object.fromEntries(
				Array.from({ length: 25 }, (_, i) => [`setting${i}`, i % 3 ? v : 'on'])
			);
		await show({ staging: side('a'), production: side('b') });
		expect(bodyRows().length).toBeGreaterThanOrEqual(20);
		expect(table().querySelector('.au-value-distribution')).toBeNull();
	});
	it('settings that differ between environments are washed', async () => {
		await show(environments);
		await expect
			.poll(() => table().querySelectorAll('.au-diff').length)
			.toBeGreaterThan(0);
	});
	it('the key column starts pinned on the left, with no option asking for it', async () => {
		await show(environments);
		const key = [...table().querySelectorAll('th')].find(
			(th) => th.getAttribute('data-key') === KEY_COLUMN
		);
		expect(key?.matches('.pinned.pin-edge-start')).toBe(true);
	});
});

describe('labels in an aui file', () => {
	it('word the headings and values in the reader’s language; tones stay on the raw value', async () => {
		const { auiOptions } = parseAui(
			'{ "status": { "label": { "en": "Status", "cs": "Stav" }, "values": { "paid": { "cs": "zaplaceno" } } } }',
			'cs'
		);
		await show(orders, auiOptions);
		expect(heading('Stav')).toBeTruthy();
		const paid = [...table().querySelectorAll('.au-chip')].find(
			(c) => c.textContent?.trim() === 'zaplaceno'
		);
		expect(paid?.getAttribute('data-tooltip')).toBe('paid');
	});
});

describe('a CSV export', () => {
	it('reads as a table: typed columns, tags split at its aui file’s separator as chips, JSON cells to open, ZIP codes as written', async () => {
		const { lists } = cellReading(parseAui(shopOptions).auiOptions);
		await show(parseResponse(shopCsv, undefined, { lists }).value);
		expect(range()).toBe(rangeOf('1', '25', '60'));
		const tags = [...table().querySelectorAll('.au-td[data-key="Tags"]')].find(
			(td) => td.querySelectorAll('.au-chip').length === 2
		);
		expect(tags).toBeTruthy();
		const meta = table().querySelector<HTMLButtonElement>(
			'.au-td[data-key="Metadata"] .au-expand'
		);
		expect(meta?.textContent).toMatch(/source/);
		expect(
			[...table().querySelectorAll('.au-td[data-key="Zip"]')].some((td) =>
				/^0\d{4}$/.test(td.textContent?.trim() ?? '')
			)
		).toBe(true);
		expect(getComputedStyle(heading('Total')).textAlign).toBe('right');
	});
});

describe('a JSON Schema', () => {
	it('names columns, explains them on hover, names codes, orders columns; the reader’s options win', async () => {
		await render(Preview, {
			value: legacy,
			schemaOptions: schemaOptions(JSON.parse(legacySchema)),
			auiOptions: { cust: { label: 'Buyer' } }
		});
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		const headings = [...table().querySelectorAll('thead th')].map((th) =>
			th.textContent?.trim()
		);
		expect(headings.slice(0, 4)).toEqual([
			'Order number',
			'Placed',
			'Buyer',
			'Status'
		]);
		expect(heading('Amount').querySelector('button')?.dataset.tooltip).toBe(
			'Order total including VAT, in the order currency\namt'
		);
		const chips = [
			...table().querySelectorAll('.au-td[data-key="st"] .au-chip')
		];
		expect(new Set(chips.map((c) => c.textContent?.trim()))).toEqual(
			new Set(['Paid', 'Shipped', 'Delivered', 'Cancelled'])
		);
		expect(
			table()
				.querySelector('.au-td[data-key="chan"] .au-chip')
				?.getAttribute('data-tooltip')
		).toMatch(/^[WST]$/);
	});
});

describe('computed columns', () => {
	it('the added columns hold what a copy with the added fields writes', async () => {
		const value = JSON.parse(addedText) as unknown;
		const auiOptions = auiOf(addedOptions);
		const copy = withAddedFields(value, auiOptions).value as Record<
			string,
			unknown
		>[];
		await show(value, auiOptions);
		const column = (label: string) => {
			const index = [...table().querySelectorAll('thead th')].indexOf(
				heading(label)
			);
			return bodyRows().map((tr) =>
				tr.children[index].textContent?.replace(/\s+/g, ' ').trim()
			);
		};
		const names = column('Customer Name');
		expect(names.length).toBe(8);
		expect(names).toEqual(
			copy.slice(0, names.length).map((r) => r['customer.name'])
		);
		// A column of prices takes the row's currency (`payment.currency` in this example).
		const totals = column('Subtotal');
		expect(totals).toEqual(
			copy.slice(0, totals.length).map((r) =>
				(r.Subtotal as { amount: number }).amount.toLocaleString('en-US', {
					style: 'currency',
					currency: (r.payment as { currency: string }).currency
				})
			)
		);
	});
});

describe('orders with exchange rates', () => {
	renderOnce(() => show(rated, auiOf(ratedOptions)));

	it('a converted column is marked as calculated, its source named on hover', () => {
		const th = heading('Amount (EUR)');
		expect(th.querySelector('.au-derived')?.getAttribute('aria-label')).toBe(
			t('table.calculated')
		);
		expect(th.querySelector('button')?.dataset.tooltip).toContain(
			t('table.convertedHere', { source: 'Amount' })
		);
		expect(heading('Amount').querySelector('.au-derived')).toBe(null);
	});

	it('a sum the options ask for shows in a sticky footer, right-aligned', () => {
		const cells = [...table().querySelectorAll('tfoot td')].filter((td) =>
			td.textContent?.trim()
		);
		expect(
			cells.map((td) => td.textContent?.replace(/\s+/g, ' ').trim())
		).toEqual(['€39,974.37']);
		const sign = cells[0].querySelector<HTMLElement>('[role="img"]')!;
		expect(sign.getAttribute('aria-label')).toBe(t('aggregate.sum'));
		expect(sign.dataset.tooltip).toBe(t('aggregate.sum'));
		const style = getComputedStyle(cells[0]);
		expect([style.position, style.bottom, style.textAlign]).toEqual([
			'sticky',
			'0px',
			'right'
		]);
	});

	// The report counts what the page shows: the command line can't drift from what a reader sees.
	it('the report’s totals, the converted column’s included, as shown in the totals row', async () => {
		const [report] = reportOf(rated, auiOf(ratedOptions), {
			locale: 'en-US',
			timeZone: 'UTC'
		});
		expect(report.totals.map((t) => t.column)).toEqual(['amount_EUR']);
		const shownTotals = () =>
			new Map(
				[
					...document.querySelectorAll<HTMLElement>('.au-tf[data-aggregate]')
				].map((td) => [
					td.dataset.key!,
					(td.textContent ?? '').replace(/\s+/g, ' ').trim()
				])
			);
		await expect.poll(() => shownTotals().size).toBe(report.totals.length);
		for (const t of report.totals)
			expect(shownTotals().get(t.column)).toContain(t.text);
	});

	// The menu whole, so a change to any entry, tick or order shows in the snapshot's diff.
	it('a money column’s menu with a rate field: color, conversion, totals', async () => {
		expect(await openMenu('Amount')).toMatchSnapshot();
		await closeMenu();
	});
});
