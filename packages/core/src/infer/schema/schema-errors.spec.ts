import { afterEach, describe, expect, it } from 'vitest';
import { loadLanguage } from '../../i18n/index';
import { listOf, t, useLanguage } from '../../i18n/language.svelte';
import { schemaErrorText } from './schema-errors';
import { validate } from './validate';

const textsOf = (value: unknown, schema: object) =>
	validate(value, schema).errors.map(schemaErrorText);

afterEach(() => useLanguage('en'));

describe('schemaErrorText', () => {
	it('says what the schema expects, in the reader’s words', () => {
		expect(
			textsOf(
				{
					n: 'x',
					s: 'X',
					q: 0,
					name: '',
					tags: [1, 1]
				},
				{
					properties: {
						n: { type: ['integer', 'null'] },
						s: { enum: ['P', 'S'] },
						q: { minimum: 1 },
						name: { minLength: 1 },
						tags: { uniqueItems: true }
					},
					required: ['id']
				}
			)
		).toEqual([
			t('schemaError.required'),
			t('schemaError.type', {
				expected: listOf(
					[t('schemaError.typeInteger'), t('schemaError.typeNull')],
					'disjunction'
				),
				actual: t('common.text')
			}),
			t('schemaError.enum', {
				allowed: listOf(
					[
						t('common.quoted', { value: 'P' }),
						t('common.quoted', { value: 'S' })
					],
					'disjunction'
				)
			}),
			t('schemaError.minimum', { limit: 1 }),
			t('schemaError.minLength', { count: 1 }),
			t('schemaError.uniqueItems')
		]);
	});

	it('a draft-4 exclusive bound names the bound, not its flag', () => {
		expect(
			textsOf(5, {
				$schema: 'http://json-schema.org/draft-04/schema#',
				maximum: 5,
				exclusiveMaximum: true
			})
		).toEqual([t('schemaError.exclusiveMaximum', { limit: 5 })]);
	});

	it('names at most eight allowed values', () => {
		const values = Array.from({ length: 12 }, (_, i) => `v${i}`);
		const named = [
			...values.slice(0, 8).map((value) => t('common.quoted', { value })),
			'…'
		];
		expect(textsOf('x', { enum: values })[0]).toBe(
			t('schemaError.enum', { allowed: listOf(named, 'disjunction') })
		);
	});

	it('in Czech, with its plurals and quotation marks', async () => {
		await loadLanguage('cs');
		useLanguage('cs');
		expect(
			textsOf(
				{ name: 'ab', s: 'X' },
				{ properties: { name: { minLength: 3 }, s: { enum: ['P'] } } }
			)
		).toEqual(['Schéma očekává aspoň 3 znaky.', 'Schéma tu povoluje jen „P“.']);
	});

	it('a rule it has no words for is named', () => {
		expect(schemaErrorText({ path: [], keyword: 'typeOf' })).toBe(
			t('schemaError.other', { keyword: 'typeOf' })
		);
	});

	it('says what a rule about a list’s items, a name or a ruled out value is broken by', () => {
		const schema = {
			properties: {
				kind: { not: { const: 'x' } },
				tags: { contains: { const: 'b' } },
				sizes: { contains: { minimum: 5 } },
				few: { contains: { type: 'string' }, minContains: 2 },
				many: { contains: { type: 'string' }, maxContains: 1 },
				named: { propertyNames: { pattern: '^a' } }
			}
		};
		const data = {
			kind: 'x',
			tags: ['a'],
			sizes: [1],
			few: ['a', 1],
			many: ['a', 'b'],
			named: { b: 1 }
		};
		expect(textsOf(data, schema)).toEqual([
			t('schemaError.not'),
			t('schemaError.containsValue', {
				allowed: t('common.quoted', { value: 'b' })
			}),
			t('schemaError.contains'),
			t('schemaError.minContains', { count: 2 }),
			t('schemaError.maxContains', { count: 1 }),
			t('schemaError.propertyNames')
		]);
	});
});
