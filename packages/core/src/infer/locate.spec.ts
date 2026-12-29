import { describe, expect, it } from 'vitest';
import { delimitedLayout } from './formats/csv';
import {
	locate,
	pathAt,
	sourceOf,
	valueRange,
	type TextFormat
} from './locate';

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
	it('a YAML field a merge key or an alias brings in, where its anchor writes it', () => {
		const yaml =
			'base: &b {x: 1, y: 2}\nmore: &m {w: 0, y: 3}\nchild:\n  <<: [*b, *m]\n  z: 2\n  y: 9\ncopy: *b\n';
		expect(at(yaml, ['child', 'x'], 'yaml')).toBe('x: 1');
		expect(at(yaml, ['child', 'w'], 'yaml')).toBe('w: 0');
		expect(at(yaml, ['child', 'y'], 'yaml')).toBe('y: 9');
		expect(at(yaml, ['copy', 'y'], 'yaml')).toBe('y: 2');
		expect(sourceOf(yaml, ['child', 'x'], 'yaml')?.text).toBe('1');
		const one = 'base: &b {x: 1}\nchild: {<<: *b, z: 2}\n';
		expect(at(one, ['child', 'x'], 'yaml')).toBe('x: 1');
	});
	it('a YAML key written as null, by the name parsing gives it', () => {
		const yaml = '~:\n  port: 80\n';
		expect(at(yaml, ['', 'port'], 'yaml')).toBe('port: 80');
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
		expect(pathAt(csv, csv.indexOf('plain'), 'csv')).toEqual([1, 'note']);
		expect(pathAt(csv, csv.indexOf('lines'), 'csv')).toEqual([0, 'note']);
		expect(pathAt(csv, csv.indexOf('4'), 'csv')).toEqual([1, 'n']);
		// Past the header's last column: the column named by its place, as shown in the table.
		expect(pathAt('a,b\n1,2,3\n4,5\n6,7\n', 8, 'csv')).toEqual([0, 'column 3']);
		expect(at('a,b\n1,2,3\n4,5\n6,7\n', [0, 'column 3'], 'csv')).toBe('3');
	});
	it('CSV with no header finds the first row as row 0, as the table shows it', () => {
		const csv = '1,google.com\n2,cloudflare.com\n';
		expect(at(csv, [0, 'column 2'], 'csv')).toBe('google.com');
		expect(pathAt(csv, csv.indexOf('cloudflare'), 'csv')).toEqual([
			1,
			'column 2'
		]);
	});

	it('CSV read as the aui file’s header says finds the rows that reading shows', () => {
		const survey = '1,2,3\n4,5,2\n3,3,1\n';
		// Guessed headerless: row 0 is the first line. Read with a header: row 0 is the second.
		expect(locate(survey, [0], 'csv')).toEqual({ start: 0, end: 5 });
		expect(locate(survey, [0], 'csv', { header: true })).toEqual({
			start: 6,
			end: 11
		});
		expect(pathAt(survey, 7, 'csv', { header: true })).toEqual([0, '1']);
	});

	it('CSV with a quote inside a field (an inch mark) finds the fields the table shows', () => {
		const csv = 'id,height,city\n1,5\'3",Lleida\n2, "6\'1""",Brno\n';
		expect(at(csv, [0, 'height'], 'csv')).toBe('5\'3"');
		expect(at(csv, [0, 'city'], 'csv')).toBe('Lleida');
		expect(at(csv, [1, 'height'], 'csv')).toBe(' "6\'1"""');
		expect(at(csv, [1, 'city'], 'csv')).toBe('Brno');
		expect(pathAt(csv, csv.indexOf('Lleida'), 'csv')).toEqual([0, 'city']);
	});
	it('CSV read only up to the cursor or the row finds what reading it all does', () => {
		const texts = [
			'﻿id,note,n\r\n1,"two\r\nlines, quoted",3\r\n2,plain,4\r\n\r\n3,"a ""b""",5',
			'a,b\n1,2\n3,4\n',
			'a;b\n"x\ny";2\n'
		];
		for (const text of texts) {
			const layout = delimitedLayout(text);
			const all = layout.rows;
			/** Finds the path at an offset from the whole text's layout: the row, and the field it's in. */
			const expected = (offset: number) => {
				const i = all.findIndex((r) => offset <= r.end);
				if (i < 0) return [];
				if (offset < all[i].start) return [i];
				const field = all[i].fields.findIndex(
					(f) => offset >= f.start && offset <= f.end
				);
				const name = layout.names[field];
				return field < 0 || name === undefined ? [i] : [i, name];
			};
			for (let offset = 0; offset <= text.length + 1; offset++)
				expect(pathAt(text, offset, 'csv'), `${text} @${offset}`).toEqual(
					expected(offset)
				);
			for (let row = 0; row <= all.length; row++)
				expect(locate(text, [row], 'csv'), `${text} row ${row}`).toEqual(
					all[row] && { start: all[row].start, end: all[row].end }
				);
		}
	});
});

