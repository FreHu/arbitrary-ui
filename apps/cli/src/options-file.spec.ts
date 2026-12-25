import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReadOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { optionsOf } from './options-file';

const folder = new TempFolder();
const o = options<ReadOptions>;

describe('optionsOf', () => {
	it('names the aui file and entry each option comes from, and --options over them', async () => {
		const path = folder.write({
			'statement-2026-12.csv': 'date,amount\n2026-12-01,3\n',
			'aui.json': JSON.stringify({
				amount: { format: 'money', label: 'Amount' },
				$: {
					files: [
						{ $: { match: 'orders.json' }, amount: { hidden: true } },
						{ $: { match: 'statement-*.csv' }, amount: { label: 'Paid' } }
					]
				}
			}),
			'statement-2026-12.aui.json': '{ "amount": { "decimals": 0 } }'
		});
		const { options: lines } = await optionsOf(
			path,
			o({ auiText: '{ "date": { "label": "Day" } }' })
		);
		const folderFile = relative(process.cwd(), join(folder.dir, 'aui.json'));
		expect(lines).toEqual(
			expect.arrayContaining([
				{ key: 'amount', option: 'format', value: 'money', from: folderFile },
				{
					key: 'amount',
					option: 'label',
					value: 'Paid',
					from: `${folderFile} files[1]`
				},
				{
					key: 'amount',
					option: 'decimals',
					value: 0,
					from: 'statement-2026-12.aui.json'
				},
				{ key: 'date', option: 'label', value: 'Day', from: '--options' }
			])
		);
		expect(lines.some((l) => l.option === 'hidden')).toBe(false);
	});

	it('names the schema in use, where an aui file names it', async () => {
		const path = folder.write({
			'orders-06.csv': 'id\n1\n',
			'aui.json':
				'{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "orders.schema.json" } }] } }',
			'orders.schema.json': '{}'
		});
		const line = {
			key: '$',
			option: 'schema',
			value: 'orders.schema.json',
			from: `${relative(process.cwd(), join(folder.dir, 'aui.json'))} files[0]`
		};
		expect((await optionsOf(path, o())).options).toEqual([line]);
		folder.write({ 'orders-06.schema.json': '{}' });
		expect((await optionsOf(path, o())).options).toEqual([]);
	});

	it('warns that --options can name no schema', async () => {
		const path = folder.write({ 'a.csv': 'id\n1\n' });
		const { warnings } = await optionsOf(
			path,
			o({ auiText: '{ "$": { "schema": "a.json" } }' })
		);
		expect(warnings.join()).toMatch(/^--options: "\$"\.schema: /);
	});
});
