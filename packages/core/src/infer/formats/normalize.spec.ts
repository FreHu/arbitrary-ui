import { describe, expect, it } from 'vitest';
import { parseJson } from '../json';
import { normalize, pairsObject, readPath, shownPath } from './normalize';
import { writtenAt } from '../values/written-digits';

describe('a copy made to replace a wrapper', () => {
	it('keeps the digits its other numbers were written with', () => {
		const doc = parseJson(
			'{"price": 0.123456789012345678901, "count": {"$numberLong": "5"}}'
		);
		const out = normalize(doc) as Record<string, unknown>;
		expect(out).not.toBe(doc);
		expect(out.count).toBe(5);
		expect(writtenAt(out, 'price')).toBe('0.123456789012345678901');
	});
	it('keeps a __proto__ field as a field, never as what the copy inherits', () => {
		const doc = parseJson(
			'{"__proto__": {"admin": true}, "n": 1, "count": {"$numberLong": "5"}}'
		);
		const out = normalize(doc) as Record<string, unknown>;
		expect(out).not.toBe(doc);
		expect(Object.keys(out)).toEqual(['__proto__', 'n', 'count']);
		expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
		expect(out.admin).toBeUndefined();
	});
});

describe('key/value lists', () => {
	it('become an object, whichever pair fields they use', () => {
		expect(
			pairsObject([
				{ name: 'Content-Type', value: 'application/json' },
				{ name: 'Accept', value: '*/*' }
			])
		).toEqual({ 'Content-Type': 'application/json', Accept: '*/*' });
		expect(
			pairsObject([
				{ Key: 'env', Value: 'prod' },
				{ Key: 'team', Value: 'web' }
			])
		).toEqual({ env: 'prod', team: 'web' });
		expect(pairsObject([{ key: 'size', value: { w: 1, h: 2 } }])).toEqual({
			size: { w: 1, h: 2 }
		});
	});
	it('stay a list when a key repeats, an item has more, or a key is not text', () => {
		expect(
			pairsObject([
				{ name: 'Set-Cookie', value: 'a=1' },
				{ name: 'Set-Cookie', value: 'b=2' }
			])
		).toBeUndefined();
		expect(
			pairsObject([
				{
					name: 'Widget',
					value: 30,
					stock: 2
				}
			])
		).toBeUndefined();
		expect(pairsObject([{ key: 7, value: 'x' }])).toBeUndefined();
		expect(pairsObject([{ key: 'a', value: 1 }, 'b'])).toBeUndefined();
	});
	it('a __proto__ key is a field like any other', () => {
		const o = pairsObject([{ key: '__proto__', value: { polluted: true } }])!;
		expect(Object.keys(o)).toEqual(['__proto__']);
		expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
	});
	it('a long list stays a table to sort and filter', () => {
		const many = Array.from({ length: 101 }, (_, i) => ({
			key: `k${i}`,
			value: i
		}));
		expect(pairsObject(many)).toBeUndefined();
	});
	it('are replaced wherever they sit in the document', () => {
		const doc = {
			request: {
				url: 'https://example.com',
				headers: [{ name: 'Accept', value: '*/*' }]
			}
		};
		expect(normalize(doc)).toEqual({
			request: { url: 'https://example.com', headers: { Accept: '*/*' } }
		});
	});
});

describe('paths through the wrappers it replaces', () => {
	const firestore = {
		documents: [
			{
				name: 'projects/shop/databases/(default)/documents/orders/ORD-1',
				fields: {
					customer: { stringValue: 'Jan Novak' },
					items: { integerValue: '1' },
					address: {
						mapValue: { fields: { city: { stringValue: 'Brno' } } }
					}
				},
				createTime: '2026-04-11T06:31:08.263Z'
			}
		]
	};
	const dynamo = { Items: [{ sku: { S: 'A-1' }, qty: { N: '4' } }] };
	const graphql = {
		orders: { edges: [{ node: { id: 1 } }, { node: { id: 2, total: 9 } }] }
	};
	const headers = {
		headers: [
			{ name: 'Accept', value: '*/*' },
			{ name: 'Host', value: 'x.test' }
		]
	};
	const cases: [unknown, (string | number)[], (string | number)[]][] = [
		[firestore, ['documents', 0, 'items'], ['documents', 0, 'fields', 'items']],
		[
			firestore,
			['documents', 0, 'address', 'city'],
			['documents', 0, 'fields', 'address', 'mapValue', 'fields', 'city']
		],
		[firestore, ['documents', 0, 'createTime'], ['documents', 0, 'createTime']],
		[dynamo, ['Items', 0, 'qty'], ['Items', 0, 'qty']],
		[graphql, ['orders', 1, 'total'], ['orders', 'edges', 1, 'node', 'total']],
		[headers, ['headers', 'Host'], ['headers', 1, 'value']]
	];

	it.each(cases)(
		'finds the path as read of a path as shown',
		(doc, shown, read) => {
			expect(readPath(doc, shown)).toEqual(read);
		}
	);

	it.each(cases)(
		'finds the path as shown of a path as read, inside a wrapper too',
		(doc, shown, read) => {
			expect(shownPath(doc, read)).toEqual(shown);
		}
	);

	it('reads a value a wrapper holds as the wrapper, and one made from it as the whole', () => {
		expect(shownPath(dynamo, ['Items', 0, 'qty', 'N'])).toEqual([
			'Items',
			0,
			'qty'
		]);
		expect(
			shownPath(firestore, ['documents', 0, 'fields', 'items', 'integerValue'])
		).toEqual(['documents', 0, 'items']);
		// The id is cut from the name: the rest stays, and the text has the document as far as it goes.
		expect(readPath(firestore, ['documents', 0, 'id'])).toEqual([
			'documents',
			0,
			'id'
		]);
		// A comparison's row, which no file has, stays as given.
		expect(readPath(firestore, ['A-1', 'sku'])).toEqual(['A-1', 'sku']);
	});

	it('leaves a path through no wrapper as it is', () => {
		const plain = { a: [{ b: 1 }] };
		expect(readPath(plain, ['a', 0, 'b'])).toEqual(['a', 0, 'b']);
		expect(shownPath(plain, ['a', 0, 'b'])).toEqual(['a', 0, 'b']);
	});
});
