import { describe, expect, it } from 'vitest';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { schemaFromData } from '@arbitrary-ui/core/infer/schema/schema-from-data';
import { validate } from '@arbitrary-ui/core/infer/schema/validate';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { TooComplexError } from '@arbitrary-ui/core/infer/formats/too-complex';
import { examples, loadExample } from './index';

const valueOf = async (id: string) => {
	const e = examples().find((x) => x.id === id)!;
	const loaded = await loadExample(e);
	return { loaded, value: parseResponse(loaded.text, e.file).value };
};

describe('the schema written from an example', () => {
	it('is the one beside the orders example, and flags only its three mistakes', async () => {
		const { loaded, value } = await valueOf('a-schema-written-from-the-data');
		const { schema, exceptions } = schemaFromData(value);
		expect(schema).toEqual(parseJson(loaded.schema));
		expect(exceptions).toBe(3);
		expect(validate(value, schema).errors).toEqual([
			{
				path: [211, 'status'],
				keyword: 'enum',
				expected: expect.arrayContaining(['shipped'])
			},
			{ path: [534, 'customer', 'email'], keyword: 'required' },
			{
				path: [987, 'amount'],
				keyword: 'type',
				expected: 'number',
				actual: 'null'
			}
		]);
	});

	// Every example, each inferred and validated in full: it grows with the library.
	it('holds for every example but the exceptions it counts', async () => {
		for (const e of examples().filter((x) => x.file)) {
			// A file too complex to read has no data to write a schema from.
			const read = await valueOf(e.id).catch((err: unknown) => {
				if (err instanceof TooComplexError) return undefined;
				throw err;
			});
			if (!read) continue;
			const { value } = read;
			const { schema, exceptions } = schemaFromData(value);
			const { errors } = validate(value, schema, {}, 1_000_000);
			const places = new Set(errors.map((x) => JSON.stringify(x.path)));
			expect({ example: e.id, breaks: places.size }).toEqual({
				example: e.id,
				breaks: exceptions
			});
		}
	}, 30_000);
});
