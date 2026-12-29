// What each keyword of JSON Schema reports, and where: whatever breaks a schema is told of at least once, by its
// own error and not by those of the forms it tries, and a value that fits breaks nothing.
import { describe, expect, it } from 'vitest';
import type { Path } from '../aui';
import { random } from '../infer-testing';
import { stringify } from '../json';
import { validate, validatorFor } from './validate';

const DRAFTS = {
	4: 'http://json-schema.org/draft-04/schema#',
	6: 'http://json-schema.org/draft-06/schema#',
	7: 'http://json-schema.org/draft-07/schema#',
	2019: 'https://json-schema.org/draft/2019-09/schema',
	2020: 'https://json-schema.org/draft/2020-12/schema'
};
type Draft = keyof typeof DRAFTS;
const ALL: Draft[] = [4, 6, 7, 2019, 2020];
const FROM_6 = ALL.slice(1);
const FROM_7 = ALL.slice(2);
const FROM_2019 = ALL.slice(3);

const told = (value: unknown, schema: unknown) =>
	validate(value, schema).errors.map((e) => [...e.path, `(${e.keyword})`]);
const text = { type: 'string' };
const B = { const: 'b' };

/** Lists a keyword's drafts, a schema, a value that fits it, one that doesn't, and what is told of that one. */
const TABLE: [string, Draft[], object, unknown, unknown, Path[]][] = [
	['type', ALL, text, 'a', 1, [['(type)']]],
	['type, a list', ALL, { type: ['string', 'null'] }, null, 1, [['(type)']]],
	['enum', ALL, { enum: ['a', 1] }, 1, 'b', [['(enum)']]],
	['const', FROM_6, B, 'b', 'a', [['(const)']]],
	['minimum', ALL, { minimum: 2 }, 2, 1, [['(minimum)']]],
	['maximum', ALL, { maximum: 2 }, 2, 3, [['(maximum)']]],
	[
		'exclusiveMinimum',
		FROM_6,
		{ exclusiveMinimum: 2 },
		3,
		2,
		[['(exclusiveMinimum)']]
	],
	[
		'exclusiveMaximum',
		FROM_6,
		{ exclusiveMaximum: 2 },
		1,
		2,
		[['(exclusiveMaximum)']]
	],
	[
		'exclusiveMinimum, a flag',
		[4],
		{ minimum: 2, exclusiveMinimum: true },
		3,
		2,
		[['(exclusiveMinimum)']]
	],
	[
		'exclusiveMaximum, a flag',
		[4],
		{ maximum: 2, exclusiveMaximum: true },
		1,
		2,
		[['(exclusiveMaximum)']]
	],
	['multipleOf', ALL, { multipleOf: 0.01 }, 1.15, 1.155, [['(multipleOf)']]],
	['minLength', ALL, { minLength: 2 }, 'ab', 'a', [['(minLength)']]],
	['maxLength', ALL, { maxLength: 1 }, 'a', 'ab', [['(maxLength)']]],
	['pattern', ALL, { pattern: '^a' }, 'a', 'b', [['(pattern)']]],
	[
		'format',
		ALL,
		{ format: 'date-time' },
		'2026-01-01T00:00:00Z',
		'x',
		[['(format)']]
	],
	['minItems', ALL, { minItems: 1 }, [1], [], [['(minItems)']]],
	['maxItems', ALL, { maxItems: 1 }, [1], [1, 2], [['(maxItems)']]],
	[
		'uniqueItems',
		ALL,
		{ uniqueItems: true },
		[1, 2],
		[1, 1],
		[['(uniqueItems)']]
	],
	['items', ALL, { items: text }, ['a'], ['a', 1], [[1, '(type)']]],
	[
		'items, a list',
		[4, 6, 7, 2019],
		{ items: [text], additionalItems: false },
		['a'],
		[1, 2],
		[
			[0, '(type)'],
			[1, '(false)']
		]
	],
	[
		'prefixItems',
		[2020],
		{ prefixItems: [text], items: false },
		['a'],
		[1, 2],
		[
			[0, '(type)'],
			[1, '(false)']
		]
	],
	['contains', FROM_6, { contains: B }, ['a', 'b'], ['a'], [['(contains)']]],
	[
		'contains, an empty list',
		FROM_6,
		{ contains: B },
		['b'],
		[],
		[['(contains)']]
	],
	['contains, never', FROM_6, { contains: false }, {}, ['a'], [['(contains)']]],
	[
		'minContains',
		FROM_2019,
		{ contains: B, minContains: 2 },
		['b', 'b'],
		['a', 'b', 'c'],
		[['(minContains)']]
	],
	[
		'minContains, a short list',
		FROM_2019,
		{ contains: B, minContains: 2 },
		['b', 'b'],
		['b'],
		[['(minContains)']]
	],
	[
		'minContains, never',
		FROM_2019,
		{ contains: false, minContains: 1 },
		{},
		['b', 'c'],
		[['(minContains)']]
	],
	[
		'maxContains',
		FROM_2019,
		{ contains: B, maxContains: 1 },
		['a', 'b'],
		['b', 'b'],
		[['(maxContains)']]
	],
	[
		'unevaluatedItems',
		FROM_2019,
		{ allOf: [{ items: [text] }], unevaluatedItems: false },
		['a'],
		['a', 1],
		[[1, '(false)']]
	],
	[
		'minProperties',
		ALL,
		{ minProperties: 1 },
		{ a: 1 },
		{},
		[['(minProperties)']]
	],
	[
		'maxProperties',
		ALL,
		{ maxProperties: 1 },
		{ a: 1 },
		{ a: 1, b: 1 },
		[['(maxProperties)']]
	],
	[
		'required',
		ALL,
		{ required: ['a', 'toString'] },
		{ a: 1, toString: 1 },
		{},
		[
			['a', '(required)'],
			['toString', '(required)']
		]
	],
	[
		'properties',
		ALL,
		{ properties: { a: text } },
		{ a: 'a' },
		{ a: 1 },
		[['a', '(type)']]
	],
	[
		'patternProperties',
		ALL,
		{ patternProperties: { '^a': text } },
		{ ab: 'a', b: 1 },
		{ ab: 1 },
		[['ab', '(type)']]
	],
	[
		'additionalProperties',
		ALL,
		{ properties: { a: {} }, additionalProperties: false },
		{ a: 1 },
		{ a: 1, b: 1 },
		[['b', '(false)']]
	],
	[
		'additionalProperties, a schema',
		ALL,
		{ additionalProperties: text },
		{ a: 'a' },
		{ a: 1 },
		[['a', '(type)']]
	],
	[
		'unevaluatedProperties',
		FROM_2019,
		{ allOf: [{ properties: { a: {} } }], unevaluatedProperties: false },
		{ a: 1 },
		{ a: 1, b: 1 },
		[['b', '(false)']]
	],
	[
		'propertyNames',
		FROM_6,
		{ propertyNames: { pattern: '^a', maxLength: 2 } },
		{ ab: 1 },
		{ ab: 1, bcd: 1 },
		[['bcd', '(propertyNames)']]
	],
	[
		'propertyNames, none',
		FROM_6,
		{ propertyNames: false },
		{},
		{ a: 1 },
		[['a', '(propertyNames)']]
	],
	[
		'dependentRequired',
		FROM_2019,
		{ dependentRequired: { a: ['b', 'c'] } },
		{ b: 1 },
		{ a: 1, c: 1 },
		[['b', '(required)']]
	],
	[
		'dependencies, fields',
		[4, 6, 7],
		{ dependencies: { a: ['b', 'c'], d: ['b'] } },
		{ b: 1 },
		{ a: 1, d: 1 },
		[
			['b', '(required)'],
			['c', '(required)']
		]
	],
	[
		'dependencies, a schema',
		[4, 6, 7],
		{ dependencies: { a: { required: ['b'] } } },
		{ b: 1 },
		{ a: 1 },
		[['b', '(required)']]
	],
	[
		'dependentSchemas',
		FROM_2019,
		{ dependentSchemas: { a: { minProperties: 2 } } },
		{ b: 1 },
		{ a: 1 },
		[['(minProperties)']]
	],
	[
		'allOf',
		ALL,
		{ allOf: [text, { minLength: 2 }] },
		'ab',
		'a',
		[['(minLength)']]
	],
	[
		'anyOf',
		ALL,
		{ anyOf: [text, { minimum: 5, type: 'number' }] },
		6,
		1,
		[['(anyOf)']]
	],
	[
		'anyOf, a form with no room for a field',
		FROM_6,
		{ anyOf: [{ properties: { a: false } }, text] },
		'a',
		{ a: 1 },
		[['(anyOf)']]
	],
	[
		'oneOf, none',
		ALL,
		{ oneOf: [text, { type: 'null' }] },
		null,
		1,
		[['(oneOf)']]
	],
	[
		'oneOf, two',
		ALL,
		{ oneOf: [text, { maxLength: 3 }] },
		'abcd',
		'a',
		[['(oneOf)']]
	],
	['not', ALL, { not: text }, 1, 'a', [['(not)']]],
	[
		'if and then',
		FROM_7,
		{ if: { minimum: 5 }, then: { multipleOf: 2 } },
		6,
		7,
		[['(multipleOf)']]
	],
	[
		'if and else',
		FROM_7,
		{ if: { minimum: 5 }, else: { multipleOf: 2 } },
		7,
		3,
		[['(multipleOf)']]
	],
	[
		'false',
		FROM_6,
		{ properties: { a: false } },
		{},
		{ a: 1 },
		[['a', '(false)']]
	],
	[
		'$ref',
		ALL,
		{ definitions: { t: text }, items: { $ref: '#/definitions/t' } },
		['a'],
		[1],
		[[0, '(type)']]
	],
	[
		'$anchor',
		FROM_2019,
		{ $defs: { t: { $anchor: 'text', ...text } }, items: { $ref: '#text' } },
		['a'],
		[1],
		[[0, '(type)']]
	],
	[
		'$id, a name for a part',
		[6, 7],
		{ definitions: { t: { $id: '#text', ...text } }, items: { $ref: '#text' } },
		['a'],
		[1],
		[[0, '(type)']]
	],
	[
		'$id, a part of its own',
		FROM_2019,
		{
			$id: 'https://x.example/all.json',
			$defs: { t: { $id: 'text.json', $defs: { s: text }, $ref: '#/$defs/s' } },
			items: { $ref: 'text.json' }
		},
		['a'],
		[1],
		[[0, '(type)']]
	],
	[
		'$recursiveRef',
		[2019],
		{ properties: { n: text, sub: { $recursiveRef: '#' } } },
		{ sub: { n: 'a' } },
		{ sub: { n: 1 } },
		[['sub', 'n', '(type)']]
	],
	[
		'$dynamicRef',
		[2020],
		{
			$dynamicAnchor: 'node',
			properties: { n: text, sub: { $dynamicRef: '#node' } }
		},
		{ sub: { n: 'a' } },
		{ sub: { n: 1 } },
		[['sub', 'n', '(type)']]
	]
];

