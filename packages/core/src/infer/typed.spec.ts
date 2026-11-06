import { describe, expect, it } from 'vitest';
import { normalize } from './normalize';
import { NOT_TYPED, typedValue } from './typed';

describe('MongoDB Extended JSON', () => {
	it.each([
		[{ $oid: '65e6f1a2c3b4d5e6f7a8b9c0' }, '65e6f1a2c3b4d5e6f7a8b9c0'],
		[{ $date: '2024-03-05T10:14:00Z' }, '2024-03-05T10:14:00Z'],
		[{ $date: { $numberLong: '1709719200000' } }, '2024-03-06T10:00:00.000Z'],
		[{ $numberDecimal: '1249.90' }, 1249.9],
		[{ $numberLong: '42' }, 42],
		[{ $numberLong: '9007199254740993' }, 9007199254740993n],
		[{ $numberInt: '3' }, 3],
		[{ $numberDouble: 'Infinity' }, Infinity],
		[{ $timestamp: { t: 1709719200, i: 1 } }, '2024-03-06T10:00:00.000Z']
	])('%j reads as %s', (wrapped, value) => {
		expect(typedValue(wrapped)).toEqual(value);
	});
});

describe('DynamoDB', () => {
	it('attribute values, nested in lists and maps', () => {
		const item = {
			id: { S: 'ord-1' },
			total: { N: '1249.90' },
			paid: { BOOL: true },
			note: { NULL: true },
			tags: { SS: ['gift', 'express'] },
			lines: { L: [{ M: { sku: { S: 'A-1' }, qty: { N: '2' } } }] }
		};
		expect(normalize(item)).toEqual({
			id: 'ord-1',
			total: 1249.9,
			paid: true,
			note: null,
			tags: ['gift', 'express'],
			lines: [{ sku: 'A-1', qty: 2 }]
		});
	});
});

describe('Firestore', () => {
	it('documents become records of their unwrapped fields', () => {
		const doc = {
			name: 'projects/shop/databases/(default)/documents/orders/ord-1',
			fields: {
				total: { doubleValue: 1249.9 },
				items: { integerValue: '3' },
				placedAt: { timestampValue: '2024-03-05T10:14:00Z' },
				shipTo: {
					geoPointValue: { latitude: 50.0755, longitude: 14.4378 }
				},
				tags: { arrayValue: { values: [{ stringValue: 'gift' }] } },
				customer: { mapValue: { fields: { name: { stringValue: 'Ann' } } } },
				note: { nullValue: null }
			},
			createTime: '2024-03-05T10:14:01Z',
			updateTime: '2024-03-05T10:20:00Z'
		};
		expect(normalize({ documents: [doc] })).toEqual({
			documents: [
				{
					id: 'ord-1',
					total: 1249.9,
					items: 3,
					placedAt: '2024-03-05T10:14:00Z',
					shipTo: { lat: 50.0755, lng: 14.4378 },
					tags: ['gift'],
					customer: { name: 'Ann' },
					note: null,
					createTime: '2024-03-05T10:14:01Z',
					updateTime: '2024-03-05T10:20:00Z'
				}
			]
		});
	});
});

describe('not type wrappers', () => {
	it('protobuf timestamps read as their moment', () => {
		expect(typedValue({ seconds: '1709719200', nanos: 500000000 })).toBe(
			'2024-03-06T10:00:00.500Z'
		);
	});
	it('a one-field object that only looks like one stays as it is', () => {
		for (const v of [
			{ S: 42 },
			{ N: 'many' },
			{ $oid: 7 },
			{ size: 'M' },
			{ S: 'x', M: 'y' },
			{ fields: { a: 1 } }
		])
			expect(typedValue(v)).toBe(NOT_TYPED);
	});
});
