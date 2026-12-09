import { describe, expect, it } from 'vitest';
import { runQuery } from '@arbitrary-ui/core/infer/jsonpath';
import { selectShown } from './select-shown';

const shop = { data: { products: [{ name: 'Mug' }, { name: 'Pen' }] } };
const found = (query: string, value: unknown = shop) => ({
	query,
	result: runQuery(value, query)
});
// No options: what shows is as read; as-shown.spec.ts holds the masking.
const asRead = undefined;

describe('what the select option leaves to show', () => {
	it('shows the whole document at its place with no query', () => {
		expect(selectShown(shop, ['x'], undefined, undefined, asRead)).toEqual({
			value: shop,
			path: ['x']
		});
	});

	it('waits while no run has finished for the query, or only one for another', () => {
		expect(selectShown(shop, [], '$.data', undefined, asRead)).toEqual({
			pending: true
		});
		expect(selectShown(shop, [], '$.data', found('$.old'), asRead)).toEqual({
			pending: true
		});
	});

	it('says nothing matched', () => {
		expect(
			selectShown(shop, [], '$.orders', found('$.orders'), asRead)
		).toEqual({
			none: true
		});
	});

	it('shows one match where it sits in the document, below the path it is read at', () => {
		expect(
			selectShown(shop, ['doc'], '$.data', found('$.data'), asRead)
		).toEqual({
			value: shop.data,
			path: ['doc', 'data'],
			count: 1
		});
	});

	it('says a query went deeper than the document can be searched', () => {
		const deep = {
			query: '$..a',
			result: { error: { message: 'too deep', deeperThan: 32 } }
		};
		expect(selectShown(shop, [], '$..a', deep, asRead)).toEqual({
			deeperThan: 32
		});
	});

	it('shows the whole document for any other failure', () => {
		const failed = {
			query: '$.data[',
			result: { error: { message: 'unexpected end of query' } }
		};
		expect(selectShown(shop, ['x'], '$.data[', failed, asRead)).toEqual({
			value: shop,
			path: ['x']
		});
	});
});
