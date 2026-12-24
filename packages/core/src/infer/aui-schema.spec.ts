import { describe, expect, it } from 'vitest';
import { auiSchema } from './aui-schema';
import { validate } from './schema/validate';

/**
 * Lists every property and definition in a JSON Schema without a description, by its path: the
 * descriptions are what an editor's tooltips and an agent writing options read.
 */
function undescribed(schema: unknown, at = '#'): string[] {
	if (!schema || typeof schema !== 'object') return [];
	if (Array.isArray(schema))
		return schema.flatMap((s, i) => undescribed(s, `${at}/${i}`));
	const s = schema as Record<string, unknown>;
	const out: string[] = [];
	for (const named of [
		'properties',
		'patternProperties',
		'$defs',
		'definitions'
	])
		for (const [k, sub] of Object.entries(s[named] ?? {})) {
			const description = (sub as { description?: unknown }).description;
			if (typeof description !== 'string' || !description.trim())
				out.push(`${at}/${named}/${k}`);
			out.push(...undescribed(sub, `${at}/${named}/${k}`));
		}
	for (const nested of [
		'additionalProperties',
		'items',
		'prefixItems',
		'anyOf',
		'oneOf',
		'allOf',
		'not',
		'if',
		'then',
		'else'
	])
		out.push(...undescribed(s[nested], `${at}/${nested}`));
	return out;
}

describe('the options schema', () => {
	it('describes every property, at any depth', () => {
		expect(undescribed(auiSchema())).toEqual([]);
	});
	it('explains each value of every option with fixed values on its own, in markdown too', () => {
		const unexplained: string[] = [];
		const walk = (s: unknown, at: string) => {
			if (Array.isArray(s)) s.forEach((x, i) => walk(x, `${at}/${i}`));
			if (!s || typeof s !== 'object' || Array.isArray(s)) return;
			const o = s as Record<string, unknown>;
			if (Array.isArray(o.enum))
				o.enum.forEach((v, i) => {
					const plain = (o.enumDescriptions as string[] | undefined)?.[i];
					const md = (o.markdownEnumDescriptions as string[] | undefined)?.[i];
					if (!plain || !md) unexplained.push(`${at}: ${JSON.stringify(v)}`);
				});
			for (const [k, v] of Object.entries(o))
				if (k !== 'enum' && !k.endsWith('escriptions')) walk(v, `${at}/${k}`);
		};
		walk(auiSchema(), '');
		expect(unexplained).toEqual([]);
	});
	it('takes a text or a field’s options under "schema", at the top and in an entry', () => {
		const errorsOf = (schema: unknown) =>
			validate(
				{ schema, files: [{ match: 'orders-*.csv', schema }] },
				auiSchema()
			).total;
		expect(errorsOf('orders.schema.json')).toBe(0);
		expect(errorsOf({ label: 'Schema' })).toBe(0);
		expect(errorsOf(' ')).toBeGreaterThan(0);
		expect(errorsOf(3)).toBeGreaterThan(0);
	});

	it('writes quoted names and JSON in a description as code, in its markdown', () => {
		const { columns, tones } = auiSchema().additionalProperties
			.properties as Record<string, { markdownDescription?: string }>;
		expect(columns.markdownDescription).toContain('`["id", "..."]`');
		expect(tones.markdownDescription).toContain('`{ "on hold": "warn" }`');
	});
	it('finds a property left undescribed, however deep', () => {
		expect(
			undescribed({
				$defs: {
					a: {
						description: 'A',
						anyOf: [{ properties: { b: { type: 'string' } } }]
					}
				},
				properties: { c: { type: 'object' } }
			})
		).toEqual(['#/properties/c', '#/$defs/a/anyOf/0/properties/b']);
	});
});
