import { describe, expect, it } from 'vitest';
import { addedLines, addFieldsFile } from './add-fields-file';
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
});
