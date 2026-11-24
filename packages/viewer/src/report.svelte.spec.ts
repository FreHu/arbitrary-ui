// The report is what the page counts: each case renders the page and holds the report's numbers
// to the ones on screen, so the command line can't drift from what a reader sees.
import { describe, expect, it } from 'vitest';
import overTimeCsv from '@arbitrary-ui/examples/blocks/02-charts/by-quarter.csv?raw';
import overTimeHints from '@arbitrary-ui/examples/blocks/02-charts/by-quarter.hints.json?raw';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { csvRows, hintsOf, show } from './render/table-testing';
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

async function compare(value: unknown, hints: Hints) {
	await show(value, hints, FORMAT);
	const [table] = reportOf(value, hints, FORMAT);
	return table;
}

describe('the report counts what the page shows', () => {
	it('groups by the hinted period, labelled as the groups are', async () => {
		const table = await compare(overTime, hintsOf(overTimeHints));
		expect(table.groups!.period).toBe('quarter');
		const shown = () =>
			[
				...document.querySelectorAll(
					'.au-grouped ~ * tbody td[data-key="date"]'
				)
			].map((td) => squash(td.textContent));
		await expect.poll(shown).toEqual(table.groups!.list.map((g) => g.label));
	});

	it('a hinted filter narrows the rows the totals count', async () => {
		const rows = [
			{ status: 'paid', amount: 10 },
			{ status: 'paid', amount: 15 },
			{ status: 'refunded', amount: 100 }
		];
		const hints = hintsOf(
			JSON.stringify({
				status: { filter: ['paid'] },
				amount: { aggregate: 'sum' }
			})
		);
		const table = await compare(rows, hints);
		expect(table).toMatchObject({ rows: 3, shown: 2 });
		expect(table.totals[0]).toMatchObject({ column: 'amount', value: 25 });
		await expect
			.poll(() => shownTotals().get('amount'))
			.toContain(table.totals[0].text);
	});
});
