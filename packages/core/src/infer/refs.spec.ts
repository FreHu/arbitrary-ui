import { describe, expect, it } from 'vitest';
import { normalizeRefs, pointerSegments, refOf, resolveRef } from './refs';

const openapi = {
	paths: {
		'/orders': { get: { schema: { $ref: '#/components/schemas/Order' } } }
	},
	components: { schemas: { Order: { type: 'object' }, 'a/b': { x: 1 } } }
};

describe('JSON Pointer refs', () => {
	it('splits a fragment per RFC 6901, decoding ~1, ~0 and percent escapes', () => {
		expect(pointerSegments('#/paths/~1orders/get')).toEqual([
			'paths',
			'/orders',
			'get'
		]);
		expect(pointerSegments('#/a~0b/c%20d')).toEqual(['a~b', 'c d']);
		expect(pointerSegments('#')).toEqual([]);
		expect(pointerSegments('other.json#/x')).toBeUndefined();
	});
	it('resolves within the document, or says it is missing', () => {
		const ok = resolveRef('#/components/schemas/Order', openapi, new Map());
		expect(ok).toMatchObject({
			found: true,
			value: { type: 'object' },
			label: 'Order'
		});
		expect(
			resolveRef('#/components/schemas/a~1b', openapi, new Map()).value
		).toEqual({
			x: 1
		});
		expect(
			resolveRef('#/components/schemas/Nope', openapi, new Map())
		).toMatchObject({
			found: false,
			label: 'Nope'
		});
		expect(resolveRef('common.yaml#/Error', openapi, new Map())).toMatchObject({
			found: false,
			external: true
		});
	});
	it('an object that is only a $ref is a reference; one with siblings is not', () => {
		expect(refOf({ $ref: '#/a' })).toBe('#/a');
		expect(refOf({ $ref: '#/a', description: 'x' })).toBeUndefined();
	});
});

describe('.NET preserved references', () => {
	const doc = {
		$id: '1',
		customer: { $id: '2', name: 'Ann' },
		orders: {
			$id: '3',
			$values: [
				{
					$id: '4',
					total: 10,
					customer: { $ref: '2' }
				},
				{
					$id: '5',
					total: 20,
					customer: { $ref: '2' }
				}
			]
		}
	};
	const { value, ids } = normalizeRefs(doc);

	it('unwraps $values into plain lists and indexes every $id', () => {
		const v = value as { orders: unknown[] };
		expect(Array.isArray(v.orders)).toBe(true);
		expect(v.orders).toHaveLength(2);
		expect([...ids.keys()].sort()).toEqual(['1', '2', '3', '4', '5']);
	});
	it('a $ref finds the object its $id named', () => {
		expect(resolveRef('2', value, ids)).toMatchObject({
			found: true,
			value: { name: 'Ann' },
			label: '#2'
		});
	});
	it('leaves the original alone, and documents without .NET ids uncopied', () => {
		expect(Array.isArray(doc.orders)).toBe(false);
		const schema = {
			$id: 'https://example.com/person.schema.json',
			type: 'object'
		};
		expect(normalizeRefs(schema).value).toBe(schema);
	});
});
