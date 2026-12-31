// A workbook a markdown file embeds shows as it does opened alone: each sheet a table, in order,
// its number formats as options under the embed's place.
import { describe, expect, it } from 'vitest';
import { install } from '@arbitrary-ui/core/plugins';
import { loadEmbed } from '@arbitrary-ui/viewer/render/markdown/markdown-embed';
import { spreadsheetsCore } from '../core';
import { tableXlsx } from './xlsx-build';

install(spreadsheetsCore);

describe('an embedded workbook', () => {
	it('stays a link past 3 MB: it is read whole, on the page’s thread', async () => {
		const big = new Blob([new Uint8Array(3_000_001)]);
		expect(
			await loadEmbed(
				() => Promise.resolve(big),
				{ path: 'big.xlsx' },
				['blocks', 0, 'value'],
				{ language: 'en' }
			)
		).toEqual({ kind: 'large', size: 3_000_001, limit: 3_000_000 });
	});

	it('reads each sheet as a table, in order, its formats under the embed', async () => {
		const bytes = tableXlsx([
			{
				name: 'Q1',
				columns: [{ heading: 'Item' }, { heading: 'Cost', format: '#,##0.00' }],
				rows: [['Desks', 1200]]
			},
			{
				name: 'Q2',
				columns: [{ heading: 'Item' }, { heading: 'Cost', format: '#,##0.00' }],
				rows: [['Chairs', 640]]
			}
		]);
		const files: Record<string, Blob> = {
			'budget.xlsx': new Blob([bytes]),
			'aui.json': new Blob(['{ "$.Q1[].Cost": { "label": "Paid" } }'])
		};
		const read = await loadEmbed(
			(p) => Promise.resolve(files[p]),
			{ path: 'budget.xlsx' },
			['blocks', 2, 'value'],
			{ language: 'en' }
		);
		expect(read.kind).toBe('data');
		if (read.kind !== 'data') return;
		expect(Object.keys(read.value as object)).toEqual(['Q1', 'Q2']);
		// As opened alone: what the workbook states lies under what the aui.json of its folder says.
		const states = Object.keys(read.beside.schemaOptions);
		expect(states.some((k) => k.startsWith('$.blocks[2].value'))).toBe(true);
		expect(read.options).toEqual({
			'$.blocks[2].value.Q1[].Cost': { label: 'Paid' }
		});
	});
});
