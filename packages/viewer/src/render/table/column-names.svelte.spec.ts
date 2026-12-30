// A column's name in the file is typed in its heading: a new column's, which shows empty in its place until it has
// one, and one being renamed.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../layout.css';
import { editing } from '../../document/value-edits-testing';
import { ViewStatus } from '../../document/view-status.svelte';
import { rightClick } from '../table-testing';
import { keyboardShows, touchScreen } from '../touch-testing';

const CSV = 'sku,price,note\nA-1,10.50,"big, red"\nB-2,20.00,\nC-3,30.00,x\n';
const WITH_STOCK =
	'sku,price,stock,note\nA-1,10.50,,"big, red"\nB-2,20.00,,\nC-3,30.00,,x\n';

const heading = (key: string) =>
	document.querySelector<HTMLElement>(`.au-table thead th[data-key="${key}"]`);
const cell = (row: number, key: string) =>
	document.querySelectorAll<HTMLElement>(`tbody .au-td[data-key="${key}"]`)[
		row
	];
const headings = () =>
	[...document.querySelectorAll('.au-table thead th')].map((th) =>
		th.querySelector('.rename .field') ? '?' : th.textContent?.trim()
	);
const field = () =>
	document.querySelector<HTMLTextAreaElement>('thead th .rename .field');
const focused = () => document.activeElement as HTMLElement;
/** Gives the column and row of the cell whose field has the keyboard. */
const inCell = () => {
	const td = focused().closest<HTMLElement>('.au-td[data-key]');
	return td && [td.dataset.key, td.closest('tr')?.dataset.row];
};

/** Picks a command in column `key`'s menu, and waits for the field in a heading. */
async function ask(
	key: string,
	on: () => Element | null = () => heading(key),
	command:
		| 'table.addColumnAfter'
		| 'table.renameColumn' = 'table.addColumnAfter'
) {
	await expect.poll(on).toBeTruthy();
	rightClick(on()!);
	await page.getByRole('menuitemradio', { name: t(command) }).click();
	await expect.poll(field).toBeTruthy();
	await expect.poll(focused).toBe(field());
}
const rename = (key: string, on?: () => Element | null) =>
	ask(key, on, 'table.renameColumn');

/** Tells whether `el` lies within the box its table scrolls in. */
function inView(el: Element) {
	const r = el.getBoundingClientRect();
	const box = el.closest('.au-table-box')!.getBoundingClientRect();
	return r.left >= box.left - 1 && r.right <= box.right + 1;
}

const RENAMED = CSV.replace('price', 'cost');

/** Tells whether the keyboard is on the heading of column `key`. */
const onHeading = (key: string) => heading(key)?.contains(focused());

describe.each([
	{
		what: 'a new column',
		command: 'table.addColumnAfter',
		typed: 'stock',
		text: WITH_STOCK,
		drops: ['{Enter}', '{Tab}', '{Escape}', 'stock{Escape}', '  {Enter}']
	},
	{
		what: 'a column being renamed',
		command: 'table.renameColumn',
		typed: 'cost',
		text: RENAMED,
		drops: [
			'{Enter}',
			'{Tab}',
			'cost{Escape}',
			'{Delete}{Enter}',
			'price{Enter}'
		]
	}
] as const)('$what', ({ command, typed, text, drops }) => {
	const named = () => ask('price', undefined, command);

	it('is written by a click elsewhere, which keeps the keyboard', async () => {
		const { host } = editing(CSV);
		await named();
		await userEvent.keyboard(typed);
		await userEvent.click(cell(1, 'sku'));
		await expect.poll(() => host.text).toBe(text);
		await expect.poll(inCell).toEqual(['sku', '1']);
	});

	it.each(drops)('leaves the table as it was on %s', async (keys) => {
		const { changes } = editing(CSV);
		await named();
		await userEvent.keyboard(keys);
		await expect.poll(headings).toEqual(['SKU', 'Price', 'Note']);
		await expect.poll(() => onHeading('price')).toBe(true);
		expect(changes).toEqual([]);
	});

	it('leaves the table as it was on a click elsewhere with nothing typed', async () => {
		const { changes } = editing(CSV);
		await named();
		await userEvent.click(document.body);
		await expect.poll(headings).toEqual(['SKU', 'Price', 'Note']);
		expect(changes).toEqual([]);
	});

	it.each(['Enter', 'Tab', 'a click'])(
		'keeps its field on %s with a name the table has, and says so in the heading',
		async (how) => {
			const { host } = editing(CSV);
			await named();
			await userEvent.keyboard('sku');
			if (how === 'a click') await userEvent.click(document.body);
			else await userEvent.keyboard(`{${how}}`);
			const said = () => field()?.closest('th')?.querySelector('[role=alert]');
			await expect
				.poll(() => said()?.textContent?.trim())
				.toBe(t('formula.columnExists', { name: 'sku' }));
			await expect.poll(focused).toBe(field());
			expect(inView(said()!)).toBe(true);
			expect(host.text).toBe(CSV);
			await userEvent.keyboard(`{Control>}a{/Control}${typed}{Enter}`);
			await expect.poll(() => host.text).toBe(text);
		}
	);
});

