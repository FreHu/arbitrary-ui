import { describe, expect, it } from 'vitest';
import { MAX_SERIES } from './shapes/bars';
import type { Row } from './shape';
import { DAY_MS } from './values/time-units';
import { valueDistribution } from './value-distribution';

const rows = (values: unknown[]): Row[] =>
	values.map((v, i) => ({ key: i, cells: { c: v } }));

describe('valueDistribution', () => {
	it('shares a few values, most common first, and counts what the filter keeps', () => {
		const s = valueDistribution(
			rows(['paid', 'shipped', 'paid', 'paid', 'cancelled', 'shipped']),
			'c',
			'other',
			{ keeps: (r) => r.cells.c !== 'cancelled' }
		);
		expect(s).toEqual({
			kind: 'shares',
			shares: [
				expect.objectContaining({ key: 'paid', count: 3, kept: 3 }),
				expect.objectContaining({ key: 'shipped', count: 2, kept: 2 }),
				expect.objectContaining({ key: 'cancelled', count: 1, kept: 0 })
			],
			rest: undefined,
			total: 6
		});
	});

	it('shares objects by the field "title" names, as their cells show', () => {
		const customers = ['C-17', 'C-52', 'C-17'].map((id, i) => ({
			name: `Ann ${i}`,
			id
		}));
		const shares = (title?: string) => {
			const s = valueDistribution(rows(customers), 'c', 'other', {
				keeps: (r) => (r.cells.c as { id: string }).id === 'C-17',
				options: { title }
			});
			return s?.kind === 'shares'
				? s.shares.map((v) => [v.key, v.count, v.kept])
				: s;
		};
		expect(shares('id')).toEqual([
			['C-17', 2, 2],
			['C-52', 1, 0]
		]);
		// By their names, each is its own.
		expect(shares()).toBeUndefined();
	});

	it('has no value distribution for lists of objects, whose cells read only how many', () => {
		const list = (n: number) => Array.from({ length: n }, (_, i) => ({ i }));
		expect(
			valueDistribution(
				rows([list(2), list(2), list(3), list(1)]),
				'c',
				'other'
			)
		).toBeUndefined();
	});

	it('folds the tail into one segment once the palette runs out', () => {
		const values = Array.from({ length: MAX_SERIES + 3 }, (_, i) =>
			Array.from({ length: 20 - i }, () => `v${i}`)
		).flat();
		const s = valueDistribution(rows(values), 'c', 'other');
		if (s?.kind !== 'shares') throw new Error('expected shares');
		expect(s.shares).toHaveLength(MAX_SERIES - 1);
		expect(s.rest?.folded.map((v) => v.key)).toEqual([
			`v${MAX_SERIES - 1}`,
			`v${MAX_SERIES}`,
			`v${MAX_SERIES + 1}`,
			`v${MAX_SERIES + 2}`
		]);
		expect(s.shares.reduce((n, v) => n + v.count, 0) + s.rest!.count).toBe(
			values.length
		);
	});

	it('draws nothing for identifiers, every value different', () => {
		const ids = Array.from({ length: 100 }, (_, i) => `id-${i}`);
		expect(valueDistribution(rows(ids), 'c', 'other')).toBeUndefined();
	});

	it('judges identifiers by every row, not the few a filter leaves', () => {
		const all = rows(Array.from({ length: 100 }, (_, i) => `id-${i}`));
		expect(
			valueDistribution(all.slice(0, 5), 'c', 'other', { all })
		).toBeUndefined();
		const statuses = rows(Array.from({ length: 100 }, (_, i) => `s${i % 4}`));
		const distribution = (n: number) =>
			valueDistribution(statuses.slice(0, n), 'c', 'other', { all: statuses });
		// A value repeats among the rows left: a value distribution.
		expect(distribution(5)).toBeDefined();
		// Each row left with its own value: none.
		expect(distribution(4)).toBeUndefined();
	});

	it('judges a big table by its first rows, as unique there is probably unique', () => {
		// Unique through the first 5,000 rows; every value twice over the whole table.
		const all = rows(
			Array.from({ length: 10_000 }, (_, i) => `id-${i % 5000}`)
		);
		// Rows left with a repeat (id-0 twice), which alone would make a value distribution.
		const pool = [all[0], all[5000], all[1]];
		expect(valueDistribution(pool, 'c', 'other', { all })).toBeUndefined();
	});

	it('bins numbers, the filter’s range kept, the top value in the last bin', () => {
		const values = Array.from({ length: 100 }, (_, i) => i);
		const s = valueDistribution(rows(values), 'c', 'measure', {
			keeps: (r) => (r.cells.c as number) < 50
		});
		if (s?.kind !== 'bins') throw new Error('expected bins');
		expect(s.counts.reduce((a, b) => a + b, 0)).toBe(100);
		expect(s.kept.reduce((a, b) => a + b, 0)).toBe(50);
		expect(s.counts.at(-1)).toBeGreaterThan(0);
		expect(s.dates).toBe(false);
	});

	it('bins dates by whole days, in the reader’s time zone', () => {
		const s = valueDistribution(
			rows([
				'2026-01-01T10:00:00Z',
				'2026-02-01T23:30:00Z',
				'2026-03-01T08:00:00Z',
				'not a date'
			]),
			'c',
			'date',
			{ timeZone: 'Europe/Bratislava' }
		);
		if (s?.kind !== 'bins') throw new Error('expected bins');
		expect(s.dates).toBe(true);
		expect(s.counts.reduce((a, b) => a + b, 0)).toBe(3);
		// Every edge a midnight: a span of bars is a span of days.
		expect(s.edges.every((e) => e % DAY_MS === 0)).toBe(true);
		// 23:30 UTC is already 2 February in Bratislava.
		const feb2 = Date.parse('2026-02-02');
		const i = s.edges.findIndex((e, k) => e <= feb2 && feb2 < s.edges[k + 1]);
		expect(s.counts[i]).toBeGreaterThan(0);
	});

	/** Counts `values`, all in UTC, as dates. */
	const dated = (values: string[], timeZone = 'UTC') => {
		const s = valueDistribution(rows(values), 'c', 'date', { timeZone });
		if (s?.kind !== 'bins') throw new Error('expected bins');
		return s;
	};
	/** Spreads `n` times evenly from `from`, `every` ms apart. */
	const times = (from: string, n: number, every: number) =>
		Array.from({ length: n }, (_, i) =>
			new Date(Date.parse(from) + i * every).toISOString()
		);

	it('counts a morning in hours, on the reader’s clock, not as one bar of the day', () => {
		const s = dated(
			times('2026-11-24T08:05:00Z', 40, 9 * 60_000),
			'Europe/Prague'
		);
		expect(s.step).toBe('hour');
		expect(s.counts.length).toBeGreaterThan(1);
		// Prague is an hour ahead in November: the first bar starts at 9:00 there, read in UTC.
		expect(new Date(s.edges[0]).toISOString()).toBe('2026-11-24T09:00:00.000Z');
		expect(s.edges.every((e) => e % 3_600_000 === 0)).toBe(true);
		// The figures are on the same clock as the bars.
		expect(new Date(s.summary.min).toISOString()).toBe(
			'2026-11-24T09:05:00.000Z'
		);
	});
	it('counts less than an hour in minutes, a few minutes in seconds', () => {
		expect(dated(times('2026-11-24T08:00:00Z', 30, 60_000)).step).toBe(
			'minute'
		);
		expect(dated(times('2026-11-24T08:00:00Z', 30, 1000)).step).toBe('second');
		expect(dated(times('2026-11-01T00:00:00Z', 30, 86_400_000)).step).toBe(
			'day'
		);
	});
	it('has one bar of one unit where every value is the same moment', () => {
		const s = dated(['2026-11-24T08:00:00Z', '2026-11-24T08:00:00Z']);
		expect(s.counts).toEqual([2]);
		expect(s.edges[1] - s.edges[0]).toBe(1000);
	});
});