describe('locate, many paths in one text', () => {
	it('finds each row of a CSV in any order, and reads a changed text afresh', () => {
		const rows = Array.from({ length: 50 }, (_, i) => `${i},n${i}`);
		const csv = `id,name\n${rows.join('\n')}\n`;
		for (const i of [3, 40, 0, 49, 12, 50])
			expect(at(csv, [i, 'name'], 'csv'), `row ${i}`).toBe(
				i < 50 ? `n${i}` : undefined
			);
		const edited = csv.replace('n40', 'x40');
		expect(at(edited, [40, 'name'], 'csv')).toBe('x40');
	});

	it('reads a changed JSON text afresh', () => {
		expect(at('{"a": 1}', ['a'])).toBe('"a": 1');
		expect(at('{"a": 22}', ['a'])).toBe('"a": 22');
	});

	it('finds a log’s rows as they change', () => {
		const line = (i: number) => `2026-10-27 11:0${i}:00 INFO started ${i}`;
		const log = [0, 1, 2].map(line).join('\n');
		expect(at(log, [2], 'log')).toBe(line(2));
		expect(at(`${log}\n${line(3)}`, [3], 'log')).toBe(line(3));
	});
});

describe('pathAt', () => {
	/** Finds the path at the first occurrence of `marker` in the text. */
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
		expect(pathOf('~:\n  port: 80\n', '80', 'yaml')).toEqual(['', 'port']);
	});
	it('round trip: what a path locates, its offset finds again', () => {
		const json = '{ "a": { "b": [1, { "c": true }] } }';
		const r = locate(json, ['a', 'b', 1, 'c'])!;
		expect(pathAt(json, r.start + 1)).toEqual(['a', 'b', 1, 'c']);
	});
});

