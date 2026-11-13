// The report is what the page counts: each case renders the page and holds the report's numbers
// to the ones on screen, so the command line can't drift from what a reader sees.
import { describe, expect, it } from 'vitest';
import rates from '@arbitrary-ui/examples/01-tables/03-orders-with-exchange-rates.json';
import ratesHints from '@arbitrary-ui/examples/01-tables/03-orders-with-exchange-rates.hints.json?raw';
import pie from '@arbitrary-ui/examples/05-charts/29-pie-chart.json';
import pieHints from '@arbitrary-ui/examples/05-charts/29-pie-chart.hints.json?raw';
import overTime from '@arbitrary-ui/examples/05-charts/28-columns-over-time.json';
import overTimeHints from '@arbitrary-ui/examples/05-charts/28-columns-over-time.hints.json?raw';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { hintsOf, show } from './render/table-testing';
import { reportOf } from './report';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const squash = (s: string | null | undefined) =>
	(s ?? '').replace(/\s+/g, ' ').trim();

/** The outermost table's totals row: each column's total as it reads. */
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
	it('totals, the converted column’s included, as the totals row reads them', async () => {
		const table = await compare(rates, hintsOf(ratesHints));
		expect(table.totals.map((t) => t.column)).toEqual(['amount_EUR']);
		await expect.poll(() => shownTotals().size).toBe(table.totals.length);
		for (const t of table.totals)
			expect(shownTotals().get(t.column)).toContain(t.text);
	});

	it("a pie's groups and their measure, as its legend lists them", async () => {
		const table = await compare(pie, hintsOf(pieHints));
		const legend = () =>
			[...document.querySelectorAll('figure.au-pie li')].map((li) =>
				squash(li.textContent)
			);
		await expect.poll(() => legend().length).toBe(table.groups!.list.length);
		for (const g of table.groups!.list)
			expect(
				legend().some((l) => l.startsWith(`${g.label} ${g.measure.text}`))
			).toBe(true);
	});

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