describe('a new column', () => {
	it('shows empty after the one it was asked from, the cursor in its heading, and nothing written', async () => {
		const { changes } = editing(CSV);
		await ask('price');
		expect(headings()).toEqual(['SKU', 'Price', '?', 'Note']);
		const cells = document.querySelectorAll('tbody tr:first-child .au-td');
		expect(cells).toHaveLength(4);
		expect(cells[2].textContent?.trim()).toBe(
			cell(1, 'note').textContent?.trim()
		);
		expect(changes).toEqual([]);
	});

	it.each([
		['Enter', undefined],
		['Tab', undefined],
		['Enter', 40]
	])(
		'is written on %s as one step, the cursor going on in its first cell (a host that answers in %s ms)',
		async (key, late) => {
			const { host, changes } = editing(CSV, 'stock.csv', true, {}, late);
			await ask('price');
			await userEvent.keyboard(`stock{${key}}`);
			await expect.poll(() => host.text).toBe(WITH_STOCK);
			await expect.poll(inCell).toEqual(['stock', '0']);
			expect(headings()).toEqual(['SKU', 'Price', 'Stock', 'Note']);
			expect(changes).toHaveLength(1);
			await userEvent.keyboard('7{Escape}');
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.poll(() => host.text).toBe(CSV);
		}
	);

	it('goes on in the row its menu was opened on', async () => {
		editing(CSV);
		await ask('price', () => cell(1, 'price'));
		await userEvent.keyboard('stock{Enter}');
		await expect.poll(inCell).toEqual(['stock', '1']);
	});

	it('has the keyboard at its heading in a table without rows on show', async () => {
		editing(CSV, 'stock.csv', true, {
			auiOptions: { sku: { filter: ['nothing'] } }
		});
		await ask('price');
		await userEvent.keyboard('stock{Enter}');
		await expect.poll(() => onHeading('stock')).toBe(true);
	});

	it('works in a markdown table and in a block of data', async () => {
		const md =
			'# A\n\n| Sku | Qty |\n| --- | --- |\n| A-1 | 1 |\n| B-2 | 2 |\n\n```csv\nid,name\n1,x\n2,y\n```\n';
		const { host } = editing(md, 'a.md');
		await ask('Sku');
		await userEvent.keyboard('Unit{Enter}');
		await expect.poll(() => host.text).toContain('| Sku | Unit | Qty |');
		await expect.poll(inCell).toEqual(['Unit', '0']);
		await userEvent.keyboard('{Escape}');
		await ask('name');
		await userEvent.keyboard('more{Enter}');
		await expect.poll(() => host.text).toContain('id,name,more\n1,x,\n');
		await expect.poll(inCell).toEqual(['more', '0']);
	});

	it.each([
		[
			'an order that leaves the rest out',
			{ $: { columns: ['note', 'price', 'sku'] } },
			'price',
			['Note', 'Price', 'Stock', 'SKU']
		],
		[
			'an order with the rest in the middle',
			{ $: { columns: ['sku', '...', 'price'] } },
			'price',
			['SKU', 'Note', 'Price', 'Stock']
		],
		[
			'a hidden column after it',
			{ note: { hidden: true } },
			'price',
			['SKU', 'Price', 'Stock']
		],
		[
			'a pinned one',
			{ sku: { pinned: 'start' } },
			'sku',
			['SKU', 'Stock', 'Price', 'Note']
		],
		[
			'one pinned at the end',
			{ note: { pinned: 'end' } },
			'price',
			['SKU', 'Price', 'Stock', 'Note']
		],
		[
			'a sorted table',
			{ $: { sort: [{ by: 'price', dir: 'desc' }] } },
			'price',
			['SKU', 'Price', 'Stock', 'Note']
		]
	])(
		'stays where it showed once written: %s',
		async (_, options, after, order) => {
			const { host } = editing(CSV, 'stock.csv', true, {
				auiOptions: options as never
			});
			await ask(after);
			expect(headings()).toEqual(order.map((h) => (h === 'Stock' ? '?' : h)));
			await userEvent.keyboard('stock{Enter}');
			await expect.poll(() => host.text).toContain('stock');
			await expect.poll(headings).toEqual(order);
			await expect.poll(() => inCell()?.[0]).toBe('stock');
		}
	);

	it('shows in a table of cards, which are back once it is named', async () => {
		const { host } = editing(CSV, 'stock.csv', true, {
			auiOptions: { $: { cards: true } }
		});
		const cards = () => !!document.querySelector('.au-table.au-cards');
		await ask('price', () => document.querySelector('[data-key="price"]'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(cards).toBe(true);
		await ask('price', () => document.querySelector('[data-key="price"]'));
		await userEvent.keyboard('stock{Enter}');
		await expect.poll(() => host.text).toBe(WITH_STOCK);
		await expect.poll(cards).toBe(true);
		await expect
			.poll(() => focused().closest('[data-key]')?.getAttribute('data-key'))
			.toBe('stock');
	});

	describe('in a wide, long table', () => {
		const names = Array.from({ length: 80 }, (_, i) => `field${i}`);
		const wide = [
			names.join(','),
			...Array.from({ length: 300 }, (_, r) =>
				names.map((_, i) => r * i).join(',')
			)
		].join('\n');
		const options = { auiOptions: { $: { pager: 'none' as const } } };

		it('is scrolled to, and goes on in a row on the screen', async () => {
			const { host } = editing(wide, 'wide.csv', true, options);
			await expect.poll(() => heading('field4')).toBeTruthy();
			const box = document.querySelector('.au-table-box')!;
			box.scrollTop = 4000;
			await expect
				.poll(() => Number(cell(0, 'field4')?.closest('tr')?.dataset.row))
				.toBeGreaterThan(20);
			// The last column that shows whole: the new one starts out of view.
			const last = [
				...document.querySelectorAll<HTMLElement>('thead th[data-key]')
			].findLast(inView)!.dataset.key!;
			await ask(last);
			await expect.poll(() => inView(field()!.closest('th')!)).toBe(true);
			await userEvent.keyboard('stock');
			// Scrolled far away sideways and back, what was typed is still there.
			box.scrollLeft = box.scrollWidth;
			await expect.poll(() => heading('field79')).toBeTruthy();
			box.scrollLeft = 0;
			await expect.poll(() => field()?.value).toBe('stock');
			await expect.poll(focused).toBe(field());
			await userEvent.keyboard('{Enter}');
			await expect
				.poll(() => host.text.split('\n')[0])
				.toContain(`${last},stock,`);
			await expect.poll(() => inCell()?.[0]).toBe('stock');
			expect(Number(inCell()![1])).toBeGreaterThan(20);
			expect(box.scrollTop).toBeGreaterThan(3500);
		});
	});

	it('shows above the keyboard of a phone', async () => {
		await touchScreen();
		await page.viewport(390, 800);
		editing(CSV);
		await expect.poll(() => heading('price')).toBeTruthy();
		const shows = await keyboardShows();
		await ask('price');
		await expect.poll(() => shows(field()!)).toBe(true);
		await userEvent.keyboard('sku{Enter}');
		const said = () => document.querySelector('thead [role=alert]');
		await expect.poll(said).toBeTruthy();
		expect(shows(said()!)).toBe(true);
	});

	it.each([
		['leaves the view as saved', {}, false],
		[
			'has an option say its place where the file’s own puts it elsewhere',
			{ $: { columns: ['note', 'price', 'sku'] } },
			true
		]
	])('%s', async (_, options, unsaved) => {
		const viewStatus = new ViewStatus();
		editing(
			CSV,
			'stock.csv',
			true,
			{ auiOptions: options as never, saveView: () => undefined },
			undefined,
			{ viewStatus }
		);
		await ask('price');
		await userEvent.keyboard('{Escape}');
		await expect.poll(field).toBeNull();
		expect(viewStatus.unsaved).toBe(false);
		await ask('price');
		await userEvent.keyboard('stock{Enter}');
		await expect.poll(() => inCell()?.[0]).toBe('stock');
		await expect.poll(() => viewStatus.unsaved).toBe(unsaved);
	});
});

it('goes with a name on its way as Edit is turned off', async () => {
	const { host, viewer } = editing(CSV, 'stock.csv', true, {}, 40);
	await ask('price');
	await userEvent.keyboard('stock');
	viewer.update({ editing: false });
	await expect.poll(field).toBeNull();
	await expect.poll(headings).not.toContain('?');
	expect([CSV, WITH_STOCK]).toContain(host.text);
});

describe('a column being renamed', () => {
	it.each([
		['Enter', undefined],
		['Tab', undefined],
		['Enter', 40]
	])(
		'has its name there selected in its heading, written on %s as one step (a host that answers in %s ms)',
		async (key, late) => {
			const { host, changes } = editing(CSV, 'stock.csv', true, {}, late);
			await rename('price');
			expect(field()!.value).toBe('price');
			expect(field()!.closest('th')).toBe(heading('price'));
			await userEvent.keyboard(`cost{${key}}`);
			await expect.poll(() => host.text).toBe(RENAMED);
			await expect.poll(headings).toEqual(['SKU', 'Cost', 'Note']);
			await expect.poll(() => onHeading('cost')).toBe(true);
			expect(changes).toHaveLength(1);
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.poll(() => host.text).toBe(CSV);
		}
	);

	it('says that a label is left alone, where the column has one', async () => {
		const label = 'Price without tax';
		editing(CSV, 'stock.csv', true, { auiOptions: { price: { label } } });
		const said = () =>
			field()!.closest('th')!.querySelector('.hint')?.textContent?.trim();
		await rename('price');
		expect(field()!.value).toBe('price');
		expect(said()).toBe(t('table.renameColumnLabeled', { label }));
		await userEvent.keyboard('{Escape}');
		await rename('note');
		expect(said()).toBeUndefined();
	});

	it('leaves the headings as high, and the name where it was', async () => {
		editing(CSV);
		await expect.poll(() => heading('note')).toBeTruthy();
		const place = (el: Element) => el.getBoundingClientRect();
		const high = place(heading('note')!).height;
		const start = place(heading('note')!.querySelector('.au-th-sort')!).left;
		await rename('note');
		expect(place(heading('note')!).height).toBeCloseTo(high, 0);
		const style = getComputedStyle(field()!);
		expect(
			place(field()!).left
				+ parseFloat(style.paddingLeft)
				+ parseFloat(style.borderLeftWidth)
		).toBeCloseTo(start, 0);
	});

	it.each([
		['on cards', { $: { cards: true } }],
		['under each row', { price: { detail: true } }]
	])(
		'is renamed in a heading of its own while it shows %s',
		async (_, options) => {
			const { host } = editing(CSV, 'stock.csv', true, {
				auiOptions: options
			});
			await rename('note', () => document.querySelector('[data-key="price"]'));
			await userEvent.keyboard('cost{Enter}');
			await expect.poll(() => host.text).toBe(RENAMED);
			await expect.poll(field).toBeNull();
		}
	);
});