describe('each keyword', () => {
	it.each(
		TABLE.flatMap(([name, drafts, ...row]) =>
			drafts.map((d) => [name, d, ...row] as const)
		)
	)('%s (%s)', (_, draft, schema, fits, breaks, errors) => {
		const full = { $schema: DRAFTS[draft], ...schema };
		expect(validate(fits, full)).toMatchObject({ total: 0, errors: [] });
		expect(told(breaks, full)).toEqual(errors);
		expect(validate(breaks, full).errors[0]).not.toHaveProperty(
			'actual',
			'undefined'
		);
	});
});

describe('a name that reads as a keyword', () => {
	it.each([
		'not',
		'if',
		'contains',
		'propertyNames',
		'dependencies',
		'$ref',
		'default',
		'enum'
	])('a field called %s is checked as any other, inside others too', (name) => {
		const field = {
			properties: { [name]: { type: 'object', properties: { 0: text } } }
		};
		expect(told({ [name]: { 0: 1 } }, field)).toEqual([[name, '0', '(type)']]);
		expect(
			told({ a: { [name]: 5 } }, { patternProperties: { '^a': field } })
		).toEqual([['a', name, '(type)']]);
	});

	it('nor is one called anyOf with a field 0, a definition or a pattern', () => {
		expect(
			told(
				{ anyOf: { 0: 1 } },
				{ properties: { anyOf: { properties: { 0: text } } } }
			)
		).toEqual([['anyOf', '0', '(type)']]);
		expect(
			told(5, {
				$ref: '#/$defs/not',
				$defs: {
					not: { $ref: '#/$defs/oneOf/properties/1' },
					oneOf: { properties: { 1: text } }
				}
			})
		).toEqual([['(type)']]);
		expect(told({ not: 5 }, { patternProperties: { not: text } })).toEqual([
			['not', '(type)']
		]);
	});

	it('reads what holds data as data: a $ref in an enum is no reference', () => {
		const word = { $ref: '#/$defs/s' };
		const schema = { $defs: { s: text }, enum: [word] };
		expect(told(word, schema)).toEqual([]);
		expect(told('a', schema)).toEqual([['(enum)']]);
	});
});

