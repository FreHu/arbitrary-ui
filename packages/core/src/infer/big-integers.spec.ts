/**
 * Integers past 2^53, which a document holds as bigints so they stay exact. Plain `JSON.stringify` throws
 * on one, and a library may refuse one: each place they reach keeps working.
 */
import { describe, expect, it } from 'vitest';
import { keyCandidates } from './diff';
import { parseJson, stringify } from './json';
import { tokenAmount } from './money';
import { jsonPatch, valueChanges } from './patch';
import { schemaFromData } from './schema-from-data';
import { validate } from './validate';

const ID = 12345678901234567890n;

describe('integers past 2^53', () => {
	it('a schema still checks a document holding one, every error found', () => {
		const doc = parseJson(
			'[{"id": 12345678901234567890, "name": "a"}, {"id": 1, "name": 2}]'
		);
		const schema = {
			type: 'array',
			items: {
				type: 'object',
				properties: { id: { type: 'integer' }, name: { type: 'string' } }
			}
		};
		const checked = validate(doc, schema);
		expect(checked.unchecked).toBeUndefined();
		expect(checked.errors.map((e) => e.path)).toEqual([[1, 'name']]);
	});

	it('a schema holding one, read as data is, checks too', () => {
		const schema = parseJson('{"enum": [12345678901234567890, 7]}');
		expect(validate(ID, schema).errors).toEqual([]);
		expect(validate(8, schema).errors).toHaveLength(1);
	});

	it('a schema made from data where one is a field’s rare exception', () => {
		// Rare: under EXCEPTION_SHARE (0.1%) of the values.
		const rows = Array.from({ length: 1500 }, (_, i) => ({ code: `c${i}` }));
		rows.push({ code: ID as unknown as string });
		expect(() => schemaFromData(rows)).not.toThrow();
	});

	it('a JSON Patch replacing one writes it as written', () => {
		const patch = jsonPatch(valueChanges({ id: 1 }, { id: ID }));
		expect(stringify(patch)).toBe(
			'[{"op":"replace","path":"/id","value":12345678901234567890}]'
		);
	});

	it('a column of them is offered to match rows by', () => {
		const before = [
			{ id: ID, v: 1 },
			{ id: ID + 1n, v: 2 }
		];
		const after = [
			{ id: ID + 1n, v: 3 },
			{ id: ID, v: 1 }
		];
		expect(keyCandidates(before, after)).toContain('id');
	});

	it('a token amount written as a bare number is read at its decimals, exactly', () => {
		const shown = tokenAmount(
			{ amount: 906569258119962241n, decimals: 18 },
			{}
		);
		expect(shown?.text).toContain('0.906569258119962241');
	});
});
