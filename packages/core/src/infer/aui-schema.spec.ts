import { describe, expect, it } from 'vitest';
import { readAui } from './aui';
import { auiSchema } from './aui-schema';
import { FILE_SETTING_NAMES, FILE_SETTINGS, settingIn } from './file-settings';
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
	it('knows no key but "$", in the file and in an entry: any other names a field', () => {
		const keysOf = (s: unknown) =>
			Object.keys((s as { properties: object }).properties);
		const schema = auiSchema();
		expect(keysOf(schema)).toEqual(['$']);
		const { files } = schema.properties.$.properties as unknown as {
			files: { items: unknown };
		};
		expect(keysOf(files.items)).toEqual(['$']);
	});

	it.each(FILE_SETTING_NAMES)(
		'%s: takes the examples in "$", where it means something, as readAui does',
		(name) => {
			const inEntry = !settingIn(name, 'file');
			const verdict = (value: unknown, key = '$') => {
				const options = { [key]: { [name]: value } };
				const aui = inEntry
					? { $: { files: [{ $: { match: 'a.json' }, ...options }] } }
					: options;
				return [
					!validate(aui, auiSchema()).total,
					!readAui(JSON.stringify(aui)).errors.length
				];
			};
			const { valid, invalid } = FILE_SETTINGS[name].examples;
			for (const v of valid)
				expect(verdict(v), JSON.stringify(v)).toEqual([true, true]);
			for (const v of invalid)
				expect(verdict(v), JSON.stringify(v)).toEqual([false, false]);
			expect(verdict(valid[0], 'amount')).toEqual([false, false]);
		}
	);

	it('takes "match" in an entry alone', () => {
		const aui = { $: { match: 'a.json' } };
		expect(validate(aui, auiSchema()).total).toBeGreaterThan(0);
		expect(readAui(JSON.stringify(aui)).errors).toHaveLength(1);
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
