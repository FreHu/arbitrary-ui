import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { show } from '../render/table-testing';
import { plainPage } from './plain-page';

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

describe('the plain copy of a table', () => {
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
