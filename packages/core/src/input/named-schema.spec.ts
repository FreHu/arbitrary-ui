import { describe, expect, it } from 'vitest';
import { namedSchema, SCHEMA_WITHIN } from './named-schema';

const path = (text: string, name = 'orders.json') =>
	namedSchema(text, name)?.path;

describe('the schema a JSON file names', () => {
	it('is a path in the folder, or an address on the web', () => {
		expect(path('{ "$schema": "./schemas/orders.json", "a": 1 }')).toBe(
			'schemas/orders.json'
		);
		expect(path('{"a": [{"b": 1}], "$schema": "s.json#"}')).toBe('s.json');
		expect(
			namedSchema('{"$schema":"http://json.schemastore.org/package#"}')
		).toEqual({
			written: 'http://json.schemastore.org/package#',
			url: 'https://json.schemastore.org/package'
		});
	});

	it('is told of one out of reach, as neither', () => {
		for (const written of ['../secret.json', '/etc/x.json', 'file:///x.json'])
			expect(namedSchema(`{"$schema":"${written}"}`)).toEqual({ written });
	});

	it('is read at the top level only, never from a comment', () => {
		for (const text of [
			'{ // "$schema": "./old.json"\n "a": 1 }',
			'{ /* "$schema": "./old.json" */ "a": 1 }',
			'{"config": {"$schema": "./old.json"}}',
			'[{"$schema": "./old.json"}]',
			'{"a": "$schema", "b": "./old.json"}',
			'{"$schema": {"a": "./old.json"}}'
		])
			expect(namedSchema(text, 'a.jsonc'), text).toBeUndefined();
		expect(path('// one\n{ // two\n "$schema": "./new.json" }')).toBe(
			'new.json'
		);
	});

	it('is none for a draft, which the validator knows', () => {
		expect(
			namedSchema('{"$schema":"http://json-schema.org/draft-07/schema#"}')
		).toBeUndefined();
		expect(
			namedSchema('{"$schema":"https://json-schema.org/draft/2020-12/schema"}')
		).toBeUndefined();
	});

	it('is none where the start read ends inside its address', () => {
		const pad = ' '.repeat(SCHEMA_WITHIN - 30);
		expect(path(`{${pad}"$schema": "schemas/a-long-name.json"}`)).toBe(
			undefined
		);
		expect(path('{"$schema": "schemas/a')).toBe(undefined);
	});

	it('is none in a file that is no JSON or YAML', () => {
		const text = '{"$schema": "./s.json"}';
		expect(path(text, 'notes.md')).toBe(undefined);
		expect(path(text, 'log.ndjson')).toBe(undefined);
		expect(namedSchema(text)?.path).toBe('s.json');
	});

	it('takes no time on text made to slow it', () => {
		const started = performance.now();
		for (const s of ['// ', '/* ', '{', '"$schema"', '# '])
			for (const name of ['a.json', 'a.yaml'])
				namedSchema(s.repeat(SCHEMA_WITHIN), name);
		expect(performance.now() - started).toBeLessThan(500);
	});
});

describe('the schema a YAML file names', () => {
	it('is in the comment its editors read, or a key at the top', () => {
		for (const text of [
			'# yaml-language-server: $schema=./s.json\na: 1',
			'# A note\n# yaml-language-server: $schema=s.json\n$schema: other.json',
			'# $schema: ./s.json\na: 1',
			'a: 1\n$schema: ./s.json # ours\n',
			'"$schema": "s.json"',
			"$schema: 's.json'\r\na: 1",
			'{ "$schema": "s.json" }'
		])
			expect(path(text, 'orders.yaml'), text).toBe('s.json');
	});

	it('is none deeper in the data', () => {
		expect(path('config:\n  $schema: s.json', 'a.yml')).toBe(undefined);
		expect(
			path('text: "# yaml-language-server: $schema=s.json"', 'a.yml')
		).toBe(undefined);
	});
});
