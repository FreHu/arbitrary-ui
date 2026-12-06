import { describe, expect, it } from 'vitest';
import { docOptions } from './doc-options';

describe('docOptions', () => {
	const doc = { name: 'orders.json', language: 'en' };

	it('names a schema that isn’t JSON where it was read, as the data’s "$schema" points', () => {
		const { problems } = docOptions({
			...doc,
			schema: '{ nope',
			schemaPath: 'schemas/orders.json'
		});
		expect(problems.map((p) => p.name)).toEqual(['schemas/orders.json']);
	});

	it('names it beside the data when the host read it there', () => {
		const { problems } = docOptions({ ...doc, schema: '{ nope' });
		expect(problems.map((p) => p.name)).toEqual(['orders.schema.json']);
	});
});
