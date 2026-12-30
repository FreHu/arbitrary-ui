import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import responseJson from '@arbitrary-ui/examples/api-responses/showing-one-part-of-a-response.json?raw';
import responseOptions from '@arbitrary-ui/examples/api-responses/showing-one-part-of-a-response.aui.json?raw';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { QUERY_LEVELS } from '@arbitrary-ui/core/infer/jsonpath';
import Preview from '../Preview.svelte';
import { auiOf, text } from '../table-testing';
import '../layout.css';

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
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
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
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		// A query naming one place shows as the path to it, each step widening the view.
		expect(
			[...document.querySelectorAll('.au-select-trail li')].map((li) =>
				(li.textContent ?? '').replace(/[›\s]+/g, ' ').trim()
			)
		).toEqual(['$', 'data', 'products']);
		expect(text()).toContain('€9.00');
		expect(text()).not.toContain('Cost');
		expect(pathOf('name')).toEqual(['data', 'products', 0, 'name']);
	});

	it('a long decimal compared side by side keeps its written digits', async () => {
		await render(Preview, {
			value: parseJson('{"a":{"rate":0.1234567890123456789},"b":{"rate":0.9}}'),
			auiOptions: auiOf(
				'{ "$": { "view": "pivot" }, "rate": { "decimals": 19 } }'
			),
			format
		});
		await expect.poll(text).toContain('0.1234567890123456789');
	});

	it('a long decimal it finds keeps its written digits, though the worker sends a copy back', async () => {
		const long = '0.1234567890123456789012';
		await render(Preview, {
			value: parseJson(
				`{"data":{"rows":[{"name":"Mug","amount":${long}},{"name":"Pen","amount":1}]}}`
			),
			auiOptions: auiOf(`{
				"$": { "select": "$.data.rows" },
				"$.data.rows[].amount": { "decimals": 22 }
			}`),
			format
		});
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		expect(text()).toContain(long);
	});

	it('runs on the values as masked, again once a mask is set', async () => {
		const query = "$.data.products[?@.code=='sk-12345']";
		const options = (more: string) =>
			auiOf(`{ "$": { "select": "${query}" }${more} }`);
		const view = await render(Preview, {
			value: shop,
			auiOptions: options(''),
			format
		});
		await expect.poll(text).toContain('Mug');
		await view.rerender({
			auiOptions: options(', "code": { "mask": "redact" }')
		});
		await expect.poll(text).toContain(t('select.none', { query }));
		expect(text()).not.toContain('Mug');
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
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		expect(text()).toContain(
			t('select.caption', {
				query: '$..products[?@.price > 1]',
				count: 2,
				n: '2'
			})
		);
		expect(text()).toContain('Pen');
		expect(text()).not.toContain('sk-');
		// Its values carry their places in the list, and the preview names each match's place in the
		// document, for an Alt+click to read back.
		expect(
			document.querySelector<HTMLElement>('tbody [data-path]')?.dataset.path
		).toBe(JSON.stringify([0]));
		expect(
			JSON.parse(
				document.querySelector<HTMLElement>('[data-listed]')!.dataset.listed!
			)
		).toEqual([
			['data', 'products', 0],
			['data', 'products', 1]
		]);
	});

	it('says so when nothing matches; a query that isn’t JSONPath, which the aui file drops, shows the whole document', async () => {
		const { rerender } = await render(Preview, {
			value: shop,
			auiOptions: { $: { select: '$.orders' } },
			format
		});
		await expect.poll(text).toContain(t('select.none', { query: '$.orders' }));
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			await rerender({ auiOptions: { $: { select: '$.data[' } } });
			await expect.poll(text).toContain('Mug');
			expect(logged).toHaveBeenCalledWith(
				'The select option failed:',
				'unexpected end of query'
			);
		} finally {
			logged.mockRestore();
		}
	});

	it('says a valid query went deeper into the document than it can search', async () => {
		let deep: unknown = { x: 1 };
		for (let i = 0; i < QUERY_LEVELS + 1; i++) deep = { a: deep };
		await render(Preview, {
			value: deep,
			auiOptions: { $: { select: '$..x' } },
			format
		});
		await expect.poll(text).toContain(
			t('select.tooDeep', {
				query: '$..x',
				n: String(QUERY_LEVELS)
			})
		);
	});

	it('the example: a GraphQL response’s products alone, its options by the response’s paths', async () => {
		await render(Preview, {
			value: parseJson(responseJson),
			auiOptions: auiOf(responseOptions),
			format
		});
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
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
