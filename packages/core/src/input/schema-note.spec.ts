import { describe, expect, it } from 'vitest';
import {
	leftOutUnderMasks,
	schemaAction,
	schemaLeftOut,
	schemaNote,
	schemaNoteParts,
	type SchemaFailure,
	type SchemaLoad,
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
			`Checked against orders.schema.json, not the schema named for this data: ${WEB}.`
		);
	});

	it('says so of one an aui file names, unless one that goes before it is in use', () => {
		const of = (schema: string) => ({
			name: 'orders-06.csv',
			text: 'id\n1',
			folderAuiText: JSON.stringify({
				$: { files: [{ $: { match: 'orders-*.csv', schema } }] }
			})
		});
		const said = (schema: string, read: SchemaRead = {}) => {
			const left = schemaLeftOut(of(schema), read);
			return left && schemaNote(left);
		};
		expect(said('gone.json')).toBe(
			"Not checked: couldn't read the schema gone.json."
		);
		expect(said('../orders.json')).toContain('../orders.json');
		expect(said(WEB)).toContain(`the schema is at ${WEB}`);
		expect(
			said('orders.json', { schema: '{}', schemaPath: 'orders.json' })
		).toBeUndefined();
		expect(said('gone.json', { schema: '{}' })).toBeUndefined();
		const own = {
			...of('orders.json'),
			auiText: '{ "$": { "schema": "gone.json" } }'
		};
		expect(
			schemaNote(
				schemaLeftOut(own, { schema: '{}', schemaPath: 'orders.json' })!
			)
		).toBe(
			'Checked against orders.json, not the schema named for this data: gone.json.'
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

	it('says what a host that loads schemas made of it, and what its button does', () => {
		const said = (state: SchemaLoad) => {
			const left = schemaLeftOut(naming(WEB), {}, { loads: { [WEB]: state } });
			return left && [schemaNote(left), schemaAction(left)?.again];
		};
		const at = `Not checked: the schema is at ${WEB}.`;
		expect(said({ why: 'loading' })).toBe(undefined);
		expect(said({ why: 'ask' })).toEqual([at, false]);
		expect(said({ why: 'off' })![0]).toContain('json.schemaDownload.enable');
		expect(said({ why: 'off' })![1]).toBe(undefined);
		expect(said({ why: 'untrusted' })![0]).toContain('trust this workspace');
		const failed = (failure: SchemaFailure) => said({ why: 'failed', failure });
		expect(failed({ reason: 'status', status: 404 })).toEqual([
			`${at} example.com answered with the error 404. Save it beside the data as orders.schema.json.`,
			true
		]);
		expect(failed({ reason: 'moved', to: 'https://other.example/' })).toEqual([
			`${at} It moved to other.example. Save it beside the data as orders.schema.json.`,
			false
		]);
		expect(failed({ reason: 'address' })![1]).toBe(undefined);
	});

	it('says which parts of a loaded schema wait for the reader', () => {
		const b = 'https://b.example/b.json';
		const read = {
			schema: `{"$ref": "${b}"}`,
			schemaPath: WEB,
			schemaFiles: {}
		};
		const left = schemaLeftOut(naming(WEB), read, {
			loads: { [b]: { why: 'ask' } }
		})!;
		expect(schemaNote(left)).toBe(
			`Partly checked: the schema also uses ${b}, not loaded yet.`
		);
		expect(schemaAction(left)).toEqual({ url: b, again: false });
	});

	it('says how old the copy in use is, once its site can’t be asked', () => {
		const loads: Record<string, SchemaLoad> = {
			[WEB]: {
				why: 'old',
				since: Date.UTC(2026, 11, 20, 12),
				failure: { reason: 'network' }
			}
		};
		const left = schemaLeftOut(
			naming(WEB),
			{ schema: '{}', schemaPath: WEB },
			{ loads }
		)!;
		expect(schemaNote(left, { locale: 'en-US' })).toBe(
			"Checked against a copy of the schema from Dec 20, 2026. Couldn't reach example.com."
		);
		expect(schemaAction(left)?.again).toBe(true);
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
