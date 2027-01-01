import { describe, expect, it } from 'vitest';
import { resolveOptions } from '../aui';
import { formatValue } from '../values';
import { schemaFiles } from './schema-refs';
import { schemaOptions, schemaOptionsOf } from './schema';
import { REST } from '../shape';

describe('references to other files', () => {
	// orders.schema.json beside the data, its definitions split as generated schemas split them.
	const main = {
		type: 'array',
		items: { $ref: 'defs/order.json' }
	};
	const files: Record<string, string> = {
		'defs/order.json': JSON.stringify({
			properties: {
				total: { $ref: 'money.json#/$defs/amount' },
				placed: { $ref: '#/$defs/when' },
				owner: { $ref: '../people.json' }
			},
			$defs: { when: { format: 'date-time', title: 'Placed' } }
		}),
		'defs/money.json': JSON.stringify({
			$defs: { amount: { title: 'Total', description: 'In euros' } }
		}),
		'people.json': JSON.stringify({ title: 'Owner' })
	};
	const read = (path: string) => Promise.resolve(files[path]);

	it('reads the files the references reach, each from where it is referred from', async () => {
		const reached = await schemaFiles(JSON.stringify(main), read);
		expect(Object.keys(reached).sort()).toEqual([
			'defs/money.json',
			'defs/order.json',
			'people.json'
		]);
	});

	it('resolves a pointer inside another file against that file, not the schema', async () => {
		const text = JSON.stringify(main);
		const h = schemaOptionsOf(text, await schemaFiles(text, read))!;
		expect(h['$[].total']).toEqual({ label: 'Total', description: 'In euros' });
		expect(h['$[].placed']).toEqual({ label: 'Placed', format: 'date' });
		expect(h['$[].owner']).toEqual({ label: 'Owner' });
		expect(h.$.columns).toEqual(['total', 'placed', 'owner', REST]);
	});

	it('leaves a file it can’t read, and URLs, unresolved without losing the rest', async () => {
		const text = JSON.stringify({
			properties: {
				a: { $ref: 'missing.json', title: 'A' },
				b: { $ref: 'https://example.com/b.json' },
				c: { title: 'C' }
			}
		});
		const asked: string[] = [];
		const reached = await schemaFiles(text, (p) => {
			asked.push(p);
			return Promise.resolve(undefined);
		});
		expect(asked).toEqual(['missing.json']);
		const h = schemaOptionsOf(text, reached)!;
		expect(h['$.a']).toEqual({ label: 'A' });
		expect(h['$.c']).toEqual({ label: 'C' });
	});

	it('stops at files that refer to each other', async () => {
		const loop: Record<string, string> = {
			'a.json': '{ "properties": { "b": { "$ref": "b.json" } } }',
			'b.json': '{ "title": "B", "properties": { "a": { "$ref": "a.json" } } }'
		};
		const text = '{ "$ref": "a.json" }';
		const reached = await schemaFiles(text, (p) => Promise.resolve(loop[p]));
		expect(Object.keys(reached).sort()).toEqual(['a.json', 'b.json']);
		expect(schemaOptionsOf(text, reached)!['$.b']).toEqual({ label: 'B' });
	});
});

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

describe('schemaOptionsOf', () => {
	it('reads a schema file, and gives nothing for blank or broken text', () => {
		expect(schemaOptionsOf(JSON.stringify(orders))).toEqual(
			schemaOptions(orders)
		);
		expect(schemaOptionsOf(undefined)).toBeUndefined();
		expect(schemaOptionsOf('  \n')).toBeUndefined();
		expect(schemaOptionsOf('{"properties": ')).toBeUndefined();
	});
});

