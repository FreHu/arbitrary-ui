import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { plainPage } from './plain-page';

const plain = (value: unknown, auiOptions: AuiOptions = {}) =>
	plainPage({
		title: 't',
		value,
		auiOptions,
		format: { locale: 'en', timeZone: 'UTC' },
		theme: '',
		css: '',
		language: 'en'
	});
/** Lists the rows of the copy's tables, their cells' texts joined. */
const rows = (html: string) =>
	[...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
		[...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)]
			.map(([, x]) => x.replace(/<[^>]*>/g, '').replaceAll('&nbsp;', ' '))
			.join(' | ')
	);

const prices = {
	'old.csv': [
		{ sku: 'a', price: 10, stock: 1 },
		{ sku: 'b', price: 20, stock: 2 },
		{ sku: 'c', price: 30, stock: 3 }
	],
	'new.csv': [
		{ sku: 'a', price: 12, stock: 1 },
		{ sku: 'b', price: 20, stock: 2 },
		{ sku: 'd', price: 40, stock: 4 }
	]
};

describe('the plain copy of a comparison', () => {
	it('heads a column by its label, where one list lacks it too', () => {
		const html = plain(
			{
				old: [{ sku: 'a', price: 1 }],
				new: [{ sku: 'a', price: 2, qty: 5 }]
			},
			{ $: { view: 'diff' }, qty: { label: 'Pieces' } }
		);
		const column = 'Pieces';
		expect(rows(html)[0]).toContain(t('diff.columnAdded', { column }));
		expect(html).toContain(t('patch.columnAdded', { column }));
		expect(html).not.toContain('Qty');
	});

	it('of two lists holds the items that differ, before and after, and counts the rest', () => {
		const html = plain(prices, { $: { view: 'diff' } });
		expect(html).toContain('old.csv → new.csv · 1 added · 1 removed');
		expect(html).toContain('1 unchanged');
		const found = rows(html);
		expect(found[0]).toBe('Change | SKU | Price | Stock');
		expect(found).toContain('changed | a | 10.00 → 12.00 | 1');
		expect(found.some((r) => r.startsWith('added | d'))).toBe(true);
		expect(found.some((r) => r.startsWith('removed | c'))).toBe(true);
		expect(found.some((r) => r.includes('| b |'))).toBe(false);
	});

	it('goes by its rules, and says what they let pass', () => {
		const html = plain(prices, {
			$: { view: 'diff', compare: { tolerance: 5 } }
		});
		expect(rows(html).some((r) => r.startsWith('changed'))).toBe(false);
		expect(html).toContain('The rules let 1 difference pass.');
	});

	it('writes an amount from before in the currency it had', () => {
		const html = plain(
			{
				old: [{ id: 1, amount: 10, currency: 'USD' }],
				new: [{ id: 1, amount: 20, currency: 'EUR' }]
			},
			{ $: { view: 'diff' } }
		);
		expect(rows(html)[1]).toContain('$10.00 → €20.00');
	});

	it('keeps the digits of a number written with more than a double holds', () => {
		const value = parseJson(
			'{"a":{"rate":0.1234567890123456789},"b":{"rate":0.9}}'
		);
		expect(plain(value, { rate: { decimals: 19 } })).toContain(
			'0.1234567890123456789'
		);
	});

	it('of two objects holds the fields that differ', () => {
		const html = plain(
			{
				staging: { host: 'a.example', port: 80, tls: { on: true } },
				production: { host: 'b.example', port: 80, tls: {} }
			},
			{ $: { view: 'pivot' } }
		);
		expect(rows(html)).toEqual([
			'Key | staging | production',
			'host | a.example | b.example',
			`tls › on | Yes | ${t('common.missing')}`
		]);
		expect(html).toContain('1 unchanged');
	});

	it('of two lists says which column only one of them has', () => {
		const { 'old.csv': old } = prices;
		const html = plain(
			{
				'old.csv': old,
				'new.csv': old.map(({ sku, price }) => ({ sku, price }))
			},
			{ $: { view: 'diff' } }
		);
		expect(html).toContain(
			`3 unchanged · ${t('patch.columnRemoved', { column: 'Stock' })}`
		);
		expect(html).toContain(t('diff.noOtherChanges'));
		expect(html).not.toContain(t('diff.noChanges'));
	});

	it('of files that are alike says so', () => {
		const same = { a: prices['old.csv'], b: prices['old.csv'] };
		expect(plain(same, { $: { view: 'diff' } })).toContain(t('diff.noChanges'));
	});

	it('of two texts holds their changed lines', () => {
		const html = plain(
			{ 'a.md': 'one\ntwo\n', 'b.md': 'one\nthree\n' },
			{ $: { view: 'diff' } }
		);
		expect(html).toContain('-two\n+three');
	});
});

describe('the plain copy of a chart', () => {
	const sales = [
		{ region: 'North', month: 'Jan', revenue: 10 },
		{ region: 'North', month: 'Feb', revenue: 15 },
		{ region: 'South', month: 'Jan', revenue: 7 }
	];

	it('holds the figures it draws, then the items', () => {
		const html = plain(sales, {
			$: { groupBy: 'region', chart: 'bar', measure: 'revenue' } as never
		});
		expect(html).toContain(t('plain.charted'));
		const found = rows(html);
		expect(found[0]).toMatch(/^Region \| Items \| .*Revenue$/);
		expect(found.slice(1, 3)).toEqual([
			expect.stringMatching(/^North \| 2 \| 25/),
			expect.stringMatching(/^South \| 1 \| 7/)
		]);
		expect(found).toContain('South | Jan | 7');
	});

	it('of a view only drawn holds its data', () => {
		const html = plain({
			nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
			links: [
				{ source: 'a', target: 'b' },
				{ source: 'b', target: 'c' }
			]
		});
		expect(html).toContain(t('plain.drawn'));
		expect(rows(html)).toContain('b | c');
	});
});
