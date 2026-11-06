import { describe, expect, it } from 'vitest';
import { resolveHint } from './hints';
import { schemaHints, schemaHintsOf } from './schema';

const orders = {
	type: 'array',
	items: { $ref: '#/$defs/order' },
	$defs: {
		order: {
			type: 'object',
			properties: {
				id: { type: 'string', title: 'Order ID' },
				status: {
					description: 'Where the order is now',
					oneOf: [
						{ const: 'P', title: 'Paid' },
						{ const: 'S', title: 'Shipped' }
					]
				},
				placedAt: { type: 'string', format: 'date-time' },
				channel: { enum: ['web', 'store'] },
				priority: {
					type: 'string',
					enum: ['lo', 'hi'],
					'x-enumNames': ['Low', 'High']
				},
				site: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
				customer: { $ref: '#/$defs/customer' },
				'odd.key': { title: 'Skipped' }
			}
		},
		customer: {
			allOf: [
				{ properties: { email: { type: 'string', format: 'email' } } },
				{ title: 'Customer' }
			]
		}
	}
};

describe('schemaHintsOf', () => {
	it('reads a schema file, and gives nothing for blank or broken text', () => {
		expect(schemaHintsOf(JSON.stringify(orders))).toEqual(schemaHints(orders));
		expect(schemaHintsOf(undefined)).toBeUndefined();
		expect(schemaHintsOf('  \n')).toBeUndefined();
		expect(schemaHintsOf('{"properties": ')).toBeUndefined();
	});
});

describe('schemaHints', () => {
	const hints = schemaHints(orders);
	const at = (...path: (string | number)[]) =>
		resolveHint(hints, ['*', ...path]);

	it('titles name fields, descriptions explain them', () => {
		expect(at('id')).toEqual({ label: 'Order ID' });
		expect(at('status')?.description).toBe('Where the order is now');
	});
	it('formats and enums settle what inference guesses; named values show their names', () => {
		expect(at('placedAt')).toEqual({ format: 'date' });
		expect(at('channel')).toEqual({ format: 'chip' });
		expect(at('status')).toMatchObject({
			format: 'chip',
			values: { P: 'Paid', S: 'Shipped' }
		});
		expect(at('priority')?.values).toEqual({ lo: 'Low', hi: 'High' });
	});
	it('follows references, merges allOf, reads a nullable field as itself', () => {
		expect(at('site')).toEqual({ format: 'url' });
		expect(at('customer')).toEqual({ label: 'Customer' });
		expect(at('customer', 'email')).toEqual({ format: 'email' });
	});
	it('orders a table’s columns by its properties, without keys a hint path can’t name', () => {
		expect(hints['$'].order).toEqual([
			'id',
			'status',
			'placedAt',
			'channel',
			'priority',
			'site',
			'customer'
		]);
	});
	it('stops where a schema refers back to itself', () => {
		const tree = {
			$ref: '#/$defs/node',
			$defs: {
				node: {
					type: 'object',
					properties: {
						name: { title: 'Name' },
						children: { type: 'array', items: { $ref: '#/$defs/node' } }
					}
				}
			}
		};
		const h = schemaHints(tree);
		expect(h['$.name']).toEqual({ label: 'Name' });
		expect(Object.keys(h).length).toBeLessThan(20);
	});
});
