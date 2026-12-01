import { describe, expect, it } from 'vitest';
import { fileRef, normalizeRefs, refOf, resolveRef } from './refs';
import { pointerSegments, valueAtPointer } from '../guards';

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
			external: true,
			file: { path: 'common.yaml', pointer: ['Error'] }
		});
	});
	it('a place this document lacks is missing here, not in another file', () => {
		for (const ref of ['#/components/schemas/Nope', '#Order', 'Order'])
			expect(resolveRef(ref, openapi, new Map())).toMatchObject({
				found: false,
				external: false
			});
		expect(resolveRef('#Order', openapi, new Map()).label).toBe('#Order');
	});
	it('reads a reference to a file in the folder as the file and the place in it', () => {
		expect(fileRef('./defs/common.json#/$defs/Money')).toEqual({
			path: 'defs/common.json',
			pointer: ['$defs', 'Money']
		});
		expect(fileRef('schemas/a/../order.yaml')).toEqual({
			path: 'schemas/order.yaml',
			pointer: []
		});
		expect(fileRef('my%20defs.json#/x')).toEqual({
			path: 'my defs.json',
			pointer: ['x']
		});
		// Not a file beside it: a place here, a URL, an absolute path, an anchor no pointer reaches.
		for (const ref of [
			'#/x',
			'1',
			'https://example.com/a.json#/x',
			'/etc/a.json',
			'common.json#Money'
		])
			expect(fileRef(ref)).toBeUndefined();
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
	it('leaves the original alone, and documents without ids uncopied', () => {
		expect(Array.isArray(doc.orders)).toBe(false);
		const schema = {
			$id: 'https://example.com/person.schema.json',
			type: 'object'
		};
		expect(normalizeRefs(schema).value).toBe(schema);
	});
});

describe('JSON-LD node references', () => {
	// The shape of a page's schema.org block as SEO plugins write it: one @graph, nodes naming
	// each other by @id.
	const site = 'https://example.com/';
	const doc = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${site}#org`,
				name: 'Acme'
			},
			{
				'@type': 'WebPage',
				'@id': `${site}about`,
				publisher: { '@id': `${site}#org` },
				about: { '@id': 'https://www.wikidata.org/wiki/Q42' }
			}
		]
	};
	const { value, ids } = normalizeRefs(doc);

	it('an object that is only an @id refers to a node; one with more is the node', () => {
		expect(refOf({ '@id': '#org' })).toBe('#org');
		expect(refOf({ '@id': '#org', name: 'Acme' })).toBeUndefined();
		expect(refOf({ '@id': 3 })).toBeUndefined();
	});
	it('indexes each node by its @id', () => {
		expect([...ids.keys()]).toEqual([`${site}#org`, `${site}about`]);
		expect(resolveRef(`${site}#org`, value, ids)).toMatchObject({
			found: true,
			value: { name: 'Acme' },
			label: `${site}#org`
		});
	});
	it('an @id the document has no node for is external', () => {
		expect(
			resolveRef('https://www.wikidata.org/wiki/Q42', value, ids)
		).toMatchObject({ found: false, external: true });
	});
	it('a node written twice is found where it is first written', () => {
		const twice = normalizeRefs([
			{ '@id': '#a', name: 'first' },
			{ '@id': '#a', name: 'second' }
		]);
		expect(resolveRef('#a', twice.value, twice.ids).value).toMatchObject({
			name: 'first'
		});
	});

	it('reads %2F in a fragment as a separator and a stray % as written, for every caller', () => {
		expect(pointerSegments('#/a%2Fb')).toEqual(['a', 'b']);
		expect(pointerSegments('#/a~1b')).toEqual(['a/b']);
		expect(pointerSegments('#/50%')).toEqual(['50%']);
		const doc = {
			a: { b: 1 },
			'a/b': 2,
			'50%': 3
		};
		expect(resolveRef('#/a%2Fb', doc, new Map())).toMatchObject({ value: 1 });
		expect(resolveRef('#/a~1b', doc, new Map())).toMatchObject({ value: 2 });
		expect(resolveRef('#/50%', doc, new Map())).toMatchObject({ value: 3 });
	});

	it('finds no inherited key', () => {
		expect(valueAtPointer({}, ['constructor'])).toBeUndefined();
		expect(valueAtPointer({}, ['__proto__'])).toBeUndefined();
		expect(valueAtPointer([1], ['length'])).toBeUndefined();
		expect(valueAtPointer([1, 2], ['1'])).toEqual({ value: 2 });
		expect(valueAtPointer({ a: undefined }, ['a'])).toEqual({
			value: undefined
		});
	});
});

describe("Apollo's normalized cache", () => {
	// The shape lego.com's Next.js state carries under pageProps.__APOLLO_STATE__.
	const cache = {
		ROOT_QUERY: {
			__typename: 'Query',
			'product({"slug":"falcon"})': { __ref: 'Product:75192' }
		},
		'Product:75192': {
			__typename: 'Product',
			name: 'Millennium Falcon',
			theme: { __ref: 'Theme:star-wars' }
		},
		'Theme:star-wars': { __typename: 'Theme', name: 'Star Wars' }
	};

	it('an object that is only a __ref refers to an object of the cache by its key', () => {
		const { value, ids } = normalizeRefs({ props: { apollo: cache } });
		expect(refOf({ __ref: 'Product:75192' })).toBe('Product:75192');
		expect(resolveRef('Theme:star-wars', value, ids)).toMatchObject({
			found: true,
			value: { name: 'Star Wars' },
			label: 'Theme:star-wars'
		});
	});
});