describe('markdown', () => {
	const md = [
		'---',
		'title: Query log',
		'---',
		'## 12:42:45 · orders',
		'',
		'```sql',
		'select Id, Name from orders',
		'```',
		'',
		'| Id | Name |',
		'|---|---|',
		'| 781 | Ann \\| Bo |',
		'| 782 | Cy |',
		'',
		'_2 rows · 1.4 s_',
		''
	].join('\n');
	const at = (path: (string | number)[]) => {
		const r = locate(md, path, 'markdown');
		return r && md.slice(r.start, r.end);
	};

	it('finds a table’s column names as the table, not as one of its rows', () => {
		expect(at(['blocks', 1, 'names', 1])).toBe(
			'| Id | Name |\n|---|---|\n| 781 | Ann \\| Bo |\n| 782 | Cy |'
		);
	});

	it('finds a front matter field, a text block’s element, a table’s row and cell', () => {
		expect(at(['frontMatter', 'title'])).toBe('title: Query log');
		expect(at(['blocks', 0, 'text', 0])).toBe('## 12:42:45 · orders');
		expect(at(['blocks', 0, 'text', 1])).toBe(
			'```sql\nselect Id, Name from orders\n```'
		);
		expect(at(['blocks', 1, 'rows', 0])).toBe('| 781 | Ann \\| Bo |');
		expect(at(['blocks', 1, 'rows', 0, 'Name'])).toBe('Ann \\| Bo');
		expect(at(['blocks', 1, 'rows', 1, 'Id'])).toBe('782');
		expect(at(['blocks', 2, 'text', 0])).toBe('_2 rows · 1.4 s_');
	});

	it('names the part at a place in the text, the way back', () => {
		const offset = (s: string) => md.indexOf(s);
		expect(pathAt(md, offset('Query log'), 'markdown')).toEqual([
			'frontMatter',
			'title'
		]);
		expect(pathAt(md, offset('select'), 'markdown')).toEqual([
			'blocks',
			0,
			'text',
			1
		]);
		expect(pathAt(md, offset('782'), 'markdown')).toEqual([
			'blocks',
			1,
			'rows',
			1
		]);
	});

	it('finds a value inside a fence of data, and names it the way back', () => {
		const fenced = [
			'Orders:',
			'',
			'```json',
			'[{ "id": 1, "item": "lamp" }, { "id": 2, "item": "desk" }]',
			'```',
			'',
			'```csv',
			'sku,qty',
			'A-1,4',
			'B-2,7',
			'```',
			'',
			'```log',
			'2026-10-27 11:06:46,341 INFO  [main] c.e.App - Started',
			'2026-10-27 11:07:28,175 WARN  [main] c.e.Stock - Slow: 2357 ms',
			'```',
			'',
			'  ```yaml',
			'  a: 1',
			'  ```',
			''
		].join('\n');
		const slice = (path: (string | number)[]) => {
			const r = locate(fenced, path, 'markdown');
			return r && fenced.slice(r.start, r.end);
		};
		expect(slice(['blocks', 1, 'value', 1, 'item'])).toBe('"item": "desk"');
		expect(slice(['blocks', 2, 'value', 1, 'qty'])).toBe('7');
		expect(slice(['blocks', 3, 'value', 1, 'message'])).toBe(
			'2026-10-27 11:07:28,175 WARN  [main] c.e.Stock - Slow: 2357 ms'
		);
		// An indented fence's code keeps its indent, which YAML reads the same.
		expect(slice(['blocks', 4, 'value', 'a'])).toBe('a: 1');
		// A path its code doesn't have lands on the whole fence.
		expect(slice(['blocks', 2, 'value', 9, 'qty'])).toBe(
			'```csv\nsku,qty\nA-1,4\nB-2,7\n```'
		);

		const offset = (s: string) => fenced.indexOf(s);
		expect(pathAt(fenced, offset('desk'), 'markdown')).toEqual([
			'blocks',
			1,
			'value',
			1,
			'item'
		]);
		expect(pathAt(fenced, offset('7\n'), 'markdown')).toEqual([
			'blocks',
			2,
			'value',
			1,
			'qty'
		]);
	});

	it('a table as written: its pipes, in markdown', () => {
		expect(sourceOf(md, ['blocks', 1, 'rows'], 'markdown')).toEqual({
			text: '| Id | Name |\n|---|---|\n| 781 | Ann \\| Bo |\n| 782 | Cy |',
			language: 'md',
			line: 10
		});
		expect(sourceOf(md, ['blocks', 0, 'text'], 'markdown')).toBeUndefined();
	});

	it('a fence of data as written in the page, and a value inside it', () => {
		const page = [
			'Options:',
			'',
			'```json #option',
			'{',
			'\t"amount": { "aggregate": "sum" }',
			'}',
			'```',
			''
		].join('\n');
		expect(sourceOf(page, ['blocks', 1, 'value'], 'markdown')).toEqual({
			text: '{\n\t"amount": { "aggregate": "sum" }\n}',
			language: 'json',
			line: 4
		});
		expect(
			sourceOf(page, ['blocks', 1, 'value', 'amount'], 'markdown')?.text
		).toBe('{ "aggregate": "sum" }');
	});
});

