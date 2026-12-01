import { describe, expect, it } from 'vitest';
import { nuxtPayload } from './nuxt-payload';

/**
 * Holds a Nuxt 3 payload as `__NUXT_DATA__` carries it: devalue's flat list, Vue's reactive wrappers
 * as Nuxt's reducers write them, a date, a set, a value that refers to itself, an empty ref, and a
 * type of the app's own (`Money`).
 */
const PAYLOAD = JSON.stringify([
	['ShallowReactive', 1],
	{ data: 2, state: 6, once: 8, _errors: 9, serverRendered: 10, path: 11 },
	['ShallowReactive', 3],
	{ products: 4, missing: -1 },
	[5],
	{ name: 12, added: 13, tags: 14, self: 5, price: 18 },
	{ $scolor: 7 },
	['EmptyRef', '_'],
	['Set'],
	['ShallowReactive', 15],
	true,
	'/mugs',
	'Blue mug',
	['Date', '2026-11-01T00:00:00.000Z'],
	['Set', 16],
	{},
	'blue',
	12.5,
	['Money', 17]
]);

describe("Nuxt's page state", () => {
	const payload = nuxtPayload(PAYLOAD)!;

	it('reads it back as plain JSON: wrappers as their values, a date as text, a set as a list', () => {
		expect(payload.state).toEqual({
			data: {
				products: [
					{
						name: 'Blue mug',
						added: '2026-11-01T00:00:00.000Z',
						tags: ['blue'],
						self: { $ref: '#/data/products/0' },
						price: 12.5
					}
				],
				missing: null
			},
			state: { $scolor: null },
			once: [],
			_errors: {},
			serverRendered: true,
			path: '/mugs'
		});
	});

	it('gives each result under data on its own, its references pointing inside it', () => {
		expect(payload.data.map((d) => d.key)).toEqual(['products', 'missing']);
		expect(payload.data[0].value).toMatchObject([{ self: { $ref: '#/0' } }]);
	});

	it("reads nothing from text that isn't a devalue payload", () => {
		expect(nuxtPayload('{"a": 1}')).toBeUndefined();
		expect(nuxtPayload('[')).toBeUndefined();
		expect(nuxtPayload('[[1, 0]]')).toBeUndefined();
	});
});
