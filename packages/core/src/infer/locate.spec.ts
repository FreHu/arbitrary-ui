import { describe, expect, it } from 'vitest';
import { delimitedLayout } from './csv';
import { locate, pathAt, type TextFormat } from './locate';

const at = (
	text: string,
	path: (string | number)[],
	format: TextFormat = 'json'
) => {
	const r = locate(text, path, format);
	return r && text.slice(r.start, r.end);
};

describe('locate', () => {
	const json = `{
	// orders
	"orders": [
		{ "id": 1, "amount": 5 },
		{ "id": 2, "amount": 7, },
	],
	"a.b": { "c": true }
}`;
	it('finds a field, key and value, through objects and lists', () => {
		expect(at(json, ['orders', 1, 'amount'])).toBe('"amount": 7');
		expect(at(json, ['orders', '0'])).toBe('{ "id": 1, "amount": 5 }');
		expect(at(json, ['a.b', 'c'])).toBe('"c": true');
		expect(at(json, [])).toBe(json);
	});
	it('a path the text has only part of lands on that part', () => {
		expect(at(json, ['orders', 1, 'amount_EUR'])).toBe(
			'{ "id": 2, "amount": 7, }'
		);
	});
	it('YAML, one document or several', () => {
		const yaml =
			'kind: Service\nspec:\n  ports:\n    - port: 80\n    - port: 443\n';
		expect(at(yaml, ['spec', 'ports', 1, 'port'], 'yaml')).toBe('port: 443');
		const docs = 'kind: A\n---\nkind: B\nname: b\n';
		expect(at(docs, [1, 'name'], 'yaml')).toBe('name: b');
	});
	it('CSV: a row, or a field of it, a quoted line break or delimiter inside it', () => {
		const csv = 'id,note,n\r\n1,"two\nlines, quoted",3\r\n2,plain,4\r\n';
		expect(at(csv, [0, 'note'], 'csv')).toBe('"two\nlines, quoted"');
		expect(at(csv, [0, 'n'], 'csv')).toBe('3');
		expect(at(csv, [1, 'id'], 'csv')).toBe('2');
		expect(at(csv, [1], 'csv')).toBe('2,plain,4');
		// A column the header doesn't have (computed): the row.
		expect(at(csv, [1, 'total'], 'csv')).toBe('2,plain,4');
		const tsv = 'a\tb\n1\t2\n';
		expect(at(tsv, [0, 'b'], 'csv')).toBe('2');
		expect(pathAt(csv, csv.indexOf('plain'), 'csv')).toEqual([1]);
		expect(pathAt(csv, csv.indexOf('lines'), 'csv')).toEqual([0]);
	});
	it('CSV read only up to the cursor or the row finds what reading it all does', () => {
		const texts = [
			'﻿id,note,n\r\n1,"two\r\nlines, quoted",3\r\n2,plain,4\r\n\r\n3,"a ""b""",5',
			'a,b\n1,2\n3,4\n',
			'a;b\n"x\ny";2\n'
		];
		for (const text of texts) {
			const all = delimitedLayout(text).rows;
			for (let offset = 0; offset <= text.length + 1; offset++)
				expect(pathAt(text, offset, 'csv'), `${text} @${offset}`).toEqual(
					((i) => (i < 0 ? [] : [i]))(all.findIndex((r) => offset <= r.end))
				);
			for (let row = 0; row <= all.length; row++)
				expect(locate(text, [row], 'csv'), `${text} row ${row}`).toEqual(
					all[row]
				);
		}
	});
});

describe('pathAt', () => {
	/** The path at the first occurrence of `marker` in the text. */
	const pathOf = (text: string, marker: string, format: TextFormat = 'json') =>
		pathAt(text, text.indexOf(marker), format);

	it('JSON: on a key or its value, through objects and lists', () => {
		const json = '{ "orders": [ { "id": 1 }, { "id": 2, "amount": 7 } ] }';
		expect(pathOf(json, '7')).toEqual(['orders', 1, 'amount']);
		expect(pathOf(json, 'amount')).toEqual(['orders', 1, 'amount']);
	});
	it('JSON: between fields, after a comma at a line’s end, the object holding them', () => {
		const json = '{ "orders": [\n  { "id": 1,\n    "amount": 7 }\n] }';
		expect(pathAt(json, json.indexOf(',\n') + 1)).toEqual(['orders', 0]);
		// A key that is really empty stays.
		expect(pathOf('{ "": 5 }', '5')).toEqual(['']);
	});
	it('YAML: keys, values, list items, several documents', () => {
		const yaml =
			'kind: Service\nspec:\n  ports:\n    - port: 80\n    - port: 443\n';
		expect(pathOf(yaml, '443', 'yaml')).toEqual(['spec', 'ports', 1, 'port']);
		expect(pathOf(yaml, 'kind', 'yaml')).toEqual(['kind']);
		expect(pathOf(yaml, 'ports', 'yaml')).toEqual(['spec', 'ports']);
		const docs = 'kind: A\n---\nkind: B\nname: b\n';
		expect(pathOf(docs, 'name', 'yaml')).toEqual([1, 'name']);
	});
	it('round trip: what a path locates, its offset finds again', () => {
		const json = '{ "a": { "b": [1, { "c": true }] } }';
		const r = locate(json, ['a', 'b', 1, 'c'])!;
		expect(pathAt(json, r.start + 1)).toEqual(['a', 'b', 1, 'c']);
	});
});