describe('sourceOf', () => {
	it('JSON: the value without its key, comments kept, its lines moved left as one', () => {
		const json =
			'{\n\t"orders": [\n\t\t// first\n\t\t{ "id": 1 },\n\t\t{ "id": 2 }\n\t]\n}';
		expect(sourceOf(json, ['orders'])).toEqual({
			text: '[\n\t// first\n\t{ "id": 1 },\n\t{ "id": 2 }\n]',
			language: 'json',
			line: 2
		});
		expect(sourceOf(json, [])?.text).toBe(json);
	});
	it('YAML: a list under a key, as it would be written alone', () => {
		const yaml =
			'spec:\n  ports:\n    - port: 80 # http\n    - port: 443\nkind: Service\n';
		expect(sourceOf(yaml, ['spec', 'ports'], 'yaml')).toEqual({
			text: '- port: 80 # http\n- port: 443',
			language: 'yaml',
			line: 3
		});
	});
	it('nothing where the text doesn’t hold exactly that value', () => {
		expect(sourceOf('{"a": [1]}', ['a', 'b'])).toBeUndefined();
		expect(sourceOf('a: 1\n', ['b'], 'yaml')).toBeUndefined();
		expect(sourceOf('a,b\n1,2\n', [0], 'csv')).toBeUndefined();
		expect(sourceOf('<a/>', [], 'xml')).toBeUndefined();
	});
});

describe('valueRange', () => {
	const value = (
		text: string,
		path: (string | number)[],
		format: TextFormat = 'json'
	) => {
		const r = valueRange(text, path, format);
		return r && text.slice(r.start, r.end);
	};

	it('JSON, YAML and CSV: the value without its key, a string without its quotes', () => {
		expect(value('{ "a": { "b": "x\\"y" }, "n": 5 }', ['a', 'b'])).toBe(
			'x\\"y'
		);
		expect(value('{ "a": { "b": 1 } }', ['a'])).toBe('{ "b": 1 }');
		expect(value('{ "n": 5 }', ['n'])).toBe('5');
		expect(value("a: 'it''s'\nb: plain # note\n", ['a'], 'yaml')).toBe("it''s");
		expect(value("a: 'it''s'\nb: plain # note\n", ['b'], 'yaml')).toBe('plain');
		expect(value('a,b\n1,"x,y"\n', [0, 'b'], 'csv')).toBe('x,y');
		expect(value('a,b\n1,2\n', [0], 'csv')).toBe('1,2');
	});

	it('nothing where the text has no range of that value alone', () => {
		expect(value('{ "a": 1 }', ['a', 'b'])).toBeUndefined();
		expect(value('a,b\n1,2\n', [0, 'c'], 'csv')).toBeUndefined();
		expect(value('a = 1\n', ['a'], 'toml')).toBeUndefined();
		expect(value('<a/>', [], 'xml')).toBeUndefined();
	});

	it('markdown: a front matter field’s value, a table’s cell, a value in a fence of data', () => {
		const md = [
			'---',
			'title: "Keys"',
			'---',
			'| Name | Email |',
			'|---|---|',
			'| Ann | [ann@x.com](mailto:ann@x.com) |',
			'',
			'```json',
			'{ "card": "4242" }',
			'```',
			''
		].join('\n');
		const at = (path: (string | number)[]) => value(md, path, 'markdown');
		expect(at(['frontMatter', 'title'])).toBe('Keys');
		expect(at(['blocks', 0, 'rows', 0, 'Email'])).toBe(
			'[ann@x.com](mailto:ann@x.com)'
		);
		expect(at(['blocks', 0, 'rows', 0])).toBe(
			'| Ann | [ann@x.com](mailto:ann@x.com) |'
		);
		expect(at(['blocks', 1, 'value', 'card'])).toBe('4242');
		expect(at(['blocks', 1, 'value'])).toBe('{ "card": "4242" }');
		// A table whole, a column it doesn't have, a path the fence's code doesn't have.
		expect(at(['blocks', 0, 'rows'])).toBeUndefined();
		expect(at(['blocks', 0, 'rows', 0, 'Phone'])).toBeUndefined();
		expect(at(['blocks', 1, 'value', 'other'])).toBeUndefined();
		expect(
			value('+++\na = 1\n+++\n', ['frontMatter', 'a'], 'markdown')
		).toBeUndefined();
	});
});

describe('front matter that doesn’t read', () => {
	const BROKEN = '---\na: b: c\n---\nText\n';
	it('is one place, whole', () => {
		const at = BROKEN.indexOf('b: c');
		expect(pathAt(BROKEN, at, 'markdown')).toEqual(['frontMatter']);
		const r = locate(BROKEN, ['frontMatter'], 'markdown')!;
		expect(BROKEN.slice(r.start, r.end)).toBe('a: b: c');
	});
});
