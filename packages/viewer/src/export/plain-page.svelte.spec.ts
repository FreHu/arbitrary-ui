import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { show } from '../render/table-testing';
import { plainPage, type PlainDoc } from './plain-page';

const rows = [
	{
		id: 'A-1',
		placedAt: '2026-01-05T10:30:00Z',
		total: 1200.5,
		rate: 0.25,
		paid: true,
		state: 'P',
		web: 'https://example.com/orders/1',
		tags: ['new', 'gift']
	},
	{
		id: 'A-2',
		placedAt: '2026-02-05T10:30:00Z',
		total: 80,
		rate: 0.5,
		paid: false,
		state: 'N',
		web: 'https://example.com/orders/2',
		tags: ['new']
	},
	{
		id: 'A-3',
		placedAt: '2026-03-05T10:30:00Z',
		total: null,
		rate: 0.125,
		paid: true,
		state: 'P',
		web: 'https://example.com/orders/3',
		tags: ['gift'],
		note: ''
	},
	{ id: 'A-4', total: 1, note: 'Leave it with a neighbor' }
];
const auiOptions: AuiOptions = {
	$: { sort: [{ by: 'total' as never, dir: 'desc' }] },
	total: { currency: 'EUR', aggregate: 'sum' },
	state: { values: { P: 'Paid', N: 'New' }, label: 'Status' },
	rate: { format: 'percent' }
};
const format = { locale: 'en', timeZone: 'UTC' };

/** Lists the texts of a table's cells, a row each, spaces and commas left out. */
const texts = (root: ParentNode, part: string) =>
	[...root.querySelectorAll(`${part} tr`)].map((tr) =>
		[...tr.children].map((c) => c.textContent.replace(/[\s,]+/g, ''))
	);

/** Gives the text the copy of `value` says, as a reader of it has it. */
const copyOf = (
	value: unknown,
	options: AuiOptions,
	more: Partial<PlainDoc> = {}
) =>
	new DOMParser().parseFromString(
		plainPage({
			title: 't',
			value,
			auiOptions: options,
			format,
			theme: '',
			css: '',
			language: 'en',
			...more
		}),
		'text/html'
	).body.textContent;

const saidOnPage = (selector: string) =>
	[...document.querySelectorAll(selector)].map((el) => el.textContent.trim());

describe('the plain copy of a table', () => {
	it('tells of the data what the page tells around its table', async () => {
		const orders = [
			{ id: 1, city: 'Oslo', total: 1200.5, ref: 'a' },
			{ id: 2, city: 'Rome', total: 20, ref: 'b' },
			{ id: 3, city: 'Oslo', total: 29, ref: 'c' },
			{ id: 4, city: 'Kyiv', total: 7, ref: 'd' }
		];
		const options: AuiOptions = {
			city: { filter: ['Oslo'] },
			total: { aggregate: 'sum' },
			ref: { hidden: true }
		};
		await show(orders, options, format);
		const copy = copyOf(orders, options);

		// Each chip above the table, in the page's own words.
		const chips = saidOnPage('.au-table-toolbar .chip .open');
		expect(chips).toEqual(['City: Oslo']);
		for (const chip of chips) expect(copy).toContain(chip);
		// Under it the page counts the items left in, of what its search box says there are.
		expect(saidOnPage('.au-root .range')).toEqual(['2 items']);
		expect(copy).toContain('2 of 4 items are left out.');
		// Its button for columns counts the hidden ones.
		expect(
			document.querySelector(
				`[aria-label="${t('table.chooseColumnsWithHidden', { count: 1, n: '1' })}"]`
			)
		).toBeTruthy();
		expect(copy).toContain('1 column is hidden.');
	});

	it('tells of the data what the page marks on its cells', async () => {
		const orders = [
			{ id: 1, price: 4, qty: 2, total: 9 },
			{ id: 2, price: 5, qty: 3 },
			{ id: 3, price: 6, qty: 1, total: 6 }
		];
		const options: AuiOptions = {
			$: {
				compute: { vat: 'price * 2' },
				check: { total: 'price * qty' },
				notes: { '3': 'Corrected by hand' }
			}
		};
		const duplicates = [{ path: [0], key: 'price', count: 2 }];
		const schema = '{"items":{"properties":{"qty":{"maximum":2}}}}';
		await show(orders, options, format, { duplicates, schema });
		const copy = copyOf(orders, options, { duplicates, schema });
		// Checked in a worker.
		await expect
			.poll(() => document.querySelector('.au-td[data-key="qty"].au-invalid'))
			.toBeTruthy();

		const chips = saidOnPage('.au-table-toolbar .chip .open');
		expect(chips).toHaveLength(1);
		for (const chip of chips) expect(copy).toContain(chip);
		// Each mark on a cell or a heading, by its class, and what the copy says for it above the table.
		for (const [mark, said] of Object.entries({
			'.au-worked': 'total: 1 value is worked out by the formula.',
			'.au-repeated': 'Written more than once in one object',
			'.au-note-mark': 'have notes',
			'thead .au-derived': 'Calculated, not written in the data: vat.',
			'.au-td[data-key="qty"].au-invalid': t('plain.schema')
		})) {
			expect(document.querySelector(mark), mark).toBeTruthy();
			expect(copy.toLowerCase()).toContain(said.toLowerCase());
		}
		// The note's own text stays in the full page.
		expect(copy).not.toContain('Corrected by hand');
		const unmarked = copyOf(orders.slice(2), {});
		for (const said of ['formula', 'Written more than', 'notes', 'Calculated'])
			expect(unmarked).not.toContain(said);
	});

	it('holds what the cells and headings of the page’s own table say', async () => {
		await show(rows, auiOptions, format);
		const plain = new DOMParser().parseFromString(
			plainPage({
				title: 't',
				value: rows,
				auiOptions,
				format,
				theme: '',
				css: '',
				language: 'en'
			}),
			'text/html'
		);
		const page = document.querySelector('.au-table')!;
		expect(texts(plain, 'tbody')).toEqual(texts(page, 'tbody'));
		expect(texts(plain, 'tbody')).toHaveLength(4);
		const names = texts(plain, 'thead')[0];
		const shown = texts(page, 'thead')[0];
		for (const [i, name] of names.entries()) expect(shown[i]).toContain(name);
		expect(texts(plain, 'tfoot')[0].join()).toContain('€1281.50');
	});
});
