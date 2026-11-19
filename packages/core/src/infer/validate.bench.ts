import { expect, test } from 'vitest';
import { validate } from './validate';

// Validates the 100k-row orders as the huge example has them, against a schema that checks every field.
const N = 100_000;
const STATUSES = [
	'delivered',
	'shipped',
	'paid',
	'pending',
	'refunded',
	'cancelled'
];
const rows = Array.from({ length: N }, (_, i) => ({
	id: 100000 + i,
	orderNumber: `ORD-2026${String(i + 1).padStart(5, '0')}`,
	customer: `Customer ${i % 997}`,
	city: 'Prague',
	status: STATUSES[i % 6],
	items: 1 + (i % 9),
	amount: ((i * 7919) % 250000) / 100,
	currency: ['EUR', 'CZK', 'USD'][i % 3],
	createdAt: new Date(1_767_225_600_000 + i * 60_000).toISOString(),
	express: i % 3 === 0
}));
const schema = (amountMax: number) => ({
	type: 'array',
	items: {
		type: 'object',
		required: [
			'id',
			'orderNumber',
			'status',
			'amount',
			'currency',
			'createdAt'
		],
		properties: {
			id: { type: 'integer', minimum: 100000 },
			orderNumber: { type: 'string', pattern: '^ORD-\\d{9,10}$' },
			customer: { type: 'string', minLength: 1 },
			city: { type: 'string' },
			status: { enum: STATUSES },
			items: {
				type: 'integer',
				minimum: 1,
				maximum: 10
			},
			amount: {
				type: 'number',
				minimum: 0,
				maximum: amountMax,
				multipleOf: 0.01
			},
			currency: { enum: ['EUR', 'CZK', 'USD'] },
			createdAt: { type: 'string', format: 'date-time' },
			express: { type: 'boolean' }
		}
	}
});

test(`validate ${N} rows`, { timeout: 600_000 }, async ({ bench }) => {
	expect(validate(rows, schema(1e9)).total).toBe(0);
	expect(validate(rows, schema(2000)).total).toBeGreaterThan(10_000);
	const results = await bench.compare(
		bench('every row valid', () => {
			validate(rows, schema(1e9));
		}),
		bench('a fifth of the amounts too high', () => {
			validate(rows, schema(2000));
		})
	);
	expect(results).toBeTruthy();
});
