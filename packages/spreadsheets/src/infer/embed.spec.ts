// A workbook a markdown file embeds shows as it does opened alone: each sheet a table, in order,
// its number formats as options under the embed's place.
import { describe, expect, it } from 'vitest';
import { install } from '@arbitrary-ui/core/plugins';
import { loadEmbed } from '@arbitrary-ui/viewer/render/markdown/markdown-embed';
import { spreadsheetsCore } from '../core';
import { tableXlsx } from './xlsx-build';

install(spreadsheetsCore);

describe('an embedded workbook', () => {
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
		const read = await loadEmbed(
			(p) =>
				Promise.resolve(p === 'budget.xlsx' ? new Blob([bytes]) : undefined),
			{ path: 'budget.xlsx' },
			['blocks', 2, 'value']
		);
		expect(read.kind).toBe('data');
		if (read.kind !== 'data') return;
		expect(Object.keys(read.value as object)).toEqual(['Q1', 'Q2']);
		expect(
			Object.keys(read.options).some((k) => k.startsWith('$.blocks[2].value'))
		).toBe(true);
	});
});
