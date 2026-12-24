import { describe, expect, it } from 'vitest';
import {
	leftOutUnderMasks,
	schemaLeftOut,
	schemaNote,
	schemaNoteParts,
	type SchemaRead
} from './schema-note';

const WEB = 'https://example.com/orders.json';
const naming = (schema: string) => ({
	name: 'orders.json',
	text: JSON.stringify({ $schema: schema, total: 5 })
});
const note = (schema: string, read: SchemaRead = {}, alone = false) => {
	const left = schemaLeftOut(naming(schema), read, { alone });
	return left && schemaNote(left);
};

describe('what is said of a schema that is not applied', () => {
	it('gives the address of one on the web, and where a copy would be found', () => {
		expect(note(WEB)).toBe(
			`Not checked: the schema is at ${WEB}, which isn't loaded here. Save it beside the data as orders.schema.json.`
		);
		expect(note(WEB, {}, true)).toBe(
			`Not checked: the schema is at ${WEB}, which isn't loaded here.`
		);
	});

	it('names one that could not be read', () => {
		expect(note('./schemas/orders.json')).toBe(
			"Not checked: couldn't read the schema ./schemas/orders.json."
		);
		expect(note('../orders.json')).toContain('../orders.json');
	});

	it('names the one beside the data, used in its place', () => {
		expect(note(WEB, { schema: '{}' })).toBe(
			`Checked against orders.schema.json, not the schema the data names: ${WEB}.`
		);
	});

	it('names what the schema in use refers to and is not there', () => {
		const schema = JSON.stringify({
			properties: {
				a: { $ref: 'defs.json#/a' },
				b: { $ref: 'https://example.com/b.json#/x' },
				c: { $ref: '#/$defs/c' }
			}
		});
		const files = { 'defs.json': '{"a":{"$ref":"gone.json"}}' };
		expect(
			note('s.json', { schema, schemaPath: 's.json', schemaFiles: files })
		).toBe(
			"Partly checked: the schema also uses https://example.com/b.json and gone.json, which couldn't be read here."
		);
	});

	it('is nothing where the schema is applied, or none is named', () => {
		expect(note('./s.json', { schema: '{}', schemaPath: 's.json' })).toBe(
			undefined
		);
		expect(note('http://json-schema.org/draft-07/schema#')).toBe(undefined);
		expect(
			schemaLeftOut({ name: 'a.json', text: '{}' }, { schema: '{}' })
		).toBe(undefined);
	});

	it('links addresses only', () => {
		const left = schemaLeftOut(naming(WEB), {}, { alone: true })!;
		expect(schemaNoteParts(left).map((p) => p.href)).toEqual([
			undefined,
			WEB,
			undefined
		]);
		expect(
			schemaNoteParts(schemaLeftOut(naming('gone.json'), {})!).some(
				(p) => p.href
			)
		).toBe(false);
	});

	it('hides an address a mask covers', () => {
		const left = schemaLeftOut(naming(WEB), {});
		const under = leftOutUnderMasks(left, {
			'$.$schema': { mask: 'redact' }
		})!;
		expect(schemaNote(under)).not.toContain('example.com');
		expect(leftOutUnderMasks(left, { total: { mask: 'redact' } })).toBe(left);
		expect(leftOutUnderMasks(left, { $: { mask: 'redact' } })).toBe(undefined);
	});
});
