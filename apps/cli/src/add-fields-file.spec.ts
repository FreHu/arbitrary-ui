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
		expect(addedLines(copy)).toEqual(['$.orders[].lines: since previous']);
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