describe('what an error of a field makes of the others', () => {
	it('one that fails isn’t called unknown too, nor are those its rule names', () => {
		const schema = {
			allOf: [{ properties: { a: text, b: {} } }],
			unevaluatedProperties: false
		};
		expect(told({ a: 1, b: 1 }, schema)).toEqual([['a', '(type)']]);
		expect(told({ a: 'a', c: 1 }, schema)).toEqual([['c', '(false)']]);
		// Another object's error says nothing of this one's.
		expect(told([{ a: 1 }, { c: 1 }], { items: schema })).toEqual([
			[0, 'a', '(type)'],
			[1, 'c', '(false)']
		]);
	});

	it('a missing field two rules ask for is one error', () => {
		const v = validate(
			{ a: 1 },
			{ required: ['b'], dependentRequired: { a: ['b'] } }
		);
		expect(v).toMatchObject({ total: 1, values: 1 });
	});
});

it('reads a bound’s flag as draft 4 where the schema names no draft, as OpenAPI 3.0 writes it', () => {
	const schema = { minimum: 0, exclusiveMinimum: true };
	expect(told(0.5, schema)).toEqual([]);
	expect(told(0, schema)).toEqual([['(exclusiveMinimum)']]);
	expect(told(0, { minimum: 0, exclusiveMinimum: false })).toEqual([]);
});

