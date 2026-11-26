import { afterEach, describe, expect, it } from 'vitest';
import { useLanguage } from '../i18n/language.svelte';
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
			'Missing: the schema requires it.',
			'The schema expects a whole number or nothing (null) here, not text.',
			'The schema allows only “P” or “S” here.',
			'The schema expects at least 1.',
			'The schema expects at least 1 character.',
			'The schema expects every item to be different.'
		]);
	});

	it('a draft-4 exclusive bound names the bound, not its flag', () => {
		expect(
			textsOf(5, {
				$schema: 'http://json-schema.org/draft-04/schema#',
				maximum: 5,
				exclusiveMaximum: true
			})
		).toEqual(['The schema expects less than 5.']);
	});

	it('names at most eight allowed values', () => {
		const values = Array.from({ length: 12 }, (_, i) => `v${i}`);
		expect(textsOf('x', { enum: values })[0]).toBe(
			'The schema allows only “v0”, “v1”, “v2”, “v3”, “v4”, “v5”, “v6”, “v7”, or … here.'
		);
	});

	it('in Czech, with its plurals and quotation marks', () => {
		useLanguage('cs');
		expect(
			textsOf(
				{ name: 'ab', s: 'X' },
				{ properties: { name: { minLength: 3 }, s: { enum: ['P'] } } }
			)
		).toEqual(['Schéma čeká aspoň 3 znaky.', 'Schéma tu povoluje jen „P“.']);
	});

	it('a rule it has no words for is named', () => {
		expect(textsOf({ a: 1 }, { dependentRequired: { a: ['b'] } })).toEqual([
			'Breaks the schema’s “dependentRequired” rule.'
		]);
	});
});