describe('what a schema fixes about a value', () => {
	const of = (field: Record<string, unknown>) =>
		schemaOptions({ properties: { f: field } })['$.f'];

	it('decimals: none for an integer, as many as multipleOf has', () => {
		expect(of({ type: 'integer' })).toEqual({ decimals: 0 });
		expect(of({ type: 'number', multipleOf: 0.01 })).toEqual({ decimals: 2 });
		expect(of({ type: 'number', multipleOf: 0.25 })).toEqual({ decimals: 2 });
		expect(of({ type: 'integer', multipleOf: 5 })).toEqual({ decimals: 0 });
		expect(of({ type: 'number', multipleOf: 1e-9 })).toBeUndefined();
		expect(of({ type: 'number' })).toBeUndefined();
	});

	it('a range for color scales from both bounds, exclusive ones too; one bound alone sets none', () => {
		expect(
			of({
				type: 'number',
				minimum: 1,
				maximum: 5
			})
		).toEqual({
			range: [1, 5]
		});
		expect(
			of({
				type: 'number',
				exclusiveMinimum: 0,
				exclusiveMaximum: 1
			})
		).toEqual({ range: [0, 1] });
		expect(of({ type: 'number', minimum: 0 })).toBeUndefined();
		expect(
			of({
				type: 'number',
				minimum: 5,
				maximum: 5
			})
		).toBeUndefined();
	});

	it('an ISO duration, an image or markdown in a string', () => {
		expect(of({ type: 'string', format: 'duration' })).toEqual({
			format: 'duration'
		});
		expect(
			of({
				type: 'string',
				contentEncoding: 'base64',
				contentMediaType: 'image/png'
			})
		).toEqual({ format: 'image' });
		expect(
			of({ type: 'string', contentMediaType: 'text/markdown; charset=utf-8' })
		).toEqual({ format: 'markdown' });
		expect(
			of({ type: 'string', contentMediaType: 'application/pdf' })
		).toBeUndefined();
	});

	it('an integer stays what its values are: an epoch time still reads as a date', () => {
		const fieldOptions = of({ type: 'integer' });
		const parent = { createdAt: 1700000000 };
		expect(
			formatValue('createdAt', 1700000000, parent, {}, fieldOptions).kind
		).toBe('date');
		expect(formatValue('items', 3.0, { items: 3 }, {}, fieldOptions).text).toBe(
			'3'
		);
	});
});

describe('schemaOptions', () => {
	const auiOptions = schemaOptions(orders);
	const at = (...path: (string | number)[]) =>
		resolveOptions(auiOptions, ['*', ...path]);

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
	it('shows the names of allowed words however many there are, as chips only a short list', () => {
		const codes = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);
		const names = (n: number) =>
			Object.fromEntries(codes(n).map((c) => [c, c.toUpperCase()]));
		const said = (country: unknown) =>
			resolveOptions(schemaOptions({ properties: { country } }), ['country']);
		const listed = [
			(n: number) => ({
				oneOf: codes(n).map((c) => ({ const: c, title: c.toUpperCase() }))
			}),
			(n: number) => ({
				enum: codes(n),
				'x-enumNames': codes(n).map((c) => c.toUpperCase())
			})
		];
		for (const country of listed) {
			expect(said(country(20))).toEqual({ format: 'chip', values: names(20) });
			expect(said(country(21))).toEqual({ format: 'text', values: names(21) });
		}
		expect(said({ enum: codes(21) })).toBeUndefined();
	});
	it('follows references, merges allOf, reads a nullable field as itself', () => {
		expect(at('site')).toEqual({ format: 'link' });
		expect(at('customer')).toEqual({ label: 'Customer' });
		expect(at('customer', 'email')).toEqual({ format: 'email' });
	});
	it('orders a table’s columns by its properties, without keys an option path can’t name', () => {
		expect(auiOptions['$'].columns).toEqual([
			'id',
			'status',
			'placedAt',
			'channel',
			'priority',
			'site',
			'customer',
			REST
		]);
	});
	it('reads the fields of each form a oneOf allows, without naming the value by a form’s title', () => {
		const h = schemaOptions({
			properties: {
				method: {
					title: 'Payment method',
					oneOf: [
						{
							title: 'Card',
							properties: { last4: { title: 'Last four digits' } }
						},
						{
							title: 'Bank transfer',
							properties: { iban: { title: 'IBAN' } }
						}
					]
				}
			}
		});
		expect(h['$.method']).toEqual({ label: 'Payment method' });
		expect(h['$.method.last4']).toEqual({ label: 'Last four digits' });
		expect(h['$.method.iban']).toEqual({ label: 'IBAN' });
	});
	it('a field the forms describe differently takes what they agree on, not one form’s word for it', () => {
		const h = schemaOptions({
			oneOf: [
				{
					properties: {
						amount: { title: 'Amount', multipleOf: 0.01 },
						order: { title: 'Order' }
					}
				},
				{
					properties: {
						amount: { title: 'Refunded', multipleOf: 0.01 },
						order: { title: 'Order' }
					}
				}
			]
		});
		expect(h['$.amount']).toEqual({ decimals: 2 });
		expect(h['$.order']).toEqual({ label: 'Order' });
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
		const h = schemaOptions(tree);
		expect(h['$.name']).toEqual({ label: 'Name' });
		expect(Object.keys(h).length).toBeLessThan(20);
	});
});
