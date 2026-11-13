import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { addedLines, addFieldsFile } from './add-fields-file';
import type { ReadOptions } from './export-file';

let dir: string;
const write = (files: Record<string, string>) => {
	for (const [name, text] of Object.entries(files))
		writeFileSync(join(dir, name), text);
	return join(dir, Object.keys(files)[0]);
};
const o = (more: Partial<ReadOptions> = {}): ReadOptions => ({
	sidecars: true,
	language: 'en',
	...more
});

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

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));
});

describe('addFieldsFile', () => {
	it('adds the columns the hints beside the data add, and the caller’s', async () => {
		const path = write({
			'orders.json': orders,
			'orders.hints.json': '{ "$": { "add": ["customer.name"] } }'
		});
		const { copy, warnings } = await addFieldsFile(
			path,
			o({ hints: '{ "$": { "columns": ["id", "lines[].total:sum"] } }' })
		);
		expect(warnings).toEqual([]);
		expect(copy.name).toBe('orders.with-fields.json');
		expect(JSON.parse(copy.text)).toEqual([
			{
				id: 1,
				customer: { name: 'Ann' },
				'customer.name': 'Ann',
				lines: [{ total: 2 }, { total: 3 }],
				'lines[].total:sum': 5
			},
			{
				id: 2,
				customer: { name: 'Ben' },
				'customer.name': 'Ben',
				lines: [{ total: 4 }],
				'lines[].total:sum': 4
			}
		]);
		expect(addedLines(copy)).toEqual(['$: customer.name, lines[].total:sum']);
	});

	it('says what the copy leaves out, and when no hint adds anything', async () => {
		const path = write({ 'orders.yaml': `# orders\n${orders}` });
		const { warnings } = await addFieldsFile(path, o());
		expect(warnings).toEqual([
			"orders.yaml: its comments aren't in the copy, nor its anchors and quoting.",
			'No hint adds a column to a table: the copy holds the data as it is.'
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
			o({ hints: '{ "$.orders[].lines": { "add": ["at:since"] } }' })
		);
		expect(addedLines(copy)).toEqual(['$.orders[].lines: at:since']);
	});

	it('refuses a file with no tables', async () => {
		const path = write({ 'notes.md': '# Notes' });
		await expect(addFieldsFile(path, o())).rejects.toThrow(
			'notes.md: no tables to add fields to'
		);
	});
});
