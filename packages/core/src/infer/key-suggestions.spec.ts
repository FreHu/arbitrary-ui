import { describe, expect, it } from 'vitest';
import {
	keyPlaceAt,
	keySuggestions,
	keyText,
	valueSuggestions
} from './key-suggestions';
import { structureOf } from './structure';

const doc = structureOf({
	orders: [
		{ id: 1, status: 'paid', customer: { name: 'Ada' } },
		{ id: 2, status: 'paid', 'net.total': 3 },
		{ id: 3, status: 'open' }
	]
});

describe('keySuggestions', () => {
	const keys = keySuggestions(doc);
	it('lists each field name once, then each path as options write it', () => {
		expect(keys.filter((k) => k.kind === 'name').map((k) => k.key)).toEqual([
			'orders',
			'id',
			'status',
			'customer',
			'name',
			'net.total'
		]);
		expect(keys.filter((k) => k.kind === 'path').map((k) => k.key)).toEqual([
			'$.orders',
			'$.orders[].id',
			'$.orders[].status',
			'$.orders[].customer',
			'$.orders[].customer.name',
			'$.orders[]["net.total"]'
		]);
	});
});

describe('valueSuggestions', () => {
	it('lists the values a bare name holds, most frequent first', () => {
		expect(valueSuggestions(doc, 'status')).toEqual(['paid', 'open']);
	});
	it('follows a path', () => {
		expect(valueSuggestions(doc, '$.orders[].customer.name')).toEqual(['Ada']);
	});
	it('names nothing for a field that is not there', () => {
		expect(valueSuggestions(doc, 'missing')).toEqual([]);
	});
});

describe('keyPlaceAt', () => {
	const at = (s: string) => keyPlaceAt(s.replace('|', ''), s.indexOf('|'));
	it('finds a key of an entry of "files", but none among the entries', () => {
		expect(
			at('{ "$": { "files": [{ "$": { "match": "a" }, "am|" }] } }')
		).toMatchObject({ kind: 'field', quoted: true });
		expect(at('{ "$": { "files": [{ "$": { "ma|" } }] } }')).toBeUndefined();
	});
	it('finds a top-level key being typed, inside its quotes', () => {
		expect(at('{ "am|" }')).toEqual({
			kind: 'field',
			from: 3,
			to: 5,
			quoted: true
		});
	});
	it('finds where a top-level key goes before its quote', () => {
		expect(at('{ | }')).toMatchObject({ kind: 'field', quoted: false });
	});
	it("finds a field's value under values, tones or icons", () => {
		expect(at('{ "status": { "tones": { "pa|" } } }')).toMatchObject({
			kind: 'value',
			field: 'status',
			quoted: true
		});
	});
	it("is not an option's name", () => {
		expect(at('{ "status": { "fo|" } }')).toBeUndefined();
	});
	it('is not a value', () => {
		expect(at('{ "status": "pa|" }')).toBeUndefined();
	});
});

it('keyText quotes a key only where no quote is typed', () => {
	expect(keyText('a"b', { kind: 'field', from: 0, to: 0, quoted: true })).toBe(
		'a\\"b'
	);
	expect(keyText('ab', { kind: 'field', from: 0, to: 0, quoted: false })).toBe(
		'"ab"'
	);
});
