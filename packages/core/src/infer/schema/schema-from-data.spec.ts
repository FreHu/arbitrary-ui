import { describe, expect, it } from 'vitest';
import {
	MAX_LEVELS,
	schemaFromData,
	type JsonSchema
} from './schema-from-data';
import { validate } from './validate';

const STATUSES = ['paid', 'shipped', 'delivered', 'cancelled'];

/** Builds `n` orders, each field filled the same way, with `change` laying mistakes over them. */
function orders(
	n: number,
	change: (rows: Record<string, unknown>[]) => void = () => {}
) {
	const rows: Record<string, unknown>[] = [];
	for (let i = 0; i < n; i++)
		rows.push({
			id: i + 1,
			email: `user${i}@example.com`,
			status: STATUSES[i % STATUSES.length],
			amount: ((i * 37) % 900) + 0.99,
			placed: new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString(),
			day: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000)
				.toISOString()
				.slice(0, 10),
			site: `https://shop.example.com/o/${i}`,
			...(i % 3 === 0 ? { coupon: 'SPRING' } : {})
		});
	change(rows);
	return rows;
}

const fieldsOf = (schema: JsonSchema) =>
	(schema.items as JsonSchema).properties as Record<string, JsonSchema>;
const requiredOf = (schema: JsonSchema) =>
	(schema.items as JsonSchema).required as string[];

/** Lists the places where the data breaks its own schema: one per value, however many keywords it fails. */
function breaks(value: unknown, schema: JsonSchema) {
	const { errors } = validate(value, schema, {}, 100_000);
	return new Set(errors.map((e) => JSON.stringify(e.path))).size;
}

