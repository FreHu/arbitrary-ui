import { describe, expect, it } from 'vitest';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { fieldKind, mergedFieldKind } from './field-kinds';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

const order = {
	orderId: 'ORD-5000',
	name: 'Ann Novak',
	markdownDescription: 'Ships **today**',
	placedAt: '2026-04-13T18:28:47.376Z',
	paid: true,
	status: 'delivered',
	email: 'ann.novak@example.com',
	website: 'https://example.com/orders/5000',
	quantity: 3,
	amount: 387,
	currency: 'EUR',
	deliveryTime: 'PT36H',
	customer: { city: 'Brno', country: 'CZ' },
	tags: ['gift', 'express'],
	notes: null
};

/** Holds each field's kind, as its icon shows it. */
const EXPECTED = {
	orderId: 'id',
	name: 'text',
	markdownDescription: 'markdown',
	placedAt: 'date',
	paid: 'bool',
	status: 'chip',
	email: 'email',
	website: 'link',
	quantity: 'number',
	amount: 'money',
	currency: 'chip',
	deliveryTime: 'duration',
	customer: 'object',
	tags: 'list',
	notes: undefined
};

describe('fieldKind', () => {
	it('reads each field as the viewer formats it, in the object it sits in', () => {
		const kinds = Object.fromEntries(
			Object.entries(order).map(([k, v]) => [
				k,
				fieldKind(k, v, order, FORMAT, undefined)
			])
		);
		expect(kinds).toEqual(EXPECTED);
	});

	it('reads an amount as money only beside its currency', () => {
		expect(fieldKind('amount', 387, { amount: 387 }, FORMAT, undefined)).toBe(
			'number'
		);
	});

	it('gives an empty value no kind', () => {
		for (const empty of [null, undefined, ''])
			expect(fieldKind('notes', empty, {}, FORMAT, undefined)).toBeUndefined();
	});

	it('reads an empty list as a list and an empty object as an object', () => {
		expect(fieldKind('items', [], {}, FORMAT, undefined)).toBe('list');
		expect(fieldKind('meta', {}, {}, FORMAT, undefined)).toBe('object');
	});

	it('reads a list of objects as a list', () => {
		expect(
			fieldKind('lines', [{ sku: 'A' }, { sku: 'B' }], {}, FORMAT, undefined)
		).toBe('list');
	});

	it('follows the options: a field set to show as money is money', () => {
		expect(
			fieldKind('total', 12, {}, FORMAT, { format: 'money', currency: 'EUR' })
		).toBe('money');
	});

	it('names an identifier by the last word of its key', () => {
		expect(fieldKind('customer.id', 'C-12', {}, FORMAT, undefined)).toBe('id');
		expect(fieldKind('productSku', 'X-1', {}, FORMAT, undefined)).toBe('id');
	});
});

describe('mergedFieldKind', () => {
	const fields = structureOf([order, { ...order, notes: 'Leave at the door' }])
		.list!.item.object!.fields;
	const merged = (key: string) =>
		mergedFieldKind(key, fields.get(key)!, FORMAT);

	it('reads a field merged over every place by its first value, as fieldKind reads one', () => {
		for (const key of Object.keys(order).filter(
			(k) => !['customer', 'tags', 'notes'].includes(k)
		))
			expect([key, merged(key)]).toEqual([
				key,
				EXPECTED[key as keyof typeof EXPECTED]
			]);
	});

	it('reads an object as an object and a list of words as a list', () => {
		expect(merged('customer')).toBe('object');
		expect(merged('tags')).toBe('list');
	});

	it('reads a field by its first filled value, skipping the empty ones', () => {
		expect(merged('notes')).toBe('text');
	});

	it('gives a field whose every value is empty no kind', () => {
		const empty = structureOf([{ x: null }, { x: null }]).list!.item.object!
			.fields;
		expect(mergedFieldKind('x', empty.get('x')!, FORMAT)).toBeUndefined();
	});

	it('reads a list of objects as a list', () => {
		const lines = structureOf({ lines: [{ sku: 'A' }] }).object!.fields;
		expect(mergedFieldKind('lines', lines.get('lines')!, FORMAT)).toBe('list');
	});
});
