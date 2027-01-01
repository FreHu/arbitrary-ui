import { describe, expect, it, vi } from 'vitest';
import { copyWithAddedFields } from './data-copy';
import { cellReading, EACH, type AuiOptions } from './aui';
import type { DropOptions } from './drop-fields';
import { parseJson, stringify } from './json';
import { cols, rowsOf } from './infer-testing';
import { computeColumns } from './formula/table';
import { knownLocales, sourceText } from './values/source-locale';
import { parseResponse } from './wire';

const add: AuiOptions = { $: { columns: cols('...', 'customer.name') } };

describe('a copy of a data file with the added fields', () => {
	it('JSON keeps its indent and its final line break', () => {
		const text =
			'[\n\t{ "id": 1, "customer": { "name": "Ann" } },\n\t{ "id": 2, "customer": {} }\n]\n';
		const copy = copyWithAddedFields(text, 'orders.json', add)!;
		expect(copy.text).toBe(
			'[\n\t{\n\t\t"id": 1,\n\t\t"customer": {\n\t\t\t"name": "Ann"\n\t\t},\n\t\t"customer.name": "Ann"\n\t},\n\t{\n\t\t"id": 2,\n\t\t"customer": {},\n\t\t"customer.name": null\n\t}\n]\n'
		);
		expect(copy).toMatchObject({
			format: 'json',
			name: 'orders.with-fields.json',
			lost: []
		});
	});

	it('JSON keeps a long decimal as written, in a row that gains a field and beside the table', () => {
		const text =
			'{"rate":0.1234567890123456789012,"rows":[{"amount":0.1234567890123456789012,"customer":{"name":"Ann"}},{"amount":1,"customer":{}}]}';
		const copy = copyWithAddedFields(text, 'o.json', {
			'$.rows': { columns: cols('...', 'customer.name') }
		})!;
		expect(copy.added).toHaveLength(1);
		expect(copy.text.match(/0\.1234567890123456789012/g)).toHaveLength(2);
	});

	it('YAML keeps a long decimal as written in a row that gains a field', () => {
		const text =
			'- amount: 0.1234567890123456789012\n  customer: { name: Ann }\n';
		const copy = copyWithAddedFields(text, 'o.yaml', add)!;
		expect(copy.text).toContain('amount: 0.1234567890123456789012');
	});

	describe('numbers keep the spelling the file gives them', () => {
		const rows =
			'[{"a":1.50,"b":1E5,"c":1e400,"d":-0,"e":10.0,"in":{"n":2.50,"list":[1.10,1e2]}},{"a":2,"b":3,"c":4,"d":5,"e":6,"in":{"n":7}}]';
		const plus: AuiOptions = {
			$: { columns: cols('...', 'in.n'), compute: { double: 'a * 2' } }
		};
		it('in JSON, a number moved up among them; a formula’s as worked out', () => {
			expect(copyWithAddedFields(rows, 'o.json', plus)!.text).toBe(
				'[{"a":1.50,"double":3,"b":1E5,"c":1e400,"d":-0,"e":10.0,"in":{"n":2.50,"list":[1.10,1e2]},"in.n":2.50},{"a":2,"double":4,"b":3,"c":4,"d":5,"e":6,"in":{"n":7},"in.n":7}]'
			);
		});

		it('in JSON with no field added, in JSONC and in a table inside a row', () => {
			expect(copyWithAddedFields(rows, 'o.json', {})!.text).toBe(rows);
			expect(copyWithAddedFields(`// a\n${rows}`, 'o.jsonc', {})!.text).toBe(
				rows
			);
			const nested =
				'[{"id":1,"lines":[{"p":1.50,"x":{"y":3.0}},{"p":2.00,"x":{"y":4}}]},{"id":2,"lines":[{"p":3.10,"x":{"y":5}},{"p":4,"x":{"y":6}}]}]';
			const copy = copyWithAddedFields(nested, 'o.json', {
				'$[*].lines': { columns: cols('...', 'x.y') }
			})!;
			expect(copy.text).toContain('{"p":1.50,"x":{"y":3.0},"x.y":3.0}');
			expect(copy.text).toContain('{"p":3.10,');
		});

		it('in JSON lines', () => {
			const line = '{"level":30,"ms":1.50,"req":{"t":2.0}}';
			const copy = copyWithAddedFields(`${line}\n${line}\n`, 'a.ndjson', {
				$: { columns: cols('...', 'req.t') }
			})!;
			expect(copy.text.split('\n')[0]).toBe(
				'{"level":30,"ms":1.50,"req":{"t":2.0},"req.t":2.0}'
			);
		});

		it('in JSON lines with a progress bar, which a bare carriage return ends a line in', () => {
			const line = '{"ms":1.50}';
			const copy = copyWithAddedFields(
				`${line}\n${line}\n10%\rdone\n${line}\n`,
				'a.log',
				{}
			)!;
			expect(copy.text).toBe(
				`${line}\n${line}\n{"message":"10%"}\n{"message":"done"}\n${line}\n`
			);
		});

		it('in YAML, merged and aliased ones too', () => {
			const text =
				'- &one\n  a: 1.50\n  b: 0x1F\n  c: 1e400\n  d: 1E5\n  in:\n    n: .inf\n    list:\n      - 2.0\n- <<: *one\n  d: 3.10\n';
			const copy = copyWithAddedFields(text, 'o.yaml', {
				$: { columns: cols('...', 'in.n') }
			})!;
			expect(copy.text.match(/a: 1\.50\n/g)).toHaveLength(2);
			expect(copy.text).toContain('b: 0x1F\n');
			expect(copy.text).toContain('c: 1e400\n');
			expect(copy.text).toContain('d: 1E5\n');
			expect(copy.text).toContain('- 2.0\n');
			expect(copy.text).toContain('in.n: .inf\n');
			expect(copy.text).toContain('d: 3.10\n');
		});

		it('from TOML where JSON has the spelling, else with the same decimals', () => {
			const text = [
				'1234 = 1.50 # 2.50',
				'day = 1979-05-27',
				'at = 1979-05-27 07:32:00',
				'text = "= 1.50"',
				'long = """',
				'x = 3.10',
				'"""',
				'mixed = [1.10, { 5 = 1E5, z = {} }, 0x1F, [2.0],',
				'  4.0]',
				'big = 1_000.50',
				'[[p.1]]',
				'v = 1.0',
				'[[p.1]]',
				'v = +2.0'
			].join('\n');
			const out = copyWithAddedFields(text, 'o.toml', {})!.text;
			expect(out).toContain('"1234": 1.50,');
			expect(out).toContain('"day": "1979-05-27"');
			expect(out).toContain('"text": "= 1.50"');
			expect(out).toContain('"long": "x = 3.10\\n"');
			expect(out.replace(/\s+/g, '')).toContain(
				'"mixed":[1.10,{"5":1E5,"z":{}},31,[2.0],4.0]'
			);
			expect(out).toContain('"big": 1000.50');
			expect(out.replace(/\s+/g, '')).toContain('[{"v":1.0},{"v":2.0}]');
		});

		it('from XML, whose copy is JSON', () => {
			const out = copyWithAddedFields(
				'<o><i w="1.50"><p>2.00</p><q>1.10</q><q>3</q></i><i w="2"><p>3</p><q>4</q></i></o>',
				'o.xml',
				{}
			)!.text.replace(/\s+/g, '');
			expect(out).toContain('"@w":1.50,"p":2.00,"q":[1.10,3]');
		});

		it('but a masked one is written masked, and nothing else changes its spelling later', () => {
			expect(
				copyWithAddedFields('[{"a":1.50,"b":2.50},{"a":3,"b":4}]', 'o.json', {
					'$[*].a': { mask: 'redact' }
				})!.text
			).toMatch(/^\[\{"a":"[^"]+","b":2\.50\}/);
			// The copy's readers alone keep spellings: the page's JSON writes the number.
			expect(stringify(parseJson('{"a":1.50}'))).toBe('{"a":1.5}');
		});
	});

	it('JSON on one line stays on one line', () => {
		const copy = copyWithAddedFields(
			'[{"id":1,"customer":{"name":"Ann"}},{"id":2,"customer":{"name":"Ben"}}]',
			'o.json',
			add
		)!;
		expect(copy.text).toBe(
			'[{"id":1,"customer":{"name":"Ann"},"customer.name":"Ann"},{"id":2,"customer":{"name":"Ben"},"customer.name":"Ben"}]'
		);
	});

	it("XML is written as JSON, and says its format doesn't come along", () => {
		const copy = copyWithAddedFields(
			'<orders><order id="1"><n>Ann</n></order></orders>',
			'orders.xml',
			{ '$.orders.order': { columns: cols('...', 'n.length') } }
		)!;
		expect(copy).toMatchObject({
			format: 'json',
			name: 'orders.with-fields.json',
			lost: ['format']
		});
		expect(JSON.parse(copy.text)).toMatchObject({
			orders: { order: { '@id': 1, n: 'Ann' } }
		});
	});

	it("JSONC is written as JSON, and says its comments don't come along", () => {
		const text =
			'// orders\n[{ "id": 1, "customer": { "name": "Ann" }, }, { "id": 2, "customer": { "name": "Ben" } },]';
		const copy = copyWithAddedFields(text, 'o.jsonc', add)!;
		expect(JSON.parse(copy.text)).toEqual([
			{
				id: 1,
				customer: { name: 'Ann' },
				'customer.name': 'Ann'
			},
			{
				id: 2,
				customer: { name: 'Ben' },
				'customer.name': 'Ben'
			}
		]);
		expect(copy.lost).toEqual(['comments']);
	});

	it('YAML is written as YAML, each document as one', () => {
		const first =
			'# orders\n- id: 1\n  customer: { name: Ann }\n- id: 2\n  customer: { name: Ben }\n';
		const one = copyWithAddedFields(first, 'o.yaml', add)!;
		expect(one.text).toBe(
			'- id: 1\n  customer:\n    name: Ann\n  customer.name: Ann\n- id: 2\n  customer:\n    name: Ben\n  customer.name: Ben\n'
		);
		expect(one).toMatchObject({ format: 'yaml', lost: ['comments'] });
		const two = copyWithAddedFields(`${first}---\nid: 3\n`, 'o.yaml', {})!;
		expect(two.text.split('---\n')).toHaveLength(2);
		expect(two.added).toEqual([]);
	});

	it("CSV keeps its cells as written, the new column beside its source, the file's line ends", () => {
		const text =
			'﻿id;placed;tags;zip\r\n007;2026-04-01;"gift|x";01000\r\n8;2026-04-03;a|b|c;02000\r\n';
		const copy = copyWithAddedFields(text, 'o.csv', {
			$: {
				compute: {
					'since placed': 'since(placed)',
					'tag count': 'count(tags[])'
				}
			},
			tags: { separator: '|' }
		})!;
		expect(copy.text).toBe(
			'﻿id;placed;since placed;tags;tag count;zip\r\n007;2026-04-01;;gift|x;2;01000\r\n8;2026-04-03;172800000;a|b|c;3;02000\r\n'
		);
		expect(copy.format).toBe('csv');
	});

	it('CSV writes money a formula works out as its amount, a column of numbers', () => {
		const text = 'item,total,currency\na,10,EUR\nb,2.5,EUR\n';
		const copy = copyWithAddedFields(text, 'o.csv', {
			$: { compute: { 'with VAT': 'round(total * 1.21, 2)' } }
		})!;
		expect(copy.text).toBe(
			'item,total,with VAT,currency\na,10,12.1,EUR\nb,2.5,3.03,EUR\n'
		);
	});

	it('CSV keeps an empty text as "" and a missing value as nothing, as PostgreSQL writes them', () => {
		const text = 'id,note,tag\n1,"",\n2,x,y\n';
		expect(copyWithAddedFields(text, 'o.csv', {})!.text).toBe(text);
	});

	it('CSV keeps a field past the header, under a heading left blank', () => {
		const text = 'a,b\n1,2,3\n4,5\n6,7\n';
		expect(copyWithAddedFields(text, 'o.csv', {})!.text).toBe(
			'a,b,\n1,2,3\n4,5,\n6,7,\n'
		);
	});

	it('TSV quotes a tab, and a masked cell is written masked', () => {
		const text = 'name\tcard\nAnn\t4242 4242 4242 4242\n"B\ten"\t\n';
		const copy = copyWithAddedFields(text, 'o.tsv', {
			card: { mask: 'ends' }
		})!;
		expect(copy.text).toBe('name\tcard\nAnn\t•••• •••• •••• 4242\n"B\ten"\t\n');
	});

	it('JSON lines keep each line as written, a pino level a number', () => {
		const text =
			'{"level":30,"time":1793091701000,"req":{"url":"/a"}}\n{"level":50,"time":1793091704000,"req":{"url":"/b"}}\n';
		const copy = copyWithAddedFields(text, 'app.log', {
			$: {
				columns: cols('...', 'req.url'),
				compute: { 'since previous': 'since(time)' }
			}
		})!;
		expect(copy.text).toBe(
			'{"level":30,"time":1793091701000,"since previous":null,"req":{"url":"/a"},"req.url":"/a"}\n{"level":50,"time":1793091704000,"since previous":3000,"req":{"url":"/b"},"req.url":"/b"}\n'
		);
		expect(copy).toMatchObject({ format: 'ndjson', lost: [] });
	});

	it('a log in a format it can’t write comes out as JSON lines, and says so', () => {
		const text =
			'level=info msg="started" port=80\nlevel=warn msg="slow" port=81\n';
		const copy = copyWithAddedFields(text, 'app.log', {})!;
		expect(copy.text.split('\n')[0]).toBe(
			'{"level":"info","msg":"started","port":80}'
		);
		expect(copy).toMatchObject({
			name: 'app.with-fields.ndjson',
			lost: ['format']
		});
	});

	it("markdown has no tables to add to: there's no copy", () => {
		expect(copyWithAddedFields('# Hi', 'notes.md', add)).toBe(undefined);
	});

	it('drops columns with pick, drop and hidden across JSON, CSV and JSON lines', () => {
		const json = JSON.stringify([
			{ id: 1, name: 'Ann', email: 'ann@example.com', secret: 'x' },
			{ id: 2, name: 'Ben', email: 'ben@example.com', secret: 'y' }
		]);
		const dropped = copyWithAddedFields(
			json,
			'orders.json',
			{ secret: { hidden: true } },
			undefined,
			{ hidden: true, drop: ['email'] }
		)!;
		expect(JSON.parse(dropped.text)).toEqual([
			{ id: 1, name: 'Ann' },
			{ id: 2, name: 'Ben' }
		]);
		expect(dropped.dropped).toEqual([
			{ path: [], fields: ['email', 'secret'] }
		]);

		const csv = 'id,zip,email\n1,00100,a@x\n2,01234,b@x\n';
		const csvCopy = copyWithAddedFields(csv, 'orders.csv', {}, undefined, {
			pick: ['id', 'zip']
		})!;
		// Kept CSV cells stay verbatim, leading zeros included.
		expect(csvCopy.text).toBe('id,zip\n1,00100\n2,01234\n');

		const ndjson =
			'{"level":30,"msg":"ok","token":"abc"}\n{"level":50,"msg":"err","token":"def"}\n';
		const ndCopy = copyWithAddedFields(ndjson, 'app.jsonl', {}, undefined, {
			drop: ['token']
		})!;
		expect(ndCopy.text).toBe(
			'{"level":30,"msg":"ok"}\n{"level":50,"msg":"err"}\n'
		);
	});

	it('applies pick and drop only to the outermost table, leaving nested tables intact', () => {
		const orders = [
			{
				id: 1,
				email: 'ann@example.com',
				lineItems: [
					{ id: 10, sku: 'A-1', qty: 2, email: 'keep1@example.com' },
					{ id: 11, sku: 'A-2', qty: 1, email: 'keep2@example.com' }
				]
			},
			{
				id: 2,
				email: 'ben@example.com',
				lineItems: [
					{ id: 20, sku: 'B-1', qty: 3, email: 'keep3@example.com' },
					{ id: 21, sku: 'B-2', qty: 4, email: 'keep4@example.com' }
				]
			}
		];
		const nested = JSON.stringify({ orders });
		const picked = copyWithAddedFields(nested, 'shop.json', {}, undefined, {
			pick: ['id', 'lineItems']
		})!;
		expect(JSON.parse(picked.text)).toEqual({
			orders: orders.map(({ id, lineItems }) => ({ id, lineItems }))
		});
		expect(picked.dropped).toEqual([{ path: ['orders'], fields: ['email'] }]);

		const dropped = copyWithAddedFields(nested, 'shop.json', {}, undefined, {
			drop: ['id', 'email']
		})!;
		expect(JSON.parse(dropped.text)).toEqual({
			orders: orders.map(({ lineItems }) => ({ lineItems }))
		});
		expect(dropped.dropped).toEqual([
			{ path: ['orders'], fields: ['id', 'email'] }
		]);

		// Root array table with nested table sharing column names.
		const rootDropped = copyWithAddedFields(
			JSON.stringify(orders),
			'orders.json',
			{ '$[].lineItems[].email': { hidden: true } },
			undefined,
			{ drop: ['id', 'email'], hidden: true }
		)!;
		expect(JSON.parse(rootDropped.text)).toEqual(
			orders.map(({ lineItems }) => ({
				lineItems: lineItems.map(({ id, sku, qty }) => ({ id, sku, qty }))
			}))
		);
		expect(rootDropped.dropped).toEqual([
			{ path: [], fields: ['id', 'email'] },
			{ path: [EACH, 'lineItems'], fields: ['email'] }
		]);
	});

	it('targets explicit tables with tables patterns, including nested tables and sibling tables', () => {
		const orders = [
			{
				id: 1,
				email: 'ann@example.com',
				lineItems: [
					{ id: 10, sku: 'A-1', email: 'drop1@example.com' },
					{ id: 11, sku: 'A-2', email: 'drop2@example.com' }
				]
			},
			{
				id: 2,
				email: 'ben@example.com',
				lineItems: [
					{ id: 20, sku: 'B-1', email: 'drop3@example.com' },
					{ id: 21, sku: 'B-2', email: 'drop4@example.com' }
				]
			}
		];
		const customers = [
			{ id: 'c1', email: 'c1@example.com' },
			{ id: 'c2', email: 'c2@example.com' }
		];
		const nested = JSON.stringify({ orders, customers });

		// Nested table only: outer orders and sibling customers keep email.
		const innerOnly = copyWithAddedFields(nested, 'shop.json', {}, undefined, {
			tables: ['$.orders[].lineItems'],
			drop: ['email']
		})!;
		expect(JSON.parse(innerOnly.text)).toEqual({
			orders: orders.map((o) => ({
				...o,
				lineItems: o.lineItems.map(({ id, sku }) => ({ id, sku }))
			})),
			customers
		});

		// One sibling table only with pick: orders stays untouched.
		const oneSibling = copyWithAddedFields(nested, 'shop.json', {}, undefined, {
			tables: ['$.customers'],
			pick: ['id']
		})!;
		expect(JSON.parse(oneSibling.text)).toEqual({
			orders,
			customers: [{ id: 'c1' }, { id: 'c2' }]
		});

		// Nested table only (including a 1-item array that shownTable skips): outer orders and sibling customers keep email.
		const withSingleItem = JSON.stringify({
			orders: [
				{
					id: 1,
					email: 'ann@example.com',
					lineItems: [{ id: 10, sku: 'A-1', email: 'drop-single@example.com' }]
				},
				orders[1]
			],
			customers
		});
		const singleInner = copyWithAddedFields(
			withSingleItem,
			'shop.json',
			{},
			undefined,
			{
				tables: ['$.orders[].lineItems'],
				drop: ['email']
			}
		)!;
		expect(JSON.parse(singleInner.text)).toEqual({
			orders: [
				{
					id: 1,
					email: 'ann@example.com',
					lineItems: [{ id: 10, sku: 'A-1' }]
				},
				{
					...orders[1],
					lineItems: orders[1].lineItems.map(({ id, sku }) => ({ id, sku }))
				}
			],
			customers
		});

		// Bare field name is not a path pattern.
		expect(() =>
			copyWithAddedFields(nested, 'shop.json', {}, undefined, {
				tables: ['orders'],
				drop: ['email']
			})
		).toThrow('--table: orders? A path such as $, $.orders');
	});

	describe('leaves out what the names and the data say, however many items there are', () => {
		const drop = (
			text: string,
			name: string,
			o: DropOptions,
			auiOptions: AuiOptions = {}
		) => copyWithAddedFields(text, name, auiOptions, undefined, o)!;
		const line = (sku: string, email: string) => ({ sku, email });
		const order = (id: number, n: number) => ({
			id,
			email: `${id}@x`,
			lines: Array.from({ length: n }, (_, i) => line(`S${i}`, 'l@x'))
		});

		it('from one item as from two: JSON, CSV, JSON lines and YAML', () => {
			for (const orders of [[order(1, 2)], [order(1, 1), order(2, 2)]]) {
				const kept = orders.map(({ id, lines }) => ({ id, lines }));
				const json = JSON.stringify(orders);
				for (const o of [{ drop: ['email'] }, { pick: ['id,lines'] }]) {
					const copy = drop(json, 'o.json', o);
					expect(JSON.parse(copy.text)).toEqual(kept);
					expect(copy.dropped).toEqual([{ path: [], fields: ['email'] }]);
				}
				const lines = orders.map((x) => `${JSON.stringify(x)}\n`).join('');
				expect(
					drop(lines, 'o.jsonl', { drop: ['email'] })
						.text.trim()
						.split('\n')
						.map((l) => JSON.parse(l) as unknown)
				).toEqual(kept);
				const yaml = drop(json, 'o.yaml', { drop: ['email'] }).text;
				expect(yaml.match(/email/g)).toHaveLength(
					orders.flatMap((x) => x.lines).length
				);
			}
			expect(drop('id,email\n1,a@x\n', 'o.csv', { drop: ['email'] }).text).toBe(
				'id\n1\n'
			);
		});

		it('from a list the page draws another way, and one that holds more than objects', () => {
			const graph = JSON.stringify({
				'@graph': [
					{ '@id': 'a', '@type': 'Person', knows: { '@id': 'b' } },
					{ '@id': 'b', '@type': 'Person', knows: { '@id': 'a' } }
				]
			});
			expect(drop(graph, 'g.json', { drop: ['@type'] }).text).not.toContain(
				'@type'
			);
			expect(
				drop('[{"a":1,"e":2},"text",{"e":3}]', 'm.json', { drop: ['e'] }).text
			).toBe('[{"a":1},"text",{}]');
		});

		it('hidden fields wherever they are, told by their place', () => {
			const orders = {
				email: 'top@x',
				orders: [
					{
						id: 1,
						customer: { name: 'Ann', email: 'a@x' },
						lines: [line('A', 'l')]
					},
					{ id: 2, customer: { name: 'Ben', email: 'b@x' }, lines: [] }
				]
			};
			const copy = drop(
				JSON.stringify(orders),
				'o.json',
				{ hidden: true },
				{ email: { hidden: true } }
			);
			expect(copy.text).not.toContain('email');
			expect(copy.dropped).toEqual([
				{ path: [], fields: ['email'] },
				{ path: ['orders', EACH, 'customer'], fields: ['email'] },
				{ path: ['orders', EACH, 'lines'], fields: ['email'] }
			]);
			const one = drop(
				JSON.stringify(orders),
				'o.json',
				{ hidden: true },
				{ '$.orders[].customer.email': { hidden: true } }
			);
			expect(one.text.match(/email/g)).toHaveLength(2);
		});

		it('records keyed by id by their fields, the page’s key column no field of theirs', () => {
			const people =
				'{"u1":{"name":"Ann","email":"a"},"u2":{"name":"Ben","email":"b"}}';
			const copy = drop(people, 'p.json', { pick: ['name'] });
			expect(copy.text).toBe('{"u1":{"name":"Ann"},"u2":{"name":"Ben"}}');
			expect(copy.dropped).toEqual([{ path: [], fields: ['email'] }]);
			// Not records: an object of parts, whose list is what the name is in.
			expect(
				drop(
					'{"data":{"orders":[{"id":1,"email":"a"}]},"meta":{"page":1}}',
					'd.json',
					{ drop: ['email'] }
				).text
			).toBe('{"data":{"orders":[{"id":1}]},"meta":{"page":1}}');
		});

		it('both CSV columns under one heading', () => {
			const copy = drop('id,email,email\n1,a,b\n2,c,d\n', 'o.csv', {
				drop: ['email']
			});
			expect(copy.text).toBe('id\n1\n2\n');
			expect(copy.dropped).toEqual([
				{ path: [], fields: ['email', 'email (2)'] }
			]);
		});

		it('a column whose name holds a comma, and a CSV’s that no row fills', () => {
			expect(
				drop('"Last, First",id,note\n"Berg, Ann",1,\n', 'o.csv', {
					drop: ['Last, First', 'note']
				}).text
			).toBe('id\n1\n');
		});

		it('into a file named by its format, where the data has no extension', () => {
			expect(drop('id,a\n1,2\n', 'stdin', { drop: ['a'] }).name).toBe(
				'stdin.with-fields.csv'
			);
		});

		it('from a CSV with a header and no rows, as from one with rows', () => {
			expect(drop('id,email\n', 'o.csv', { drop: ['email'] })).toMatchObject({
				text: 'id\n',
				dropped: [{ path: [], fields: ['email'] }]
			});
			expect(() => drop('id,email\n', 'o.csv', { drop: ['emial'] })).toThrow(
				'did you mean "email"?'
			);
		});

		it('a formula’s source columns, worked out past the time a page gives it', () => {
			vi.spyOn(performance, 'now').mockImplementation(
				(
					(t) => () =>
						(t += 5000)
				)(0)
			);
			const rows = Array.from({ length: 3000 }, (_, a) => ({ a }));
			const copy = drop(
				JSON.stringify(rows),
				'o.json',
				{ drop: ['a'] },
				{ $: { compute: { r: 'a + 1' } } }
			);
			vi.restoreAllMocks();
			expect(copy.text).not.toContain('null');
			expect(copy.formulas).toEqual([
				{ path: [], name: 'r', formula: 'a + 1', items: 3000, failed: 0 }
			]);
		});

		it('refuses a name that is no column, with the closest one, whatever else matched', () => {
			const two =
				'[{"id":1,"email":"a","total":2},{"id":2,"email":"b","total":3}]';
			const said =
				(o: DropOptions, text = two) =>
				() =>
					drop(text, 'o.json', o);
			expect(said({ drop: ['emial'] })).toThrow(
				'--drop: no column "emial" at $ (did you mean "email"?).'
			);
			expect(said({ drop: ['Email'] })).toThrow('did you mean "email"?');
			expect(said({ drop: ['email,totl'] })).toThrow('no column "totl"');
			expect(said({ pick: ['idd'] })).toThrow('--pick: no column "idd"');
			expect(said({ drop: ['quantity'] })).toThrow(
				'no column "quantity" at $. Its columns: id, email, total.'
			);
			expect(said({ drop: ['id email'] })).toThrow(
				"PowerShell takes a comma for a list: write --drop 'id,email'."
			);
			expect(said({ drop: ['email'], tables: ['$.orders'] })).toThrow(
				'--table: no list of objects at $.orders. Lists in the data: $.'
			);
			expect(
				said(
					{ drop: ['age'], tables: ['$.user'] },
					'{"users":{"ann":{"age":30},"bob":{"age":41}}}'
				)
			).toThrow(
				'--table: no list of objects at $.user (did you mean $.users?). Lists in the data: $.users.'
			);
			expect(said({ drop: ['a'] }, '{"a":1}')).toThrow(
				'--drop: the data holds no list of objects'
			);
		});

		it('asks which list to pick from where there are several; a drop goes for each', () => {
			const two =
				'{"a":[{"id":1,"k":2},{"id":2,"k":3}],"b":[{"id":1,"z":2},{"id":2,"z":3}]}';
			expect(() => drop(two, 'o.json', { pick: ['k'] })).toThrow(
				'--pick: the data has several lists ($.a, $.b). Name the one to pick from with --table.'
			);
			expect(drop(two, 'o.json', { drop: ['id'] }).text).toBe(
				'{"a":[{"k":2},{"k":3}],"b":[{"z":2},{"z":3}]}'
			);
			expect(drop(two, 'o.json', { drop: ['k'] }).dropped).toEqual([
				{ path: ['a'], fields: ['k'] }
			]);
		});

		it('says it had nothing to check the names against in an empty list', () => {
			const copy = drop('{"orders":[]}', 'o.json', { drop: ['email'] });
			expect(copy).toMatchObject({
				text: '{"orders":[]}',
				dropped: [],
				unchecked: true
			});
		});

		it('an added field left out again is neither added nor dropped, one kept takes its source’s place', () => {
			const rows = '{"a":2,"b":3,"c":1}\n{"a":4,"b":5,"c":1}\n';
			const auiOptions: AuiOptions = {
				$: { compute: { area: 'a * b', twice: 'a * 2' } }
			};
			const copy = drop(
				rows,
				'o.jsonl',
				{ drop: ['a', 'b', 'twice'] },
				auiOptions
			);
			expect(copy.text).toBe('{"area":6,"c":1}\n{"area":20,"c":1}\n');
			expect(copy.added.map((x) => x.fields)).toEqual([['area']]);
			expect(copy.dropped).toEqual([{ path: [], fields: ['a', 'b'] }]);
			expect(
				drop(
					'a,b,c\n2,3,1\n4,5,1\n',
					'o.csv',
					{ drop: ['a', 'b', 'twice'] },
					auiOptions
				).text
			).toBe('area,c\n6,1\n20,1\n');
		});
	});
});

describe('the copy of a file that is text and no columns', () => {
	it.each(['a.py', 'notes.txt'])('%s: JSON by its name too', (name) => {
		expect(copyWithAddedFields('x = 1\n', name, {})).toMatchObject({
			name: `${name.split('.')[0]}.with-fields.json`,
			lost: ['format']
		});
	});
});

describe('a copy of a file whose locale is stated', () => {
	const german: AuiOptions = { $: { sourceLocale: 'de-DE' } };
	const plus: AuiOptions = {
		$: { ...german.$, compute: { twice: 'a * 2' } }
	};
	const files: [string, string][] = [
		[
			'o.json',
			'[\n  {\n    "a": "1.420,50",\n    "ok": "ja",\n    "d": "15.03.2024",\n    "n": 1.50\n  },\n  {\n    "a": "950",\n    "ok": "nein",\n    "d": "16.03.2024",\n    "n": 2\n  }\n]\n'
		],
		[
			'o.yaml',
			'- a: 1.420,50\n  ok: ja\n  d: 15.03.2024\n- a: 9,5\n  ok: nein\n  d: 16.03.2024\n'
		],
		['o.csv', 'a;ok;d\n1.420,50;ja;15.03.2024\n950;nein;16.03.2024\n'],
		['o.jsonl', '{"a":"1.420,50","ok":"ja"}\n{"a":"950","ok":"nein"}\n']
	];
	it.each(files)('is the file with nothing added: %s', (name, text) => {
		expect(copyWithAddedFields(text, name, german)!.text).toBe(text);
	});

	it.each(files)('gains a number beside the texts: %s', (name, text) => {
		const copy = copyWithAddedFields(text, name, plus)!.text;
		expect(copy).toContain('1.420,50');
		expect(copy).toContain('ja');
		expect(copy).toMatch(/2841(?!\d|")/);
	});

	it('keeps the texts of TOML and XML as texts, a plain number of XML a number', () => {
		expect(
			JSON.parse(
				copyWithAddedFields('a = "1.420"\nb = 2\n', 'o.toml', german)!.text
			)
		).toEqual({ a: '1.420', b: 2 });
		const xml =
			'<r><i><a>1.420,50</a><ok>ja</ok></i><i><a>12</a><ok>nein</ok></i></r>';
		const copy = copyWithAddedFields(xml, 'o.xml', german)!.text;
		expect(JSON.parse(copy)).toMatchObject({
			r: {
				i: [
					{ a: '1.420,50', ok: 'ja' },
					{ a: 12, ok: 'nein' }
				]
			}
		});
	});

	it('shows no value the options hide', () => {
		for (const [name, text] of files) {
			const copy = copyWithAddedFields(text, name, {
				...plus,
				a: { mask: 'redact' },
				d: { mask: 'redact' }
			})!.text;
			expect(copy).not.toMatch(/420|03\.2024/);
		}
	});
});

describe('what a copy of a CSV adds, read by the same aui file', () => {
	/** Lists formulas for each kind of value a column can add. */
	const compute = {
		kilo: 'n / 1000',
		small: 'n / 1000000000000',
		negative: '0 - n / 8',
		next: 'day + 1d',
		moment: 'at + 1d',
		yes: 'n > 2000',
		share: 'rate',
		text: "'a, b; c'"
	};
	/** Reads the added columns of a copy as the page does, beside what the page shows before it. */
	function both(csv: string, options: AuiOptions) {
		const parsedOf = (text: string) =>
			parseResponse(text, 'o.csv', cellReading(options)).value as Record<
				string,
				unknown
			>[];
		const table = computeColumns(
			rowsOf(parsedOf(csv)),
			Object.keys(parsedOf(csv)[0]),
			compute,
			() => undefined
		);
		const copy = copyWithAddedFields(csv, 'o.csv', {
			...options,
			$: { ...options.$, compute }
		})!;
		const pick = (row: Record<string, unknown>) =>
			Object.keys(compute).map((c) => row[c]);
		return {
			text: copy.text,
			shown: table.rows.map((r) => pick(r.cells)),
			reopened: parsedOf(copy.text).map(pick)
		};
	}
	/** Writes a file as a locale does, its days as the locale's first shape has them. */
	const csvIn = (locale: string, delimiter: string) => {
		const own = (v: unknown) => sourceText(v, { locale })!;
		const field = (s: string) => (s.includes(delimiter) ? `"${s}"` : s);
		const line = (n: number, d: string) =>
			[String(n), own(d), own(`${d}T14:30`), `${own(n / 100)}%`]
				.map(field)
				.join(delimiter);
		return [
			['n', 'day', 'at', 'rate'].join(delimiter),
			line(2841, '2024-03-15'),
			line(1900, '2024-11-02'),
			line(125, '2025-01-31')
		].join('\n');
	};

	it.each(knownLocales())('is the value shown: %s', (locale) => {
		for (const delimiter of [',', ';', '\t']) {
			const options: AuiOptions = { $: { sourceLocale: locale } };
			const { text, shown, reopened } = both(csvIn(locale, delimiter), options);
			expect(shown[0].slice(0, 4)).toEqual([
				2.841,
				2841 / 1e12,
				-355.125,
				'2024-03-16'
			]);
			expect(reopened, text).toEqual(shown);
		}
	});

	it('is the value shown under a decimal separator alone, a column’s or the added one’s own', () => {
		const marks: AuiOptions[] = [
			{ rate: { sourceDecimalSeparator: ',' } },
			{ kilo: { sourceDecimalSeparator: ',' } },
			{
				rate: { sourceDecimalSeparator: ',' },
				kilo: { sourceDecimalSeparator: '.' }
			}
		];
		for (const options of marks)
			for (const delimiter of [',', ';']) {
				const csv = csvIn('en-CA', delimiter);
				const { text, shown, reopened } = both(csv, options);
				expect(
					reopened.map((r) => r.slice(0, 3)),
					text
				).toEqual(shown.map((r) => r.slice(0, 3)));
			}
	});

	it('is written as the file writes: its decimal separator, its padding of days, quotes where needed', () => {
		const german: AuiOptions = {
			$: { sourceLocale: 'de-DE', compute: { t: 'n / 1000', d: 'day + 1d' } }
		};
		const copy = (text: string) =>
			copyWithAddedFields(text, 'o.csv', german)!.text;
		expect(copy('n;day\n2.841;5.3.2024')).toBe(
			'n;t;day;d\n2.841;2,841;5.3.2024;6.3.2024'
		);
		expect(copy('n,day\n2841,05.03.2024')).toBe(
			'n,t,day,d\n2841,"2,841",05.03.2024,06.03.2024'
		);
		expect(copy('n;day\n2841;2024-03-05')).toContain(';2024-03-06');
	});

	it('is a number in JSON and YAML', () => {
		const options: AuiOptions = {
			$: { sourceLocale: 'de-DE', compute: { t: 'n / 1000' } }
		};
		const json = copyWithAddedFields('[{"n":"2.841"}]', 'o.json', options)!;
		expect(JSON.parse(json.text)).toEqual([{ n: '2.841', t: 2.841 }]);
		const yaml = copyWithAddedFields('- n: "2.841"\n', 'o.yaml', options)!;
		expect(yaml.text).toMatch(/t: 2\.841$/m);
	});
});
