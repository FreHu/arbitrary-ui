import { describe, expect, it } from 'vitest';
import { connectionItems, globalId } from './graphql';
import { normalize } from './normalize';
import { humanizeKey } from '../keys';
import { detectShape, summarize } from '../shape';
import { compareValues } from '../table';
import { formatMoneyObject, formatValue } from '../values';
import { moneyOf } from '../values/money';

describe('GraphQL', () => {
	it('connections become their items: nodes, or edges by node', () => {
		expect(
			connectionItems({ nodes: [1, 2], pageInfo: { hasNextPage: true } })
		).toEqual([1, 2]);
		expect(
			connectionItems({ edges: [{ node: 'a', cursor: 'x' }], totalCount: 1 })
		).toEqual(['a']);
		expect(
			connectionItems({ nodes: [1], title: 'not only a connection' })
		).toBeUndefined();
	});
	it('a graph of nodes and edges between them is not a connection', () => {
		expect(
			connectionItems({
				nodes: [
					[1, 10, 20],
					[2, 30, 40]
				],
				edges: [[1, 2]]
			})
		).toBeUndefined();
	});
	it('unwraps nested connections and leaves other data untouched', () => {
		const product = {
			handle: 'bag',
			collections: { nodes: [{ title: 'Bags' }] }
		};
		const doc = {
			data: { search: { nodes: [product] } },
			extensions: { cost: 3 }
		};
		const out = normalize(doc) as {
			data: { search: unknown[] };
			extensions: unknown;
		};
		expect(out.data.search).toEqual([
			{ handle: 'bag', collections: [{ title: 'Bags' }] }
		]);
		expect(out.extensions).toBe(doc.extensions);
		const plain = { a: [1, { b: 2 }] };
		expect(normalize(plain)).toBe(plain);
	});
	it('money objects read as one amount and sort by it', () => {
		const price = {
			amount: '24.90',
			currencyCode: 'EUR',
			__typename: 'MoneyV2'
		};
		expect(moneyOf(price)).toEqual({ amount: 24.9, currency: 'EUR' });
		expect(formatMoneyObject(moneyOf(price)!, { locale: 'en-US' })).toBe(
			'€24.90'
		);
		expect(detectShape(price)).toEqual({ kind: 'money' });
		// The currency in lowercase reads as it does beside an amount in a row.
		expect(moneyOf({ amount: 5, currency: 'eur' })).toEqual({
			amount: 5,
			currency: 'EUR'
		});
		// A one-field wrapper reads as what it wraps.
		expect(summarize({ minVariantPrice: price })).toBe('€24.90');
		expect(humanizeKey('graphqlShop')).toBe('GraphQL Shop');
		expect(
			moneyOf({
				amount: '24.90',
				currencyCode: 'EUR',
				note: 'x'
			})
		).toBeUndefined();
		expect(moneyOf({ amount: 'lots', currencyCode: 'EUR' })).toBeUndefined();
		// schema.org's MonetaryAmount states its amount as value.
		expect(moneyOf({ value: 19.99, currency: 'USD' })).toEqual({
			amount: 19.99,
			currency: 'USD'
		});
		// JSON-LD names the type; another type is something else.
		expect(
			moneyOf({ '@type': 'MonetaryAmount', value: 120, currency: 'EUR' })
		).toEqual({ amount: 120, currency: 'EUR' });
		expect(
			moneyOf({ '@type': 'Offer', value: 120, currency: 'EUR' })
		).toBeUndefined();
		// A quantity's value states no currency.
		expect(moneyOf({ value: 5.4, unit: 'mmol/L' })).toBeUndefined();
		expect(
			compareValues({ amount: '100.00', currencyCode: 'EUR' }, price)
		).toBeGreaterThan(0);
	});
	it('global IDs read as type and id', () => {
		expect(globalId('gid://shopify/Product/7421006350130')).toEqual({
			type: 'Product',
			id: '7421006350130'
		});
		expect(globalId('https://example.com/a/b')).toBeUndefined();
		expect(formatValue('id', 'gid://shopify/ProductVariant/42')).toMatchObject({
			text: 'ProductVariant 42',
			title: 'gid://shopify/ProductVariant/42'
		});
	});
});
