import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { currencyMeasure } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import {
	commonFields,
	GROUP_COUNT,
	type Aggregate
} from '@arbitrary-ui/core/infer/table';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	barsOf,
	drawnChart,
	measureOf,
	measuresOf,
	measureText,
	numberColumnsOf,
	pickedMeasure,
	pieOf,
	sharesOf,
	spreadChartOf,
	splitsOf,
	type GroupChartInputs
} from './group-charts';
import { mixedCurrencyOrders } from '../currency-testing';
import { salesWithRefunds } from './row-testing';
import {
	aggregatedColumns,
	groupedRows,
	mixesCurrencies,
	totalText
} from './table-figures';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const amount = columnKey('amount');
const squash = (s: string) => s.replace(/\s+/g, ' ');

/** Builds what a grouped table hands its charts: `list` grouped by `groupBy`, summing the columns in `sums`. */
function inputsOf(
	list: Record<string, unknown>[],
	groupBy: string,
	sums: string[],
	more: Partial<GroupChartInputs> = {}
): GroupChartInputs {
	const rows: Row[] = list.map((cells, key) => ({ key, cells }));
	const columns = Object.keys(list[0]).map(columnKey);
	const aggregateOf = (c: string): Aggregate | undefined =>
		sums.includes(c) ? 'sum' : undefined;
	const group = columnKey(groupBy);
	return {
		group,
		rows,
		filtered: rows,
		columns,
		groups: groupedRows(
			rows,
			group,
			aggregatedColumns(columns, aggregateOf),
			undefined,
			FORMAT,
			undefined,
			() => ({})
		).rows,
		bucket: undefined,
		aggregateOf,
		labelOf: (c) => c,
		optionsOf: () => undefined,
		mixedMoney: (c) => mixesCurrencies(c, rows, FORMAT, undefined),
		format: FORMAT,
		count: String,
		...more
	};
}

describe('measures over amounts in several currencies', () => {
	const mixed = inputsOf(mixedCurrencyOrders, 'city', ['amount']);
	const sumIn = (currency: string) =>
		t('table.inCurrency', {
			measure: t('table.sumOf', { column: 'amount' }),
			currency
		});

	it('offers a sum per currency, never one over all of them, beside the count', () => {
		const measures = measuresOf(mixed, numberColumnsOf(mixed));
		expect(measures.map((m) => m.key)).toEqual([
			GROUP_COUNT,
			currencyMeasure(amount, 'CZK'),
			currencyMeasure(amount, 'EUR')
		]);
		expect(measures.slice(1).map((m) => m.label)).toEqual([
			sumIn('CZK'),
			sumIn('EUR')
		]);
	});

	it("sums each group's members in the measure's currency alone", () => {
		const [czk, eur] = numberColumnsOf(mixed);
		const [prague, brno] = mixed.groups;
		expect([
			measureOf(mixed, prague, czk),
			measureOf(mixed, brno, czk)
		]).toEqual([930, 0]);
		expect([
			measureOf(mixed, prague, eur),
			measureOf(mixed, brno, eur)
		]).toEqual([70, 40]);
	});

	it('writes a currency measure in that currency, and a count plainly', () => {
		const [, eur] = numberColumnsOf(mixed);
		expect(squash(measureText(mixed, eur, 70, undefined))).toBe('€70.00');
		const count = measuresOf(mixed, [])[0];
		expect(measureText(mixed, count, 3, undefined)).toBe('3');
	});

	it('finds the measure picked by key, else the first of the column an option names', () => {
		const measures = measuresOf(mixed, numberColumnsOf(mixed));
		expect(pickedMeasure(measures, currencyMeasure(amount, 'EUR'))).toBe(
			measures[2]
		);
		expect(pickedMeasure(measures, amount)).toBe(measures[1]);
		expect(pickedMeasure(measures, columnKey('nothing'))).toBeUndefined();
	});
});

describe('number columns', () => {
	it('leave out the grouped column and one of texts, and take one with a few numbers among texts', () => {
		const i = inputsOf(
			[
				{ team: 'A', tasks: 1, note: 'x', mixed: 1, size: 5 },
				{ team: 'B', tasks: 2, note: 'y', mixed: 'z', size: null }
			],
			'team',
			[]
		);
		expect(numberColumnsOf(i).map((m) => m.column)).toEqual([
			'tasks',
			'mixed',
			'size'
		]);
	});
});

