// Two workbooks opened together compare as the documents they open as: this week's price sheet
// against last week's, its changed prices, and a line inserted.
import { readFile } from '@arbitrary-ui/core/input/decode';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { comparisonOf } from '@arbitrary-ui/core/infer/patch';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { install } from '@arbitrary-ui/core/plugins';
import { describe, expect, it } from 'vitest';
import { spreadsheetsCore } from '../core';
import { tableXlsx } from './xlsx-build';

const sheet = (rows: [string, number][]) =>
	tableXlsx([
		{
			name: 'Prices',
			columns: [{ heading: 'SKU' }, { heading: 'Price', format: '#,##0.00' }],
			rows
		}
	]);

/** Compares two price sheets, as files opened together are, under `rules` opened with them. */
async function changes(
	before: [string, number][],
	after: [string, number][],
	rules?: string
) {
	install(spreadsheetsCore);
	const read = await Promise.all([
		readFile(new File([sheet(before)], 'prices-may.xlsx')),
		readFile(new File([sheet(after)], 'prices-june.xlsx'))
	]);
	const c = combineFiles([
		...read.map((r) => ({ name: r.name, text: r.decoded.text })),
		...(rules ? [{ name: 'prices.aui.json', text: rules }] : [])
	]);
	return comparisonOf(
		parseResponse(c.text).value,
		parseAui(c.auiText ?? '{}').auiOptions
	)?.changes;
}

describe('two price sheets compared', () => {
	const may: [string, number][] = [
		['A', 1],
		['B', 2],
		['C', 3]
	];

	it('a changed price is the one change', async () => {
		expect(
			await changes(may, [
				['A', 1],
				['B', 2.5],
				['C', 3]
			])
		).toEqual([
			expect.objectContaining({
				path: ['Prices', 1, 'Price'],
				before: 2,
				after: 2.5
			})
		]);
	});

	it('a line inserted is one change once the lines are matched by their SKU', async () => {
		const june: [string, number][] = [
			['A', 1],
			['N', 9],
			['B', 2],
			['C', 3]
		];
		expect(
			await changes(may, june, '{ "Prices": { "compare": { "by": "SKU" } } }')
		).toHaveLength(1);
	});
});
