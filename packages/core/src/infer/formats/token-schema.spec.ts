import { describe, expect, it } from 'vitest';
import { parseJson } from '../json';
import { ownSchema, schemaOptionsOf } from '../schema/schema';
import { validate } from '../schema/validate';
import { madeUpToken } from '../token-testing';
import { parseResponse } from '../wire';

const { schema } = parseResponse(madeUpToken());
/** Lists where a token of `claims` breaks the schema its format comes with. */
const breaks = (claims: unknown) =>
	validate(parseResponse(madeUpToken(claims)).value, parseJson(schema!)).errors;

describe('the schema a token comes with', () => {
	it('names and explains the registered fields, and no others', () => {
		const options = schemaOptionsOf(schema)!;
		expect(options['$.payload.exp']).toMatchObject({
			label: 'Expiration Time'
		});
		expect(options['$.header.kid'].label).toBe('Key ID');
		expect(options['$.payload.realm_access']).toBeUndefined();
	});

	it.each([
		['with no claims', {}],
		['for one audience', { aud: 'orders-api' }],
		['for several', { aud: ['orders-api', 'account'] }],
		['with a fraction of a second', { exp: 1_700_003_600.5 }],
		['with claims of its own', { realm_access: { roles: ['a'] } }]
	])('is kept by a token %s', (_, claims) => {
		expect(breaks(claims)).toEqual([]);
	});

	it.each([
		['exp', '1700003600'],
		['aud', 5],
		['email_verified', 'true']
	])('is broken by a %s of another type', (claim, value) => {
		expect(breaks({ [claim]: value })).toMatchObject([
			{ path: ['payload', claim], keyword: 'type' }
		]);
	});

	it('gives way to the reader’s own', () => {
		expect(ownSchema('{"title":"mine"}', schema)).toBe('{"title":"mine"}');
		for (const none of [undefined, '', ' \n'])
			expect(ownSchema(none, schema)).toBe(schema);
	});

	it('comes with no other text', () => {
		expect(parseResponse('{"exp":1}').schema).toBeUndefined();
	});
});