describe('shares and the pie', () => {
	// Twelve teams: the pie draws eight, so the five smallest share a slice.
	const teams = Array.from({ length: 12 }, (_, i) => ({
		team: `Team ${i + 1}`,
		tasks: i < 7 ? 100 - i * 10 : 5
	}));
	const i = inputsOf(teams, 'team', ['tasks']);
	const tasks = numberColumnsOf(i)[0];

	it("gives a share per group, with the measure's title", () => {
		const shares = sharesOf(i, tasks);
		expect(shares.slices).toHaveLength(12);
		expect(shares.slices[0]).toEqual({
			label: 'Team 1',
			key: 'Team 1',
			value: 100,
			display: '100'
		});
		expect(shares.title).toBe(
			t('group.chartTitle', {
				measure: 'tasks',
				group: 'team'
			})
		);
	});

	it('folds the smallest into one slice that says how many, and sums them', () => {
		const pie = pieOf(i, tasks, sharesOf(i, tasks));
		const last = pie.slices.at(-1)!;
		expect(last).toMatchObject({
			label: t('group.other', { count: 5 }),
			value: 25,
			other: true
		});
		expect(pie.slices).toHaveLength(8);
	});

	it('writes the folded slice in the shared currency', () => {
		const euros = inputsOf(
			Array.from({ length: 10 }, (_, n) => ({
				team: `T${n}`,
				amount: 10 + n,
				currency: 'EUR'
			})),
			'team',
			['amount']
		);
		const m = numberColumnsOf(euros)[0];
		const other = pieOf(euros, m, sharesOf(euros, m)).slices.at(-1)!;
		expect(other.other).toBe(true);
		expect(other.display).toMatch(/^€/);
	});
});

describe('bars and lines', () => {
	const sales = [
		{ month: 'Jan', channel: 'Shop', amount: 10 },
		{ month: 'Feb', channel: 'Shop', amount: 40 },
		{ month: 'Feb', channel: 'Web', amount: 20 },
		{ month: 'Mar', channel: 'Web', amount: 30 }
	];
	const i = inputsOf(sales, 'month', ['amount']);
	const m = numberColumnsOf(i)[0];

	it('ranks categories by what is measured, biggest first', () => {
		const bars = barsOf(i, m, undefined, 'bar');
		expect(bars.stack.bars.map((b) => [b.label, b.total])).toEqual([
			['Feb', 60],
			['Mar', 30],
			['Jan', 10]
		]);
		expect(bars.vertical).toBe(false);
		expect(bars.title).toBe(
			t('group.chartTitle', { measure: 'amount', group: 'month' })
		);
	});

	it('keeps periods in time order and draws them as columns', () => {
		const bars = barsOf({ ...i, bucket: 'month' }, m, undefined, 'column');
		expect(bars.stack.bars.map((b) => b.label)).toEqual(
			i.groups.map((r) => r.cells.month)
		);
		expect(bars.vertical).toBe(true);
	});

	it('stacks by a column: a series per value, titled with the split', () => {
		const bars = barsOf(i, m, columnKey('channel'), 'bar');
		expect(bars.stack.series.map((s) => s.label)).toEqual(['Shop', 'Web']);
		expect(bars.stack.bars.find((b) => b.label === 'Feb')?.values).toEqual([
			40, 20
		]);
		expect(bars.title).toBe(
			t('group.chartTitleSplit', {
				measure: 'amount',
				group: 'month',
				split: 'channel'
			})
		);
	});

	it('counts the items of a group when the measure is the count', () => {
		const count = measuresOf(i, [])[0];
		const bars = barsOf(i, count, undefined, 'bar');
		expect(bars.stack.bars.map((b) => [b.label, b.total])).toEqual([
			['Feb', 2],
			['Jan', 1],
			['Mar', 1]
		]);
		expect(bars.format(2)).toBe('2');
	});

	it('keeps a split series that nets below zero at its sum, period by period', () => {
		const daily = inputsOf(salesWithRefunds, 'date', ['amount']);
		const refunds = {
			...daily,
			bucket: 'month' as const,
			groups: groupedRows(
				daily.rows,
				daily.group,
				aggregatedColumns(daily.columns, daily.aggregateOf),
				'month',
				FORMAT,
				undefined,
				() => ({})
			).rows
		};
		const bars = barsOf(
			refunds,
			numberColumnsOf(refunds)[0],
			columnKey('channel'),
			'line'
		);
		const at = (label: string) =>
			bars.stack.series.findIndex((s) => s.label === label);
		expect(bars.stack.bars.map((b) => b.values[at('Refunds')])).toEqual([
			2, -5, 2
		]);
		expect(bars.stack.bars.map((b) => b.values[at('Shop')])).toEqual([
			100, 100, 100
		]);
	});

	it('offers a split only by a column with a handful of values, and only when the measure is in the rows', () => {
		expect(splitsOf(i, m)).toContain('channel');
		expect(splitsOf(i, measuresOf(i, [])[0])).toContain('channel');
		const noNumbers = inputsOf(
			[{ month: 'Jan', channel: 'Shop' }],
			'month',
			[]
		);
		expect(splitsOf(noNumbers, { ...m, key: amount, column: amount })).toEqual(
			[]
		);
	});
});

