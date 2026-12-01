import { describe, expect, it } from 'vitest';
import { parseJson } from '../json';
import { normalize, pairsObject } from './normalize';
import { writtenAt } from '../values/written-digits';

describe('a copy made to replace a wrapper', () => {
	it('keeps the digits its other numbers were written with', () => {
		const doc = parseJson(
			'{"price": 0.123456789012345678901, "count": {"$numberLong": "5"}}'
		);
		const out = normalize(doc) as Record<string, unknown>;
		expect(out).not.toBe(doc);
		expect(out.count).toBe(5);
		expect(writtenAt(out, 'price')).toBe('0.123456789012345678901');
	});
	it('keeps a __proto__ field as a field, never as what the copy inherits', () => {
		const doc = parseJson(
			'{"__proto__": {"admin": true}, "n": 1, "count": {"$numberLong": "5"}}'
		);
		const out = normalize(doc) as Record<string, unknown>;
		expect(out).not.toBe(doc);
		expect(Object.keys(out)).toEqual(['__proto__', 'n', 'count']);
		expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
		expect(out.admin).toBeUndefined();
	});
});

describe('key/value lists', () => {
	it('become an object, whichever pair fields they use', () => {
		expect(
			pairsObject([
				{ name: 'Content-Type', value: 'application/json' },
				{ name: 'Accept', value: '*/*' }
			])
		).toEqual({ 'Content-Type': 'application/json', Accept: '*/*' });
		expect(
			pairsObject([
				{ Key: 'env', Value: 'prod' },
				{ Key: 'team', Value: 'web' }
			])
		).toEqual({ env: 'prod', team: 'web' });
		expect(pairsObject([{ key: 'size', value: { w: 1, h: 2 } }])).toEqual({
			size: { w: 1, h: 2 }
		});
	});
	it('stay a list when a key repeats, an item has more, or a key is not text', () => {
		expect(
			pairsObject([
				{ name: 'Set-Cookie', value: 'a=1' },
				{ name: 'Set-Cookie', value: 'b=2' }
			])
		).toBeUndefined();
		expect(
			pairsObject([
				{
					name: 'Widget',
					value: 30,
					stock: 2
				}
			])
		).toBeUndefined();
		expect(pairsObject([{ key: 7, value: 'x' }])).toBeUndefined();
		expect(pairsObject([{ key: 'a', value: 1 }, 'b'])).toBeUndefined();
	});
	it('a __proto__ key is a field like any other', () => {
		const o = pairsObject([{ key: '__proto__', value: { polluted: true } }])!;
		expect(Object.keys(o)).toEqual(['__proto__']);
		expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
	});
	it('a long list stays a table to sort and filter', () => {
		const many = Array.from({ length: 101 }, (_, i) => ({
			key: `k${i}`,
			value: i
		}));
		expect(pairsObject(many)).toBeUndefined();
	});
	it('are replaced wherever they sit in the document', () => {
		const doc = {
			request: {
				url: 'https://example.com',
				headers: [{ name: 'Accept', value: '*/*' }]
			}
		};
		expect(normalize(doc)).toEqual({
			request: { url: 'https://example.com', headers: { Accept: '*/*' } }
		});
	});
});
