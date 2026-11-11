import { describe, expect, it } from 'vitest';
import { schemaFromData } from '@arbitrary-ui/core/infer/schema-from-data';
import { validate } from '@arbitrary-ui/core/infer/validate';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { examples, loadExample } from './index';

const valueOf = async (id: string) => {
	const e = examples().find((x) => x.id === id)!;
	const loaded = await loadExample(e);
	return { loaded, value: parseResponse(loaded.text, e.file).value };
};

describe('the schema written from an example', () => {
	it('holds for every example but the exceptions it counts', async () => {
		for (const e of examples().filter((x) => x.file)) {
			const { value } = await valueOf(e.id);
			const { schema, exceptions } = schemaFromData(value);
			const { errors } = validate(value, schema, {}, 1_000_000);
			const places = new Set(errors.map((x) => JSON.stringify(x.path)));
			expect({ example: e.id, breaks: places.size }).toEqual({
				example: e.id,
				breaks: exceptions
			});
		}
	});
});
