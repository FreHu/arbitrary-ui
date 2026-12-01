import { describe, expect, it } from 'vitest';
import { runQuery } from '@arbitrary-ui/core/infer/jsonpath';
import { selectShown } from './select-shown';

const shop = { data: { products: [{ name: 'Mug' }, { name: 'Pen' }] } };
const found = (query: string, value: unknown = shop) => ({
	query,
	result: runQuery(value, query)
});
const keep = (value: unknown) => value;

describe('what the select option leaves to show', () => {
	it('shows the whole document at its place with no query', () => {
		expect(selectShown(shop, ['x'], undefined, undefined, keep)).toEqual({
			value: shop,
			path: ['x']
		});
	});

	it('waits while no run has finished for the query, or only one for another', () => {
		expect(selectShown(shop, [], '$.data', undefined, keep)).toEqual({
			pending: true
		});
		expect(selectShown(shop, [], '$.data', found('$.old'), keep)).toEqual({
			pending: true
		});
	});

	it('says nothing matched', () => {
		expect(selectShown(shop, [], '$.orders', found('$.orders'), keep)).toEqual({
			none: true
		});
	});

	it('shows one match where it sits in the document, below the path it is read at', () => {
		expect(selectShown(shop, ['doc'], '$.data', found('$.data'), keep)).toEqual(
			{
				value: shop.data,
				path: ['doc', 'data'],
				count: 1
			}
		);
	});

	it('shows several as a list with no place, each masked by its path in the document', () => {
		const seen: unknown[] = [];
		const shown = selectShown(
			shop,
			['doc'],
			'$.data.products[*]',
			found('$.data.products[*]'),
			(value, path) => {
				seen.push(path);
				return { masked: value };
			}
		);
		expect(shown).toEqual({
			value: [{ masked: { name: 'Mug' } }, { masked: { name: 'Pen' } }],
			count: 2
		});
		expect('path' in shown).toBe(false);
		expect(seen).toEqual([
			['doc', 'data', 'products', 0],
			['doc', 'data', 'products', 1]
		]);
	});

	it('leaves one match unmasked here: the page masks it as the document it is', () => {
		let called = 0;
		selectShown(shop, [], '$.data', found('$.data'), (v) => {
			called++;
			return v;
		});
		expect(called).toBe(0);
	});

	it('says a query went deeper than the document can be searched', () => {
		const deep = {
			query: '$..a',
			result: { error: { message: 'too deep', deeperThan: 32 } }
		};
		expect(selectShown(shop, [], '$..a', deep, keep)).toEqual({
			deeperThan: 32
		});
	});

	it('shows the whole document for any other failure', () => {
		const failed = {
			query: '$.data[',
			result: { error: { message: 'unexpected end of query' } }
		};
		expect(selectShown(shop, ['x'], '$.data[', failed, keep)).toEqual({
			value: shop,
			path: ['x']
		});
	});
});
