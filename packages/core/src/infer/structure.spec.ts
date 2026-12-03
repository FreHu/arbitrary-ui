import { describe, expect, it } from 'vitest';
import { sampleSize } from './sample.svelte';
import {
	readInPart,
	sameKind,
	structureOf,
	type ObjectShape
} from './structure';

describe('a field’s range', () => {
	it('keeps integers past 2^53 exact and leaves NaN out', () => {
		const values = structureOf(
			[12345678901234567891n, NaN, 5, 12345678901234567890n].map((a) => ({
				a
			}))
		).list!.item.object!.fields.get('a')!.values;
		expect([values.min, values.max]).toEqual([5, 12345678901234567891n]);
	});
});

describe('reading part of a long list', () => {
	const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));

	it('walks the first items of a long list but counts them all', () => {
		const root = structureOf(rows(sampleSize() + 10));
		const list = root.list!;
		expect(list.items).toBe(sampleSize() + 10);
		expect(list.item.object!.count).toBe(sampleSize());
		expect(list.item.object!.fields.get('id')!.values.max).toBe(
			sampleSize() - 1
		);
		expect(readInPart(root)).toBe(true);
	});

	it('reads a list no longer than the sample whole', () => {
		expect(readInPart(structureOf(rows(sampleSize())))).toBe(false);
	});

	it('shares the sample among the lists merged into one shape', () => {
		const groups = Array.from({ length: 4 }, () => rows(sampleSize() / 2));
		const inner = structureOf(groups).list!.item.list!;
		expect(inner.items).toBe(sampleSize() * 2);
		expect(inner.read).toBe(sampleSize());
	});
});

