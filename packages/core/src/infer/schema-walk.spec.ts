import { describe, expect, it } from 'vitest';
import { EACH } from './hints';
import {
	allowedRange,
	allowedValues,
	declaredFields,
	namesFields,
	requiredFields,
	schemaAt,
	takesOthers
} from './schema-walk';

const schema = {
	type: 'object',
	properties: {
		orders: { type: 'array', items: { $ref: '#/$defs/order' } },
		users: {
			type: 'object',
			additionalProperties: { $ref: 'types.json#/$defs/user' }
		},
		note: { anyOf: [{ type: 'string' }, { type: 'null' }] }
	},
	$defs: {
		order: {
			type: 'object',
			required: ['id', 'status'],
			properties: {
				id: { type: 'integer' },
				status: { enum: ['paid', 'shipped', 'refunded', null] },
				amount: { type: 'number', minimum: 0, maximum: 1000 },
				payment: {
					oneOf: [
						{
							title: 'Card',
							properties: {
								method: { const: 'card' },
								last4: { type: 'string' }
							}
						},
						{
							title: 'Transfer',
							properties: {
								method: { const: 'transfer' },
								iban: { type: 'string' }
							}
						}
					]
				},
				channel: {
					oneOf: [{ const: 'web' }, { const: 'store' }]
				}
			},
			additionalProperties: false
		}
	}
};
const files = {
	'types.json': {
		$defs: {
			user: {
				type: 'object',
				properties: { age: { type: 'integer', exclusiveMinimum: 0 } }
			}
		}
	}
};
const at = schemaAt(schema, files);

describe('schemaAt', () => {
	it("follows a list's items and a $ref to what an order says", () => {
		const order = at(['orders', EACH])!;
		expect(declaredFields(order)).toEqual([
			'id',
			'status',
			'amount',
			'payment',
			'channel'
		]);
		expect(requiredFields(order)).toEqual(['id', 'status']);
		expect(namesFields(order)).toBe(true);
		expect(takesOthers(order)).toBe(false);
	});

	it("reads a field's allowed values and range, a list of named consts as values too", () => {
		expect(allowedValues(at(['orders', EACH, 'status'])!)).toEqual([
			'paid',
			'shipped',
			'refunded'
		]);
		expect(allowedValues(at(['orders', EACH, 'channel'])!)).toEqual([
			'web',
			'store'
		]);
		expect(allowedRange(at(['orders', EACH, 'amount'])!)).toEqual({
			min: 0,
			max: 1000
		});
		expect(allowedRange(at(['orders', EACH, 'id'])!)).toBeUndefined();
	});

	it("lists a oneOf's forms, and finds a field one form names", () => {
		const payment = at(['orders', EACH, 'payment'])!;
		expect(payment.forms.map((f) => f.title)).toEqual(['Card', 'Transfer']);
		expect(declaredFields(payment)).toEqual(['method', 'last4', 'iban']);
		expect(at(['orders', EACH, 'payment', 'iban'])?.node).toEqual({
			type: 'string'
		});
		// Each form fixes `method` to one value: the place allows either.
		expect(allowedValues(at(['orders', EACH, 'payment', 'method'])!)).toEqual([
			'card',
			'transfer'
		]);
	});

	it("takes a map's values from additionalProperties, through a $ref into a file beside it", () => {
		const user = at(['users', EACH])!;
		expect(declaredFields(user)).toEqual(['age']);
		expect(allowedRange(at(['users', EACH, 'age'])!)).toEqual({ min: 0 });
		expect(takesOthers(at(['users'])!)).toBe(true);
	});

	it('reads a nullable anyOf as the one form it allows, and says nothing past what the schema names', () => {
		expect(at(['note'])).toEqual({ node: { type: 'string' }, forms: [] });
		expect(at(['orders', EACH, 'nowhere'])).toBeUndefined();
		expect(at(['missing', 'deeper'])).toBeUndefined();
	});
});
