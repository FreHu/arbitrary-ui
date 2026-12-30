// The report is what the page counts: each case renders the page and holds the report's numbers
// to the ones on screen, so the command line can't drift from what a reader sees.
import { describe, expect, it } from 'vitest';
import overTimeCsv from '@arbitrary-ui/examples/blocks/charts/by-quarter.csv?raw';
import overTimeOptions from '@arbitrary-ui/examples/blocks/charts/by-quarter.aui.json?raw';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { csvRows, auiOf, show } from './render/table-testing';
import { reportOf } from './report';
const overTime = csvRows(overTimeCsv);

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const squash = (s: string | null | undefined) =>
	(s ?? '').replace(/\s+/g, ' ').trim();

/** Reads the outermost table's totals row: each column's total as it reads. */
const shownTotals = () =>
	new Map(
		[...document.querySelectorAll<HTMLElement>('.au-tf[data-aggregate]')].map(
			(td) => [td.dataset.key!, squash(td.textContent)]
		)
	);

async function compare(value: unknown, auiOptions: AuiOptions) {
	await show(value, auiOptions, FORMAT);
	const [table] = reportOf(value, auiOptions, FORMAT);
	return table;
}

describe('the report counts what the page shows', () => {
	it('groups by the period the options set, labeled as the groups are', async () => {
		const table = await compare(overTime, auiOf(overTimeOptions));
		expect(table.groups!.period).toBe('quarter');
		const shown = () =>
			[
				...document.querySelectorAll(
					'.au-grouped ~ * tbody .au-td[data-key="date"]'
				)
			].map((td) => squash(td.textContent));
		await expect.poll(shown).toEqual(table.groups!.list.map((g) => g.label));
	});

	it('a filter the options set narrows the rows the totals count', async () => {
		const rows = [
			{ status: 'paid', amount: 10 },
			{ status: 'paid', amount: 15 },
			{ status: 'refunded', amount: 100 }
		];
		const auiOptions = auiOf(
			JSON.stringify({
				status: { filter: ['paid'] },
				amount: { aggregate: 'sum' }
			})
		);
		const table = await compare(rows, auiOptions);
		expect(table).toMatchObject({ items: 3, shown: 2 });
		expect(table.totals[0]).toMatchObject({ column: 'amount', value: 25 });
		await expect
			.poll(() => shownTotals().get('amount'))
			.toContain(table.totals[0].text);
	});

	it('a percent column with a value above 1 is on 0–100 for the whole column, its total too', async () => {
		const rows = [
			{ host: 'a', cpuPercent: 0.4 },
			{ host: 'b', cpuPercent: 3 }
		];
		const auiOptions = { cpuPercent: { aggregate: 'min' as const } };
		const table = await compare(rows, auiOptions);
		expect(table.totals[0].text).toBe('0.4%');
		// The total's figure, after the aggregate's name: "0.4" alone would be contained in "0.4%".
		await expect
			.poll(() => shownTotals().get('cpuPercent')?.split(' ').at(-1))
			.toBe(table.totals[0].text);
	});
});

describe('notes in the report', () => {
	it('carries each table’s notes, by item key, for an agent to read why a value is as it is', () => {
		const [table] = reportOf(
			[
				{ id: 'E1', salary: 3000 },
				{ id: 'E2', salary: 3100 }
			],
			auiOf('{ "$": { "notes": { "E1": "Test record." } } }'),
			FORMAT
		);
		expect(table.notes).toEqual({ E1: 'Test record.' });
	});
});