describe('structureOf', () => {
	it('merges a list of objects into one shape, counting what fills each field', () => {
		const root = structureOf({
			orders: [
				{
					id: 1,
					status: 'paid',
					note: 'gift'
				},
				{ id: 2, status: 'paid' },
				{
					id: 3,
					status: 'shipped',
					note: null
				}
			]
		});
		const orders = root.object!.fields.get('orders')!.list!;
		expect(orders).toMatchObject({
			count: 1,
			items: 3,
			minLength: 3
		});
		const item = orders.item.object!;
		expect(item.count).toBe(3);
		expect([...item.fields.keys()]).toEqual(['id', 'status', 'note']);
		const id = item.fields.get('id')!;
		expect(id.count).toBe(3);
		expect(id.values).toMatchObject({
			number: 3,
			min: 1,
			max: 3
		});
		expect([...item.fields.get('status')!.values.top!]).toEqual([
			['paid', 2],
			['shipped', 1]
		]);
		// In two of three orders, once as null.
		expect(item.fields.get('note')).toMatchObject({
			count: 2,
			values: { string: 1, null: 1 }
		});
	});

	it('keeps the first value that is not null, with the object it sits in, through a merge too', () => {
		const first = { amount: null, currency: 'EUR' };
		const second = { amount: 12.5, currency: 'EUR' };
		const root = structureOf({ lines: [first, second] });
		const item = root.object!.fields.get('lines')!.list!.item.object!;
		expect(item.fields.get('amount')!.values.sample).toEqual({
			value: 12.5,
			parent: second
		});
		expect(item.fields.get('amount')!.values.sample!.parent).toBe(second);
		expect(item.fields.get('currency')!.values.sample!.parent).toBe(first);
		// Many keys of the same kind fold into one map: its values keep a sample.
		const many = Object.fromEntries(
			Array.from({ length: 40 }, (_, i) => [`user-${i}`, { age: 20 + i }])
		);
		const map = structureOf(many).map!;
		expect(map.value.object!.fields.get('age')!.values.sample).toEqual({
			value: 20,
			parent: many['user-0']
		});
	});

	it('merges nested lists across every item, and keeps a field that is sometimes a list', () => {
		const root = structureOf([
			{ lines: [{ sku: 'a' }, { sku: 'b' }], tags: 'x' },
			{ lines: [{ sku: 'c', qty: 2 }], tags: ['y', 'z'] }
		]);
		const item = root.list!.item.object!;
		const lines = item.fields.get('lines')!.list!;
		expect(lines).toMatchObject({
			count: 2,
			items: 3,
			minLength: 1,
			maxLength: 2
		});
		expect(lines.item.object!.fields.get('qty')!.count).toBe(1);
		const tags = item.fields.get('tags')!;
		expect(tags.values.string).toBe(1);
		expect(tags.list!.items).toBe(2);
	});

	it('reads an object of many keys holding objects as a map, not as fields', () => {
		const paths = Object.fromEntries(
			Array.from({ length: 100 }, (_, i) => [
				`/items/${i}`,
				{ get: { summary: `s${i}` } }
			])
		);
		const root = structureOf({ openapi: '3.1.0', paths });
		const map = root.object!.fields.get('paths')!.map!;
		expect(map).toMatchObject({
			keys: 100,
			sampleKeys: ['/items/0', '/items/1', '/items/2', '/items/3', '/items/4']
		});
		expect(map.value.object!.fields.get('get')!.object!.count).toBe(100);
		// A small object stays an object.
		expect(
			(root.object as ObjectShape).fields.get('openapi')!.values.string
		).toBe(1);
	});

	it('folds objects into a map when only merged they have many keys, each in few of them', () => {
		// As OpenAPI's schemas: each has a few properties, a thousand schemas have thousands.
		const schemas = Object.fromEntries(
			Array.from({ length: 1000 }, (_, i) => [
				`Schema${i}`,
				{
					type: 'object',
					properties: Object.fromEntries(
						Array.from({ length: 4 }, (_, j) => [
							`prop${i * 4 + j}`,
							{ type: 'string', maxLength: j }
						])
					)
				}
			])
		);
		const root = structureOf({ components: { schemas } });
		const schema = root
			.object!.fields.get('components')!
			.object!.fields.get('schemas')!.map!.value.object!;
		const properties = schema.fields.get('properties')!;
		expect(properties.object).toBeUndefined();
		expect(properties.map).toMatchObject({ count: 1000, keys: 4000 });
		const property = properties.map!.value.object!;
		expect(property.count).toBe(4000);
		expect(property.fields.get('maxLength')!.values).toMatchObject({
			number: 4000,
			min: 0,
			max: 3
		});
	});

	it('tells a tree node among its children, and a schema inside a schema, as the same kind', () => {
		const node = (depth: number): object => ({
			id: depth,
			name: `n${depth}`,
			children: depth ? [node(depth - 1)] : []
		});
		const top = structureOf(node(3)).object!;
		const child = top.fields.get('children')!.list!.item.object!;
		expect(sameKind(top, child)).toBe(true);

		const schema = structureOf({
			type: 'object',
			description: 'An order',
			properties: {
				customer: { type: 'object', description: 'Who ordered' }
			}
		}).object!;
		const property = schema.fields
			.get('properties')!
			.object!.fields.get('customer')!.object!;
		expect(sameKind(schema, property)).toBe(true);
	});

	it('keeps objects that share only a field apart', () => {
		const order = structureOf({
			id: 1,
			name: 'order',
			customer: {
				id: 7,
				email: 'a@b.c',
				phone: '1',
				address: 'x'
			}
		}).object!;
		expect(sameKind(order, order.fields.get('customer')!.object!)).toBe(false);
	});

	it('stops counting values past a few hundred different ones', () => {
		const root = structureOf(
			Array.from({ length: 1000 }, (_, i) => ({ id: `id-${i}` }))
		);
		const id = root.list!.item.object!.fields.get('id')!.values;
		expect(id.many).toBe(true);
		expect(id.top).toBeUndefined();
		expect(id).toMatchObject({
			string: 1000,
			minLength: 4,
			maxLength: 6
		});
	});

	it('walks a document nested thousands of levels deep', () => {
		let deep: unknown = 'bottom';
		for (let i = 0; i < 10_000; i++) deep = { next: deep };
		let field = structureOf(deep);
		let depth = 0;
		while (field.object) {
			field = field.object.fields.get('next')!;
			depth++;
		}
		expect(depth).toBe(10_000);
		expect(field.values.string).toBe(1);
	});
});