describe('schemaFromData', () => {
	it('describes a __proto__ field as a property like any other', () => {
		const data = JSON.parse(
			'[{"__proto__": 1, "a": 2}, {"__proto__": 3, "a": 4}]'
		);
		const props = fieldsOf(schemaFromData(data).schema);
		expect(Object.keys(props)).toEqual(['__proto__', 'a']);
		expect(Object.hasOwn(props, '__proto__')).toBe(true);
	});

	it('writes types, formats, enums and required fields, each saying what it rests on', () => {
		const data = orders(1000);
		const { schema, exceptions } = schemaFromData(data);
		expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
		expect(schema.type).toBe('array');
		const f = fieldsOf(schema);
		expect(f.id).toEqual({
			$comment: 'In all 1,000 items. All are whole numbers',
			type: 'integer'
		});
		expect(f.amount.type).toBe('number');
		expect(f.email.format).toBe('email');
		expect(f.placed).toMatchObject({ type: 'string', format: 'date-time' });
		expect(f.day.format).toBe('date');
		expect(f.site.format).toBe('uri');
		expect(f.status).toEqual({
			$comment: 'In all 1,000 items. 4 values',
			type: 'string',
			enum: ['paid', 'shipped', 'delivered', 'cancelled']
		});
		expect(f.coupon.$comment).toBe('In 334 of 1,000 items');
		expect(requiredOf(schema)).toEqual([
			'id',
			'email',
			'status',
			'amount',
			'placed',
			'day',
			'site'
		]);
		expect(exceptions).toBe(0);
		expect(breaks(data, schema)).toBe(0);
	});

	it('allows a fraction where 0 and 1 are all there is, but not in an ID', () => {
		const { schema } = schemaFromData([
			{ score: 1, retries: 2, employeeId: 1 },
			{ score: 0, retries: 0, employeeId: 0 }
		]);
		expect(fieldsOf(schema)).toEqual({
			score: {
				$comment:
					'In all 2 items. All are 0 or 1, so fractions are allowed too',
				type: 'number'
			},
			retries: {
				$comment: 'In all 2 items. All are whole numbers',
				type: 'integer'
			},
			employeeId: {
				$comment: 'In all 2 items. All are whole numbers',
				type: 'integer'
			}
		});
	});

	it('allows a fraction in money and percentages, except where the smallest unit is counted', () => {
		const typeOf = (order: Record<string, unknown>, field: string) =>
			(schemaFromData(order).schema.properties as Record<string, JsonSchema>)[
				field
			].type;
		expect(typeOf({ total: 52, currency: 'EUR' }, 'total')).toBe('number');
		expect(typeOf({ total: 52 }, 'total')).toBe('integer');
		expect(typeOf({ passPercent: 75 }, 'passPercent')).toBe('number');
		expect(typeOf({ price_cents: 5200, currency: 'EUR' }, 'price_cents')).toBe(
			'integer'
		);
		expect(typeOf({ total: 5200, currency: 'JPY' }, 'total')).toBe('integer');
	});

	it('takes a rare exception for a mistake: the schema holds, the comment records it', () => {
		const data = orders(1000, (rows) => {
			delete rows[10].email;
			rows[20].amount = null;
			rows[30].status = 'shiped';
			rows[40].amount = '12.50';
			rows[50].placed = 'yesterday';
		});
		const { schema, exceptions } = schemaFromData(data);
		const f = fieldsOf(schema);
		expect(requiredOf(schema)).toContain('email');
		expect(f.email.$comment).toBe(
			'1 of 1,000 items lacks it. All 999 fit email'
		);
		expect(f.amount).toEqual({
			$comment: 'In all 1,000 items. Exceptions: 1 null, 1 string ("12.50")',
			type: 'number'
		});
		expect(f.status.enum).toEqual([
			'paid',
			'shipped',
			'cancelled',
			'delivered'
		]);
		expect(f.status.$comment).toBe(
			'In all 1,000 items. 4 values, and 1 other ("shiped")'
		);
		expect(f.placed.$comment).toBe(
			`In all 1,000 items. 999 fit date-time, and 1 doesn't ("yesterday")`
		);
		// Validating the data against its own schema flags the mistakes, and only them.
		expect(exceptions).toBe(5);
		expect(breaks(data, schema)).toBe(5);
	});

	it('bends to what more than a rare few values do', () => {
		const data = orders(1000, (rows) => {
			for (const i of [10, 11]) delete rows[i].email;
			for (const i of [20, 21]) rows[i].amount = null;
		});
		const { schema, exceptions } = schemaFromData(data);
		expect(requiredOf(schema)).not.toContain('email');
		expect(fieldsOf(schema).email.$comment).toBe(
			'In 998 of 1,000 items. All fit email'
		);
		expect(fieldsOf(schema).amount.type).toEqual(['number', 'null']);
		expect(exceptions).toBe(0);
		expect(breaks(data, schema)).toBe(0);
	});

	it('allows no exceptions under 1,000 values: one missing field in 100 items is optional', () => {
		const data = orders(100, (rows) => delete rows[5].email);
		const { schema } = schemaFromData(data);
		expect(requiredOf(schema)).not.toContain('email');
	});

	it('allows any value where every one is null', () => {
		const always = {
			$comment: 'Always null here, so any value is allowed'
		};
		const { schema } = schemaFromData({ nextPage: null, errors: [null, null] });
		expect(schema.properties).toEqual({
			nextPage: always,
			errors: { type: 'array', items: always }
		});
	});

	it('makes no enum of names, long text, one value, or too few rows', () => {
		const products = ['Running Shoes', 'Water Bottle', 'Desk Lamp'];
		const rows = Array.from({ length: 200 }, (_, i) => ({
			name: products[i % 3],
			note: `${'A long free text note, longer than any category name '}${i % 3}`,
			host: 'web1',
			level: ['info', 'warn'][i % 2]
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		expect(f.name.enum).toBeUndefined();
		expect(f.note.enum).toBeUndefined();
		expect(f.host.enum).toBeUndefined();
		expect(f.level.enum).toEqual(['info', 'warn']);
		const few = fieldsOf(schemaFromData(rows.slice(0, 49)).schema);
		expect(few.level.enum).toBeUndefined();
	});

	it('makes no enum of people, however few a file holds; a short list of places still is one', () => {
		const people = ['Ann Berg', 'Jan Novak', 'Bob Silva', 'Eva Horvat'];
		const cities = ['New York', 'Prague', 'Vienna'];
		const rows = Array.from({ length: 60 }, (_, i) => ({
			customer: people[i % 4],
			ticketAssignee: people[(i + 1) % 4],
			city: cities[i % 3]
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		expect(f.customer.enum).toBeUndefined();
		expect(f.ticketAssignee.enum).toBeUndefined();
		expect(f.city.enum).toEqual(['New York', 'Prague', 'Vienna']);
	});

	it("makes no enum of a log's messages, paths, URLs, threads or loggers, however few a sample holds", () => {
		const rows = Array.from({ length: 120 }, (_, i) => ({
			level: ['info', 'warn', 'error'][i % 3],
			msg: ['request completed', 'slow request', 'payment provider timed out'][
				i % 3
			],
			errorMessage: ['timed out', 'refused'][i % 2],
			path: ['/api/orders', '/api/cart', '/health'][i % 3],
			callback: ['https://shop.test/a', 'https://shop.test/b'][i % 2],
			thread: `http-nio-8080-exec-${i % 4}`,
			logger: ['c.e.shop.OrderController', 'c.e.shop.CartService'][i % 2],
			server: ['api.example.com', 'web.example.com'][i % 2],
			region: ['eu-central', 'us-east'][i % 2]
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		for (const k of [
			'msg',
			'errorMessage',
			'path',
			'callback',
			'thread',
			'logger',
			'server'
		])
			expect(f[k].enum, k).toBeUndefined();
		// Categories still are: a level, a region.
		expect(f.level.enum).toEqual(['info', 'warn', 'error']);
		expect(f.region.enum).toEqual(['eu-central', 'us-east']);
	});

	it('makes no enum of codes, of who did something, or of a separator line', () => {
		const rows = Array.from({ length: 120 }, (_, i) => ({
			responseCode: ['200', '400'][i % 2],
			upd_by: ['batch', 'jnovak', 'pkral'][i % 3],
			createdBy: ['batch', 'jnovak'][i % 2],
			exclusive: ['N', 'S', '-------------------------'][i % 3],
			status: STATUSES[i % 4],
			currency: ['EUR', 'CZK'][i % 2],
			country: ['CZ', 'SK', 'AT'][i % 3],
			op: ['+', '-', ' '][i % 3]
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		for (const k of ['responseCode', 'upd_by', 'createdBy', 'exclusive'])
			expect(f[k].enum, k).toBeUndefined();
		expect(f.status.enum).toEqual(STATUSES);
		expect(f.currency.enum).toEqual(['EUR', 'CZK']);
		expect(f.country.enum).toEqual(['CZ', 'SK', 'AT']);
		expect(f.op.enum).toEqual(['+', '-', ' ']);
	});

	it('gives an ID that looks like a date no format', () => {
		const rows = [
			{ Library_ID: '2017-01-20', day: '2017-01-20' },
			{ Library_ID: '2017-01-20', day: '2017-01-21' }
		];
		const f = fieldsOf(schemaFromData(rows).schema);
		expect(f.Library_ID.format).toBeUndefined();
		expect(f.day.format).toBe('date');
	});

	it('makes no enum past twelve values, nor of identifiers or dates', () => {
		const rows = Array.from({ length: 500 }, (_, i) => ({
			category: `c${i % 13}`,
			sku: `SKU-${i % 4}`,
			day: `2026-01-0${(i % 5) + 1}`
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		expect(f.category.enum).toBeUndefined();
		expect(f.sku.enum).toBeUndefined();
		expect(f.day).toMatchObject({ format: 'date' });
		expect(f.day.enum).toBeUndefined();
	});

	it('reads an object keyed by name as a map of one schema', () => {
		const locales = {
			'cs-CZ': { language: 'Czech', speakers: 10_700_000 },
			'de-DE': { language: 'German', speakers: 95_000_000 },
			'pl-PL': {
				language: 'Polish',
				speakers: 38_000_000,
				rtl: false
			}
		};
		const { schema } = schemaFromData(locales);
		expect(schema.properties).toBeUndefined();
		expect(schema.additionalProperties).toMatchObject({
			type: 'object',
			properties: {
				language: { type: 'string' },
				speakers: { type: 'integer' },
				rtl: { type: 'boolean' }
			},
			required: ['language', 'speakers']
		});
	});

	it('keeps the names of fields whose values are wrapped by their type', () => {
		const texts = [
			'id',
			'customer',
			'status',
			'city',
			'note',
			'ref',
			'carrier'
		];
		const items = Array.from({ length: 3 }, () => ({
			...Object.fromEntries(texts.map((k) => [k, { S: 'a' }])),
			total: { N: '52' },
			lines: { N: '2' },
			express: { BOOL: true }
		}));
		const f = fieldsOf(schemaFromData(items).schema);
		expect(Object.keys(f)).toEqual([...texts, 'total', 'lines', 'express']);
		expect(f.id).toMatchObject({
			properties: { S: { type: 'string' } },
			required: ['S']
		});
	});

	it('describes a map inside a map, many levels deep, in the time its size takes', () => {
		const leaf = { a: { x: 1 }, b: { x: 2 }, c: { x: 3 } };
		let tree: Record<string, unknown> = leaf;
		// Read once more per level, these thirty would take 2^30 times as long.
		for (let i = 0; i < 30; i++) tree = { a: tree, b: leaf, c: leaf };
		const { schema } = schemaFromData(tree);
		expect(breaks(tree, schema)).toBe(0);
		expect(schema.$comment).toContain('Keyed by name: 3 entries');
	});

	it('describes a deeply nested file down to a limit, and says where it stopped', () => {
		const nested = (wrap: (v: unknown) => unknown) => {
			let v: unknown = 1;
			for (let i = 0; i < 50_000; i++) v = wrap(v);
			return v;
		};
		for (const [data, step] of [
			[nested((v) => [v]), ['items']],
			[nested((v) => ({ a: v })), ['properties', 'a']]
		] as const) {
			const { schema } = schemaFromData(data);
			let at: JsonSchema = schema;
			for (let i = 0; i < MAX_LEVELS; i++)
				for (const k of step) at = at[k] as JsonSchema;
			expect(at).toEqual({
				$comment: `Lists and objects past ${MAX_LEVELS} levels aren't described`,
				type: Array.isArray(data) ? 'array' : 'object'
			});
			expect(validate(data, schema)).toEqual({
				errors: [],
				total: 0,
				values: 0
			});
		}
	});

	it('marks nothing required from one object: it can’t tell required from present', () => {
		const { schema } = schemaFromData({
			meta: { page: 1 },
			items: [{ id: 'a' }, { id: 'b' }]
		});
		expect(schema.required).toBeUndefined();
		expect((schema.properties as Record<string, JsonSchema>).items).toEqual({
			type: 'array',
			items: {
				type: 'object',
				properties: { id: { $comment: 'In all 2 items', type: 'string' } },
				required: ['id']
			}
		});
	});

	it('keeps several types when no one type holds nearly all values', () => {
		const rows = Array.from({ length: 10 }, (_, i) => ({
			v: i % 2 ? 'n/a' : i,
			tags: i % 2 ? [] : ['x']
		}));
		const f = fieldsOf(schemaFromData(rows).schema);
		expect(f.v.type).toEqual(['integer', 'string']);
		expect(f.tags).toMatchObject({ type: 'array', items: { type: 'string' } });
	});
});