/** Makes schemas and values at random, the same ones each run. */
function randomly(seed: number) {
	const next = random(seed);
	const pick = <T>(of: readonly T[]) => of[Math.floor(next() * of.length)];
	const NAMES = ['a', 'not', 'if', 'contains', 'anyOf', '0', 'x/y'];
	const value = (depth: number): unknown => {
		const n = next();
		if (depth > 2 || n < 0.5)
			return pick([0, 1, 2.5, 'a', 'bcd', '', true, null]);
		const size = Math.floor(next() * 4);
		return n < 0.75
			? Array.from({ length: size }, () => value(depth + 1))
			: Object.fromEntries(
					Array.from({ length: size }, () => [pick(NAMES), value(depth + 1)])
				);
	};
	const schema = (depth: number): unknown => {
		if (next() < 0.08) return next() < 0.6;
		const sub = () =>
			depth > 2
				? { type: pick(['string', 'number', 'object']) }
				: schema(depth + 1);
		const some = () => Array.from({ length: 1 + Math.floor(next() * 2) }, sub);
		const named = (of: () => unknown) =>
			Object.fromEntries([
				[pick(NAMES), of()],
				[pick(NAMES), of()]
			]);
		const names = () => [pick(NAMES)];
		const KEYWORDS: Record<string, () => unknown> = {
			type: () =>
				pick([
					'string',
					'number',
					'integer',
					'object',
					'array',
					['null', 'array', 'object']
				]),
			const: () => value(2),
			enum: () => [value(2), value(2)],
			minimum: () => 1,
			exclusiveMaximum: () => 2,
			multipleOf: () => 0.5,
			minLength: () => 1,
			pattern: () => '^a',
			minItems: () => 1,
			maxItems: () => 2,
			uniqueItems: () => true,
			items: sub,
			prefixItems: some,
			contains: sub,
			minContains: () => pick([0, 1, 2]),
			maxContains: () => 1,
			unevaluatedItems: sub,
			minProperties: () => 1,
			maxProperties: () => 1,
			required: names,
			properties: () => named(sub),
			patternProperties: () => ({ '^[an]': sub() }),
			additionalProperties: sub,
			unevaluatedProperties: sub,
			propertyNames: () => ({ maxLength: 2 }),
			dependentRequired: () => named(names),
			dependencies: () => named(() => (next() < 0.5 ? names() : sub())),
			dependentSchemas: () => named(sub),
			allOf: some,
			anyOf: some,
			oneOf: some,
			not: sub,
			if: sub,
			then: sub,
			else: sub,
			$ref: () => pick(['#/$defs/not', '#/$defs/a', '#named'])
		};
		const keys = Object.keys(KEYWORDS);
		return Object.fromEntries(
			Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(keys)).map(
				(k) => [k, KEYWORDS[k]()]
			)
		);
	};
	return {
		value: () => value(0),
		schema: () => ({
			allOf: [schema(0)],
			$defs: {
				not: text,
				a: { maxProperties: 1 },
				n: { $anchor: 'named', minimum: 1 }
			}
		})
	};
}

it('tells of an error exactly where the checker says that the value doesn’t fit, whatever the schema', () => {
	const make = randomly(20261229);
	const wrong: string[] = [];
	let broken = 0;
	for (let i = 0; i < 3000; i++) {
		const schema = make.schema();
		const checker = validatorFor(schema)!;
		for (let j = 0; j < 4; j++) {
			const value = make.value();
			const { valid } = checker.check(value);
			if (!valid) broken++;
			const v = validate(value, schema);
			if (v.unchecked || valid !== (v.total === 0))
				wrong.push(stringify({ schema, value, ...v }));
		}
	}
	expect(wrong.slice(0, 3)).toEqual([]);
	expect(broken).toBeGreaterThan(3000);
});
