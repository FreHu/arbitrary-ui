import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import responseJson from '@arbitrary-ui/examples/objects/one-part-of-a-response.json?raw';
import responseOptions from '@arbitrary-ui/examples/objects/one-part-of-a-response.hints.json?raw';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import Preview from './Preview.svelte';
import { auiOf, text } from './table-testing';
import './layout.css';

const format = { locale: 'en-US', timeZone: 'UTC' };

/** Finds the path of the first rendered element whose path ends at `key`. */
const pathOf = (key: string) =>
	[...document.querySelectorAll<HTMLElement>('[data-path]')]
		.map((el) => JSON.parse(el.dataset.path!) as unknown[])
		.find((p) => p.at(-1) === key);

const shop = {
	data: {
		products: [
			{
				name: 'Mug',
				price: 9,
				code: 'sk-12345'
			},
			{
				name: 'Pen',
				price: 2,
				code: 'sk-67890'
			}
		]
	},
	extensions: { cost: 3 }
};

describe('a part selected from a document', () => {
	it('shows where it sits in the document: options, masks and paths name it from there', async () => {
		await render(Preview, {
			value: shop.data.products,
			path: ['data', 'products'],
			auiOptions: auiOf(`{
				"$.data.products[].price": { "currency": "EUR" },
				"$.data.products[].code": { "mask": "redact" }
			}`),
			format,
			markPaths: true
		});
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(text()).toContain('€9.00');
		expect(text()).not.toContain('sk-12345');
		expect(pathOf('name')).toEqual(['data', 'products', 0, 'name']);
	});
});

describe('the select option', () => {
	it('one match: only it shows, where it sits in the document', async () => {
		await render(Preview, {
			value: shop,
			auiOptions: auiOf(`{
				"$": { "select": "$.data.products" },
				"$.data.products[].price": { "currency": "EUR" }
			}`),
			format,
			markPaths: true
		});
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(text()).toContain(
			t('select.caption', { query: '$.data.products', count: 1, n: '1' })
		);
		expect(text()).toContain('€9.00');
		expect(text()).not.toContain('Cost');
		expect(pathOf('name')).toEqual(['data', 'products', 0, 'name']);
	});

	it('several: a list of them, each masked by its path in the document', async () => {
		await render(Preview, {
			value: shop,
			auiOptions: auiOf(`{
				"$": { "select": "$..products[?@.price > 1]" },
				"$.data.products[].code": { "mask": "redact" }
			}`),
			format,
			markPaths: true
		});
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(text()).toContain(
			t('select.caption', {
				query: '$..products[?@.price > 1]',
				count: 2,
				n: '2'
			})
		);
		expect(text()).toContain('Pen');
		expect(text()).not.toContain('sk-');
		// The list has no place in the document to point back to.
		expect(document.querySelector('[data-path]')).toBeNull();
	});

	it('says so when nothing matches, and when the query isn’t JSONPath', async () => {
		const { rerender } = await render(Preview, {
			value: shop,
			auiOptions: { $: { select: '$.orders' } },
			format
		});
		await expect.poll(text).toContain(t('select.none', { query: '$.orders' }));
		await rerender({ auiOptions: { $: { select: '$.data[' } } });
		await expect.poll(text).toContain(
			t('select.invalid', {
				query: '$.data[',
				message: 'unexpected end of query',
				at: '8'
			})
		);
	});

	it('the example: a GraphQL response’s products alone, its options by the response’s paths', async () => {
		await render(Preview, {
			value: parseJson(responseJson),
			auiOptions: auiOf(responseOptions),
			format
		});
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(text()).toContain('Products');
		expect(text()).toContain('Linen Tote Bag');
		expect(text()).not.toContain('gid://shopify/Product/');
		expect(text()).not.toContain('requestedQueryCost');
	});

	it('a new query replaces the one still running', async () => {
		const { rerender } = await render(Preview, {
			value: shop,
			auiOptions: { $: { select: '$.extensions' } },
			format
		});
		await rerender({ auiOptions: { $: { select: '$.data.products[1]' } } });
		await expect.poll(text).toContain('Pen');
		expect(text()).not.toContain('Cost');
	});
});
