/**
 * Integers past 2^53, which a document holds as bigints so they stay exact. Plain `JSON.stringify` throws
 * on one, and a library may refuse one: each place they reach keeps working.
 */
import { describe, expect, it } from 'vitest';
import { keyCandidates } from './diff';
import { filterFromOption } from './filters';
import { parseAui } from './aui';
import { parseJson, parseJsonStringFresh, stringify } from './json';
import { runQuery } from './jsonpath';
import { tokenAmount } from './values/money';
import { jsonPatch, valueChanges } from './patch';
import { schemaFromData } from './schema/schema-from-data';
import { valueText } from './table';
import { EN_UTC } from './infer-testing';
import { validate } from './schema/validate';
import { formatValue } from './values';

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

	it('reads as what its key names, as the same digits in a string do', () => {
		const moment = formatValue(
			'timeUnixNano',
			1732262400123456789n,
			{},
			EN_UTC
		);
		expect(moment.kind).toBe('date');
		expect(moment).toEqual(
			formatValue('timeUnixNano', '1732262400123456789', {}, EN_UTC)
		);
		const money = formatValue('price_usd', ID, {}, EN_UTC);
		expect(money.kind).toBe('money');
		expect(money.text).toBe('$12,345,678,901,234,567,890.00');
	});

	it('an option’s format, names and multiplier apply to one, exactly', () => {
		expect(formatValue('id', ID, {}, EN_UTC, { format: 'number' }).text).toBe(
			'12,345,678,901,234,567,890'
		);
		expect(
			formatValue('id', ID, {}, EN_UTC, {
				values: { [`${ID}`]: 'root' }
			}).text
		).toBe('root');
		expect(
			formatValue('n', ID, {}, EN_UTC, { format: 'number', multiplier: 10 })
				.text
		).toBe('123,456,789,012,345,678,900');
	});

	it('a filter option may name one', () => {
		const { auiOptions, errors } = parseAui(`{"$[].id": {"filter": [${ID}]}}`);
		expect(errors).toEqual([]);
		const filter = filterFromOption(
			auiOptions['$[].id'].filter!,
			'other',
			() => []
		);
		expect(filter).toEqual({ kind: 'values', keep: new Set([valueText(ID)]) });
	});

	it('a JSONPath filter finds one, and returns it exact', () => {
		const doc = parseJson(`[{"id": ${ID}}, {"id": 1}]`);
		const found = runQuery(doc, `$[?@.id == ${ID}].id`);
		expect(found).toEqual({ matches: [{ value: ID, path: [0, 'id'] }] });
	});

	it('a JSONPath filter finds not the neighbouring id, and orders it right', () => {
		const doc = parseJson(
			`[{"id": ${ID}}, {"id": ${ID + 1n}}, {"id": -${ID}}, {"id": -${ID + 1n}}]`
		);
		const ids = (q: string) => {
			const found = runQuery(doc, q);
			return 'matches' in found ? found.matches.map((m) => m.value) : found;
		};
		expect(ids(`$[?@.id == ${ID}].id`)).toEqual([ID]);
		expect(ids(`$[?@.id == ${ID + 1n}].id`)).toEqual([ID + 1n]);
		expect(ids(`$[?@.id > ${ID}].id`)).toEqual([ID + 1n]);
		expect(ids(`$[?@.id < ${ID + 1n} && @.id > 0].id`)).toEqual([ID]);
		expect(ids(`$[?@.id == -${ID}].id`)).toEqual([-ID]);
		expect(ids(`$[?@.id < -${ID}].id`)).toEqual([-ID - 1n]);
		expect(ids(`$[?@.id == '${ID}'].id`)).toEqual([]);
	});

	it('stays exact in JSON written inside a string', () => {
		expect(parseJsonStringFresh(`{"id": ${ID}}`)).toEqual({ id: ID });
	});

	it('written as a string, a count keeps its digits: an Int64 as OData v2 sends one', () => {
		expect(formatValue('Quantity', '9007199254740993', {}, EN_UTC).text).toBe(
			'9,007,199,254,740,993'
		);
	});
});
