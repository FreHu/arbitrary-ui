// Whatever counts a column's dates counts each on the day its cell shows, in a zone ahead of UTC and
// one behind it; and picking a group or a bar keeps exactly the rows counted there.
import { describe, expect, it } from 'vitest';
import type { AuiOptions, FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { optionFromFilter } from '@arbitrary-ui/core/infer/filters';
import { bucketDateRange } from '@arbitrary-ui/core/infer/shapes/buckets';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import {
	DATE_NAMES,
	DATES_WRITTEN,
	type DateWritten
} from '@arbitrary-ui/core/infer/columns-testing';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { reportOf } from '../../report';
import { distributionFilter } from './distribution-filter';
import { settingsApart, TableState } from './table-state.svelte';
import { random } from '@arbitrary-ui/core/infer/infer-testing';

const at = columnKey('at');
const ZONES = ['Europe/Prague', 'America/New_York'];
/** Holds the late and early times of a month's and a year's ends, with no zone. */
const NAIVE = [
	'2025-12-31T23:30:00',
	'2026-01-01T00:30:00',
	'2026-01-05T12:00:00',
	'2026-01-31T23:30:00',
	'2026-02-01T00:30:00'
];
const DAYS = NAIVE.map((s) => s.slice(0, 10));
const UTC = NAIVE.map((s) => `${s}Z`);
const itemsOf = (values: unknown[]) =>
	values.map((v) => ({ at: v, amount: 1 }));

function reported(values: unknown[], timeZone: string, auiOptions: AuiOptions) {
	const format = { locale: 'en-US', timeZone };
	return reportOf(itemsOf(values), auiOptions, format)[0];
}

/** Counts `values` by period, by each group's label. */
const counted = (
	values: unknown[],
	timeZone: string,
	period: FieldOptions['period'],
	own: FieldOptions = {}
): Record<string, number> =>
	Object.fromEntries(
		reported(values, timeZone, {
			$: { groupBy: at, period },
			at: own
		}).groups!.list.map((g) => [g.label, g.items])
	);

/** Counts the rows a filter keeps. */
const kept = (
	values: unknown[],
	timeZone: string,
	filter: FieldOptions['filter'],
	own: FieldOptions = {}
) => reported(values, timeZone, { at: { ...own, filter } }).shown;

function stateOf(values: unknown[], timeZone: string, own: FieldOptions = {}) {
	const rows: Row[] = itemsOf(values).map((cells, key) => ({ key, cells }));
	return new TableState({
		rows: () => rows,
		columns: () => ['at', 'amount'].map(columnKey),
		options: () => undefined,
		path: () => [],
		settings: settingsApart({
			auiOptions: { at: own },
			format: { locale: 'en-US', timeZone },
			ids: new Map()
		})
	});
}

describe.each(ZONES)('dates read in %s', (timeZone) => {
	describe.each([
		{ written: 'times with no zone', values: NAIVE },
		{ written: 'days', values: DAYS }
	])('$written', ({ values }) => {
		it('group by the period written', () => {
			expect(counted(values, timeZone, 'day')).toEqual({
				'Dec 31, 2025': 1,
				'Jan 1, 2026': 1,
				'Jan 5, 2026': 1,
				'Jan 31, 2026': 1,
				'Feb 1, 2026': 1
			});
			expect(counted(values, timeZone, 'week')).toEqual({
				'Week 1, 2026': 2,
				'Week 2, 2026': 1,
				'Week 5, 2026': 2
			});
			expect(counted(values, timeZone, 'month')).toEqual({
				'Dec 2025': 1,
				'Jan 2026': 3,
				'Feb 2026': 1
			});
			expect(counted(values, timeZone, 'year')).toEqual({
				'2025': 1,
				'2026': 4
			});
		});

		it('filter by the day written', () => {
			expect(
				kept(values, timeZone, { from: '2026-01-01', to: '2026-01-31' })
			).toBe(3);
			expect(kept(values, timeZone, { to: '2025-12-31' })).toBe(1);
			expect(kept(values, timeZone, { except: ['2026-02-01'] })).toBe(4);
		});

		it('offer the day written to filter by', () => {
			const { filters } = stateOf(values, timeZone).rows;
			expect(filters.menuLine(at, values[3], {})?.cell?.value).toBe(
				'Jan 31, 2026'
			);
		});
	});

	it('filter a time with no zone by the time written', () => {
		expect(
			kept(NAIVE, timeZone, {
				from: '2026-01-31T23:00',
				to: '2026-01-31T23:59'
			})
		).toBe(1);
	});

	it('count a time in its sourceZone where its cell shows it', () => {
		// Half past midnight in Tokyo is the day before in both zones; its evening is the same day in both.
		expect(
			counted(
				['2026-02-01T00:30:00', '2026-02-01T20:00:00'],
				timeZone,
				'month',
				{
					sourceZone: 'Asia/Tokyo'
				}
			)
		).toEqual({ 'Jan 2026': 1, 'Feb 2026': 1 });
	});

	it('take the median on the clock the values are on', () => {
		const median = (values: unknown[]) =>
			reported(values, timeZone, {
				at: { aggregate: 'median' }
			}).totals[0].text.replace(/\s/gu, ' ');
		expect(median([NAIVE[3], NAIVE[3]])).toBe('Jan 31, 2026, 11:30 PM');
		expect(median(DAYS)).toBe('Jan 5, 2026');
	});

	it.each<[string, unknown[], string]>([
		['order_date', [20231231, 20240102], 'Jan 1, 2024'],
		['order_date', ['20231231', '20240102'], 'Jan 1, 2024'],
		['order_date', ['2023年12月31日', '2024年1月2日'], 'Jan 1, 2024'],
		[
			'startMicros',
			['1704110400000000', '1704110520000000'],
			timeZone === 'Europe/Prague'
				? 'Jan 1, 2024, 1:01 PM'
				: 'Jan 1, 2024, 7:01 AM'
		]
	])(
		'take the median of %s written %j as the date its cells show',
		(key, values, median) => {
			const table = reportOf(
				values.map((v) => ({ [key]: v, shop: 'a' })),
				{ $: { groupBy: columnKey('shop') }, [key]: { aggregate: 'median' } },
				{ locale: 'en-US', timeZone }
			)[0];
			const totals = [table.totals, table.groups!.list[0].totals];
			for (const [total] of totals) {
				expect(total.text.replace(/\s/gu, ' ')).toBe(median);
				expect(total.leftOut).toBeUndefined();
			}
		}
	);

	it.each<{ written: string; values: unknown[]; own?: FieldOptions }>([
		{ written: 'times with no zone', values: NAIVE },
		{ written: 'days', values: DAYS },
		{ written: 'moments in UTC', values: UTC },
		{
			written: 'moments with an offset',
			values: NAIVE.map((s) => `${s}+05:30`)
		},
		{
			written: 'seconds',
			values: UTC.map((s) => Date.parse(s) / 1000)
		},
		{
			written: 'times in a sourceZone',
			values: NAIVE,
			own: { sourceZone: 'Asia/Tokyo' }
		},
		{
			written: 'times within one evening',
			values: [0, 1, 2, 3].flatMap((h) =>
				[0, 25, 50].map((m) => `2026-01-31T2${h}:${m || '00'}:00`)
			)
		}
	])('keep the rows a picked bar of $written counts', ({ values, own }) => {
		const twice = [...values, ...values];
		const d = stateOf(twice, timeZone, own).rows.filters.distributionOf(at);
		if (d?.kind !== 'bins') throw new Error('expected bins');
		expect(d.counts.reduce((a, b) => a + b)).toBe(twice.length);
		const rows = d.counts.map((_, i) => {
			const picked = distributionFilter(undefined, {
				kind: 'bin',
				from: d.edges[i],
				to: d.edges[i + 1],
				dates: true,
				step: d.step,
				discrete: false
			})!;
			return kept(twice, timeZone, optionFromFilter(picked, []), own);
		});
		expect(rows).toEqual(d.counts);
	});

	it.each([
		{
			period: 'day',
			keys: [
				'2025-12-31',
				'2026-01-01',
				'2026-01-05',
				'2026-01-31',
				'2026-02-01'
			]
		},
		{ period: 'week', keys: ['2026-W01', '2026-W02', '2026-W05'] },
		{ period: 'month', keys: ['2025-12', '2026-01', '2026-02'] },
		{ period: 'quarter', keys: ['2025-Q4', '2026-Q1'] },
		{ period: 'year', keys: ['2025', '2026'] }
	] as const)('keep the rows a picked $period counts', ({ period, keys }) => {
		for (const values of [NAIVE, DAYS, UTC]) {
			const groups = counted(values, timeZone, period);
			let total = 0;
			for (const key of keys) {
				const table = reported(values, timeZone, {
					$: { groupBy: at, period },
					at: { filter: bucketDateRange(key, period) }
				});
				// The rows left make that one group, whole.
				const list = table.groups!.list;
				expect(list.length).toBeLessThanOrEqual(1);
				for (const g of list) expect(g.items).toBe(groups[g.label]);
				total += table.shown;
			}
			expect(total).toBe(values.length);
		}
	});

	it.each(Object.keys(DATES_WRITTEN) as DateWritten[])(
		'fall in the year a formula gives, written as %s',
		(written) => {
			const format = { locale: 'en-US', timeZone };
			const r = random(17);
			let looked = 0;
			for (const name of DATE_NAMES) {
				const items = Array.from({ length: 40 }, () => ({
					[name]: DATES_WRITTEN[written](r)
				}));
				if (
					!items.every(
						(x) => formatValue(name, x[name], x, format).kind === 'date'
					)
				)
					continue;
				looked++;
				const by = (options: AuiOptions) => {
					const [table] = reportOf(items, options, format);
					expect(['day', 'moment']).toContain(
						table.columns.find((c) => c.name === name)!.kind
					);
					return Object.fromEntries(
						table.groups!.list.map((g) => [g.label.replace(',', ''), g.items])
					);
				};
				expect(
					by({
						$: { groupBy: columnKey('y'), compute: { y: `year(${name})` } }
					}),
					name
				).toEqual(by({ $: { groupBy: columnKey(name), period: 'year' } }));
			}
			expect(looked).toBeGreaterThan(0);
		}
	);
});
