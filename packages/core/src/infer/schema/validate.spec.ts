import { describe, expect, it } from 'vitest';
import { validate } from './validate';

const errorsOf = (...args: Parameters<typeof validate>) =>
	validate(...args).errors;

describe('validate', () => {
	it.each([
		['idn-email', 'jana@příklad.cz', 'jana@'],
		['idn-hostname', 'příklad.cz', '-příklad.cz'],
		['iri', 'https://příklad.cz/cesta', 'příklad'],
		['iri-reference', '/cesta/ž', '/a b']
	])('checks the format %s', (format, right, wrong) => {
		expect(errorsOf([right, wrong], { items: { format } })).toMatchObject([
			{ path: [1], keyword: 'format', expected: format }
		]);
	});

	it('gives each failing value once, by its path, with what the schema says there', () => {
		const schema = {
			items: {
				properties: {
					n: { type: 'integer', minimum: 1 },
					s: { enum: ['P', 'S'] }
				}
			}
		};
		expect(
			errorsOf(
				[
					{ n: 0, s: 'P' },
					{ n: 'x', s: 'X' }
				],
				schema
			)
		).toEqual([
			{
				path: [0, 'n'],
				keyword: 'minimum',
				expected: 1
			},
			{
				path: [1, 'n'],
				keyword: 'type',
				expected: 'integer',
				actual: 'string'
			},
			{
				path: [1, 's'],
				keyword: 'enum',
				expected: ['P', 'S']
			}
		]);
	});

	it('puts a missing required field where it would be, and a field the schema has no room for on itself', () => {
		const schema = {
			properties: { a: {} },
			required: ['a', 'b', 'c'],
			additionalProperties: false
		};
		expect(errorsOf({ a: 1, x: 2 }, schema)).toEqual([
			{ path: ['b'], keyword: 'required' },
			{ path: ['c'], keyword: 'required' },
			{ path: ['x'], keyword: 'false' }
		]);
	});

	it('an anyOf that nothing matches is one error, not one per option tried', () => {
		const schema = {
			properties: {
				v: { anyOf: [{ type: 'string' }, { type: 'number', minimum: 5 }] }
			}
		};
		expect(errorsOf({ v: 2 }, schema)).toEqual([
			{
				path: ['v'],
				keyword: 'anyOf',
				expected: expect.any(Array)
			}
		]);
	});

	it('reads the keyword through $refs, in the schema and into the files beside it', () => {
		const schema = {
			properties: {
				a: { $ref: '#/$defs/money' },
				b: { $ref: 'defs/money.json#/$defs/amount' }
			},
			$defs: { money: { minimum: 0 } }
		};
		const files = {
			'defs/money.json': {
				$defs: { amount: { $ref: '#/$defs/base' }, base: { maximum: 10 } }
			}
		};
		expect(errorsOf({ a: -1, b: 11 }, schema, files)).toEqual([
			{
				path: ['a'],
				keyword: 'minimum',
				expected: 0
			},
			{
				path: ['b'],
				keyword: 'maximum',
				expected: 10
			}
		]);
	});

	it('resolves references by their paths from the folder, whatever $id the schema declares', () => {
		const schema = {
			$id: 'https://example.com/orders.json',
			properties: { m: { $ref: 'money.json' } }
		};
		expect(
			errorsOf({ m: 'a' }, schema, { 'money.json': { type: 'number' } })
		).toEqual([
			{
				path: ['m'],
				keyword: 'type',
				expected: 'number',
				actual: 'string'
			}
		]);
	});

	it('a reference that reaches nothing (a missing file, a URL, a bad pointer) checks nothing there, and the rest still', () => {
		const schema = {
			properties: {
				m: { $ref: 'gone.json' },
				u: { $ref: 'https://example.com/x.json' },
				p: { $ref: '#/$defs/nowhere', minimum: 5 },
				n: { type: 'string' }
			}
		};
		expect(
			errorsOf(
				{
					m: 1,
					u: 1,
					p: 1,
					n: 2
				},
				schema
			)
		).toEqual([
			{
				path: ['p'],
				keyword: 'minimum',
				expected: 5
			},
			{
				path: ['n'],
				keyword: 'type',
				expected: 'string',
				actual: 'integer'
			}
		]);
	});

	it('resolves references by address: relative, whole, back to the schema and to one it holds', () => {
		const at = 'https://example.com/v1/';
		const number = { type: 'number' };
		const schema = {
			$id: `${at}orders.json`,
			properties: {
				self: { $ref: `${at}orders.json#/$defs/n` },
				whole: { $ref: `${at}defs.json#/n` },
				old: { $ref: 'http://json.schemastore.org/base#/n' },
				held: { $ref: 'https://example.com/held' }
			},
			$defs: { n: number, h: { $id: 'https://example.com/held', ...number } }
		};
		const files = {
			[`${at}defs.json`]: { n: { $ref: '../more.json' } },
			'https://example.com/more.json': { $ref: 'v1/orders.json#/$defs/n' },
			'https://json.schemastore.org/base': { n: number }
		};
		const data = { self: 'x', whole: 'x', old: 'x', held: 'x' };
		expect(
			errorsOf(data, schema, files).map((e) => [e.path[0], e.expected])
		).toEqual(Object.keys(data).map((k) => [k, 'number']));
	});

	it('keeps the first errors and counts the rest', () => {
		const rows = Array.from({ length: 50 }, () => ({ n: 'x' }));
		const r = validate(
			rows,
			{ items: { properties: { n: { type: 'number' } } } },
			{},
			10
		);
		expect(r.errors).toHaveLength(10);
		expect(r.total).toBe(50);
	});

	it('takes the draft the schema names', () => {
		// Draft 4 writes an exclusive bound as a flag beside the bound; 2020-12 as the bound itself.
		const draft4 = {
			$schema: 'http://json-schema.org/draft-04/schema#',
			maximum: 5,
			exclusiveMaximum: true
		};
		// 5 failing it is in schema-errors.spec.ts.
		expect(errorsOf(4, draft4)).toEqual([]);
	});

	it.each([
		['a pattern the checker can’t compile', { pattern: '(?<' }, {}],
		['what isn’t a schema', [1, 2], {}],
		[
			'two files claiming one URI',
			{ $ref: 'a.json' },
			{
				'a.json': { $defs: { s: { $id: 'https://x.example/s' } } },
				'b.json': { $defs: { s: { $id: 'https://x.example/s' } } }
			}
		]
	])(
		'%s says the data is unchecked, not that it passes',
		(_, schema, files) => {
			const v = validate('x', schema, files);
			expect(v.errors).toEqual([]);
			expect(v.unchecked).toBeTruthy();
		}
	);

	it('a schema it can run leaves unchecked unset', () => {
		expect(validate('x', { type: 'number' }).unchecked).toBeUndefined();
	});

	it('a key with a slash or a tilde comes back as written', () => {
		const schema = {
			properties: { 'a/b': { type: 'string' }, 'c~d': { type: 'string' } }
		};
		expect(errorsOf({ 'a/b': 1, 'c~d': 2 }, schema).map((e) => e.path)).toEqual(
			[['a/b'], ['c~d']]
		);
	});

	it('reads %2F in a $ref as a separator and a stray % as itself, as RFC 6901 does for a fragment', () => {
		const schema = {
			$defs: { a: { $defs: { b: { maximum: 1 } } }, '50%': { maximum: 2 } },
			properties: {
				x: { $ref: '#/$defs/a%2F$defs%2Fb' },
				y: { $ref: '#/$defs/50%' }
			}
		};
		expect(errorsOf({ x: 5, y: 5 }, schema).map((e) => e.path)).toEqual([
			['x'],
			['y']
		]);
	});

	it('finds nothing at a key the data lacks, even one every object inherits', () => {
		const schema = { properties: { constructor: { type: 'string' } } };
		expect(errorsOf({}, schema)).toEqual([]);
		expect(errorsOf({}, { required: ['__proto__'] })).toHaveLength(1);
		expect(errorsOf({ constructor: 1 }, schema)[0]).toMatchObject({
			path: ['constructor'],
			keyword: 'type',
			actual: 'integer'
		});
		const dead = { properties: { x: { $ref: '#/constructor', minimum: 5 } } };
		expect(errorsOf({ x: 1 }, dead).map((e) => e.keyword)).toEqual(['minimum']);
	});
});