describe('spread chart', () => {
	it('ranks categories by median, and leaves a group with no amounts out', () => {
		const i = inputsOf(
			[
				{ kind: 'Slow', score: 9 },
				{ kind: 'Slow', score: 11 },
				{ kind: 'Fast', score: 1 },
				{ kind: 'Fast', score: 3 },
				{ kind: 'None', score: null }
			],
			'kind',
			[]
		);
		const chart = spreadChartOf(i, numberColumnsOf(i)[0]);
		expect(chart.groups.map((g) => [g.label, g.spread.median])).toEqual([
			['Slow', 10],
			['Fast', 2]
		]);
		expect(chart.format(10)).toBe('10');
	});

	it('keeps periods in time order', () => {
		const i = inputsOf(
			[
				{ kind: 'Jan', score: 9 },
				{ kind: 'Feb', score: 1 }
			],
			'kind',
			[],
			{ bucket: 'month' }
		);
		const chart = spreadChartOf(i, numberColumnsOf(i)[0]);
		expect(chart.groups.map((g) => g.label)).toEqual(['Jan', 'Feb']);
	});
});

describe('barsOf over dates', () => {
	it('gives each period its time, whatever the order, and none to what is no date', () => {
		const list = [
			{ day: '2026-10-09', n: 3 },
			{ day: 'soon', n: 7 },
			{ day: '2026-10-01', n: 1 },
			{ day: null, n: 2 },
			{ day: '2026-10-09T18:00:00Z', n: 4 }
		];
		const plain = inputsOf(list, 'day', ['n']);
		const i: GroupChartInputs = {
			...plain,
			bucket: 'day',
			groups: groupedRows(
				plain.rows,
				plain.group,
				[[columnKey('n'), 'sum']],
				'day',
				FORMAT,
				undefined,
				() => ({})
			).rows
		};
		const day = (iso: string) => ({
			from: Date.parse(iso),
			to: Date.parse(iso) + 86_400_000
		});
		for (const split of [undefined, columnKey('n')]) {
			const { bars } = barsOf(i, measuresOf(i, [])[1], split, 'line').stack;
			expect(bars.map((b) => [b.span, b.total])).toEqual([
				[day('2026-10-01'), 1],
				[day('2026-10-09'), 7],
				[undefined, 9]
			]);
		}
	});
});

describe('drawnChart', () => {
	it('draws bars for a line over anything but periods', () => {
		expect(drawnChart('line', undefined)).toBe('bar');
		expect(drawnChart('line', 'month')).toBe('line');
		expect(drawnChart('pie', undefined)).toBe('pie');
		expect(drawnChart(undefined, undefined)).toBeUndefined();
	});
});

describe('a chart writes its figures as the footer does', () => {
	it.each([
		['upKbps', [1000, 500], '1.5 Mb/s'],
		['total_cents', [1999, 500], '24.99'],
		['completionPercent', [0.5, 0.7], '1.2'],
		['price', [1.5, 2.375], '3.875']
	])('%s', (column, values, text) => {
		const list = values.map((v) => ({ team: 'a', [column]: v }));
		const i = inputsOf(list, 'team', []);
		const m = pickedMeasure(
			measuresOf(i, numberColumnsOf(i)),
			columnKey(column)
		)!;
		const n = measureOf(i, i.groups[0], m);
		expect(measureText(i, m, n, i.groups[0].cells)).toBe(text);
		expect(
			totalText(
				columnKey(column),
				'sum',
				n,
				i.rows,
				{},
				commonFields(i.rows),
				FORMAT,
				undefined
			).text
		).toBe(text);
	});
});
