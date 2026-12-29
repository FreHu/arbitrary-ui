import { describe, expect, it } from 'vitest';
import { addedLines, addFieldsFile, droppedLines } from './add-fields-file';
import type { ReadOptions } from './export-file';
import { options, TempFolder } from './files-testing';

const folder = new TempFolder();
const write = (files: Record<string, string>) => folder.write(files);
const o = options<ReadOptions>;

const orders = JSON.stringify([
	{
		id: 1,
		customer: { name: 'Ann' },
		lines: [{ total: 2 }, { total: 3 }]
	},
	{
		id: 2,
		customer: { name: 'Ben' },
		lines: [{ total: 4 }]
	}
]);

describe('addFieldsFile', () => {
	it('says which time zone the days a formula writes are in', async () => {
		const path = write({
			'sold.json':
				'[{"at":"2026-12-31T20:00:00Z","n":1},{"at":"2026-06-01T08:00:00Z","n":2}]'
		});
		const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		const said = async (formula: string) =>
			(await addFieldsFile(path, o({ compute: [`x=${formula}`] }))).warnings;
		expect(await said('year(at)')).toEqual([
			`$: x takes days in the time zone ${zone}.`
		]);
		expect(await said('n * 2')).toEqual([]);
	});

	it('adds the columns the options name; the caller’s list wins over the file’s, as any option does', async () => {
		const path = write({
			'orders.json': orders,
			'orders.aui.json': '{ "$": { "columns": ["...", "customer.name"] } }'
		});
		const { copy, warnings } = await addFieldsFile(
			path,
			o({
				auiText:
					'{ "$": { "columns": ["..."], "compute": { "lines total": "sum(lines[].total)" } } }'
			})
		);
		expect(warnings).toEqual([]);
		expect(copy.name).toBe('orders.with-fields.json');
		expect(JSON.parse(copy.text)).toEqual([
			{
				id: 1,
				customer: { name: 'Ann' },
				lines: [{ total: 2 }, { total: 3 }],
				'lines total': 5
			},
			{
				id: 2,
				customer: { name: 'Ben' },
				lines: [{ total: 4 }],
				'lines total': 4
			}
		]);
		expect(addedLines(copy)).toEqual(['$: lines total']);
	});

	it('says what the copy leaves out, and when no option adds anything', async () => {
		const path = write({ 'orders.yaml': `# orders\n${orders}` });
		const { warnings } = await addFieldsFile(path, o());
		expect(warnings).toEqual([
			"orders.yaml: its comments aren't in the copy, nor its anchors and quoting.",
			'No option adds a column to a table: the copy holds the data as it is.'
		]);
	});

	it('names the tables inside rows once, for every row', async () => {
		const lines = [
			{ sku: 'a', at: '2026-04-01' },
			{ sku: 'b', at: '2026-04-03' }
		];
		const path = write({
			'shop.json': JSON.stringify({ orders: [{ lines }, { lines }] })
		});
		const { copy } = await addFieldsFile(
			path,
			o({
				auiText:
					'{ "$.orders[].lines": { "compute": { "since previous": "since(at)" } } }'
			})
		);
		expect(addedLines(copy)).toEqual(['$.orders[].lines: since previous (ms)']);
	});

	it('refuses a file with no tables', async () => {
		const path = write({ 'notes.md': '# Notes' });
		await expect(addFieldsFile(path, o())).rejects.toThrow(
			'notes.md: no tables to add fields to'
		);
	});

	it('drops hidden, dropped and unpicked columns, and can compute from a dropped source column', async () => {
		const path = write({
			'orders.json': JSON.stringify([
				{ id: 1, price: 10, qty: 3, secret: 'x' },
				{ id: 2, price: 5, qty: 4, secret: 'y' }
			]),
			'orders.aui.json': '{ "secret": { "hidden": true } }'
		});
		// A comma-separated text names each column, as the command line gives it.
		expect(
			(await addFieldsFile(path, o(), { drop: ['price,qty,secret'] })).copy.text
		).toBe('[{"id":1},{"id":2}]');
		const { copy, warnings } = await addFieldsFile(
			path,
			o({ compute: ['total=price * qty'] }),
			{ hidden: true, drop: ['price', 'qty'] }
		);
		expect(warnings).toEqual([]);
		expect(JSON.parse(copy.text)).toEqual([
			{ id: 1, total: 30 },
			{ id: 2, total: 20 }
		]);
		expect(addedLines(copy)).toEqual(['$: total']);
		expect(droppedLines(copy)).toEqual(['$: price, qty, secret']);

		const picked = await addFieldsFile(path, o(), { pick: ['id', 'qty'] });
		expect(JSON.parse(picked.copy.text)).toEqual([
			{ id: 1, qty: 3 },
			{ id: 2, qty: 4 }
		]);
	});

	it('drops from one item as from two, and hidden fields of nested objects, each told by its place', async () => {
		const one = {
			id: 1,
			customer: { name: 'Ann', email: 'a@x' },
			lines: [{ sku: 'A', cost: 5 }]
		};
		const path = write({
			'one.json': JSON.stringify([one]),
			'one.aui.json':
				'{ "email": { "hidden": true }, "cost": { "hidden": true } }'
		});
		const { copy } = await addFieldsFile(path, o(), {
			hidden: true,
			drop: ['id']
		});
		expect(copy.text).toBe(
			'[{"customer":{"name":"Ann"},"lines":[{"sku":"A"}]}]'
		);
		expect(droppedLines(copy)).toEqual([
			'$: id',
			'$[].customer: email',
			'$[].lines: cost'
		]);
	});

	it('says when nothing is hidden, and when empty lists leave the names unchecked', async () => {
		const path = write({ 'one.json': '[{"id":1}]', 'none.json': '[]' });
		expect((await addFieldsFile(path, o(), { hidden: true })).warnings).toEqual(
			['No option hides a field the data has: the copy leaves nothing out.']
		);
		const none = path.replace('one.json', 'none.json');
		expect((await addFieldsFile(none, o(), { drop: ['id'] })).warnings).toEqual(
			[
				"none.json: its lists are empty, so the names given with --drop, --pick and --table weren't checked."
			]
		);
	});

	describe('with a formula', () => {
		const div = JSON.stringify([
			{ id: 1, a: 10, b: 2 },
			{ id: 2, a: 5, b: 0 }
		]);
		const run = (
			compute: string,
			drop?: string[],
			text = div,
			table?: string
		) =>
			addFieldsFile(
				write({ 'div.json': text }),
				o({ compute: [compute], computeAt: { table } }),
				drop && { drop }
			);

		it('stops at a mistake, a field that isn’t there and a name taken', async () => {
			await expect(run('r=a +')).rejects.toThrow(
				/^r at \$: A value is missing here/
			);
			await expect(run('r=aa * 2')).rejects.toThrow(
				'r: no column "aa" (did you mean "a"?) at $.'
			);
			await expect(run('a=b * 2')).rejects.toThrow('already has a column');
		});

		it('writes null where it fails and says so, but not beside the columns it reads left out', async () => {
			const { copy, warnings } = await run('r=a / b', ['id']);
			expect(copy.text).toBe('[{"a":10,"r":5,"b":2},{"a":5,"r":null,"b":0}]');
			expect(warnings).toEqual([
				'$: r gives null for 1 of 2 items. The first: Division by zero'
			]);
			await expect(run('r=a / b', ['a,b'])).rejects.toThrow(
				'The copy leaves out a, b, so those items would lose both.'
			);
			const nested =
				'[{"id":1,"lines":[{"q":"x"}]},{"id":2,"lines":[{"q":1}]}]';
			await expect(
				addFieldsFile(
					write({ 'n.json': nested }),
					o({
						compute: ['s=sum(lines[].q)'],
						auiText: '{ "$[].lines[].q": { "hidden": true } }'
					}),
					{ hidden: true }
				)
			).rejects.toThrow('The copy leaves out lines');
		});

		it('works on one item, one line and a header alone as on many', async () => {
			const one = '[{"a":1,"lines":[{"a":5},{"a":6}]}]';
			expect((await run('r=a * 2', ['a'], one)).copy.text).toBe(
				'[{"r":2,"lines":[{"a":5},{"a":6}]}]'
			);
			const of = async (name: string, text: string) =>
				(
					await addFieldsFile(
						write({ [name]: text }),
						o({ compute: ['r=a * 2'], computeAt: {} }),
						{ drop: ['a'] }
					)
				).copy.text;
			expect(await of('one.jsonl', '{"a":1,"b":2}\n')).toBe('{"r":2,"b":2}\n');
			expect(await of('head.csv', 'a,b\n')).toBe('r,b\n');
		});

		it('goes to the table named, stops where there are several or none, and lets an empty list be', async () => {
			const two = '{"x":[{"a":1}],"y":[{"a":2}]}';
			await expect(run('r=a * 2', undefined, two)).rejects.toThrow(
				'Pick one with --table.'
			);
			expect((await run('r=a * 2', undefined, two, '$.y')).copy.text).toBe(
				'{"x":[{"a":1}],"y":[{"a":2,"r":4}]}'
			);
			await expect(run('r=a * 2', undefined, two, '$.z')).rejects.toThrow(
				'--table: no table at $.z'
			);
			await expect(run('r=a * 2', undefined, '{"a":1}')).rejects.toThrow(
				'holds no table'
			);
			const none = await run('r=a * 2', undefined, '{"x":[]}');
			expect(none.warnings).toEqual([
				'div.json: its lists are empty, so --compute adds no column.'
			]);
		});
	});

	it('targets only tables matching tables patterns when given', async () => {
		const path = write({
			'shop.json': JSON.stringify({
				orders: [
					{
						id: 1,
						email: 'a@x',
						lines: [
							{ id: 10, sku: 'x', email: 'la@x' },
							{ id: 11, sku: 'y', email: 'lb@x' }
						]
					},
					{
						id: 2,
						email: 'b@x',
						lines: [
							{ id: 20, sku: 'z', email: 'lc@x' },
							{ id: 21, sku: 'w', email: 'ld@x' }
						]
					}
				]
			})
		});
		const { copy } = await addFieldsFile(path, o(), {
			tables: ['$.orders[].lines'],
			drop: ['email']
		});
		expect(droppedLines(copy)).toEqual(['$.orders[].lines: email']);
		const parsed = JSON.parse(copy.text) as {
			orders: { email: string; lines: Record<string, unknown>[] }[];
		};
		expect(parsed.orders.map((ord) => ord.email)).toEqual(['a@x', 'b@x']);
		expect(parsed.orders[0].lines[0]).toEqual({ id: 10, sku: 'x' });
	});
});

it.each(['orders.json', 'orders.ndjson', 'orders.csv', 'orders.yaml'])(
	'writes %s, masked whole, as the mask alone',
	async (name) => {
		const text: Record<string, string> = {
			'orders.json': orders,
			'orders.ndjson': '{"id":1,"name":"Ann"}\n{"id":2,"name":"Ben"}\n',
			'orders.csv': 'id,name\n1,Ann\n2,Ben\n',
			'orders.yaml': '- name: Ann\n- name: Ben\n'
		};
		const { copy } = await addFieldsFile(
			write({
				[name]: text[name],
				'orders.aui.json': '{ "$": { "mask": "redact" } }'
			}),
			o()
		);
		expect(copy.text).not.toMatch(/Ann|Ben|name/);
		expect(copy.text).toContain('••••••••');
	}
);
