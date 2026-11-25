import { describe, expect, it } from 'vitest';
import { MAX_SERIES } from './bars';
import type { Row } from './shape';
import { valueStrip } from './value-strip';

const rows = (values: unknown[]): Row[] =>
	values.map((v, i) => ({ key: i, cells: { c: v } }));

describe('valueStrip', () => {
	it('shares a few values, most common first, and counts what the filter keeps', () => {
		const s = valueStrip(
			rows(['paid', 'shipped', 'paid', 'paid', 'cancelled', 'shipped']),
			'c',
			'other',
			(r) => r.cells.c !== 'cancelled'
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

	it('folds the tail into one segment once the palette runs out', () => {
		const values = Array.from({ length: MAX_SERIES + 3 }, (_, i) =>
			Array.from({ length: 20 - i }, () => `v${i}`)
		).flat();
		const s = valueStrip(rows(values), 'c', 'other', undefined);
		if (s?.kind !== 'shares') throw new Error('expected shares');
		expect(s.shares).toHaveLength(MAX_SERIES - 1);
		expect(s.rest?.values).toBe(4);
		expect(s.shares.reduce((n, v) => n + v.count, 0) + s.rest!.count).toBe(
			values.length
		);
	});

	it('draws nothing for identifiers, every value different', () => {
		const ids = Array.from({ length: 100 }, (_, i) => `id-${i}`);
		expect(valueStrip(rows(ids), 'c', 'other', undefined)).toBeUndefined();
	});

	it('bins numbers, the filter’s range kept, the top value in the last bin', () => {
		const values = Array.from({ length: 100 }, (_, i) => i);
		const s = valueStrip(
			rows(values),
			'c',
			'measure',
			(r) => (r.cells.c as number) < 50
		);
		if (s?.kind !== 'bins') throw new Error('expected bins');
		expect(s.counts.reduce((a, b) => a + b, 0)).toBe(100);
		expect(s.kept.reduce((a, b) => a + b, 0)).toBe(50);
		expect(s.counts.at(-1)).toBeGreaterThan(0);
		expect(s.dates).toBe(false);
	});

	it('bins dates by their time', () => {
		const s = valueStrip(
			rows(['2026-01-01', '2026-02-01', '2026-03-01', 'not a date']),
			'c',
			'date',
			undefined
		);
		if (s?.kind !== 'bins') throw new Error('expected bins');
		expect(s.dates).toBe(true);
		expect(s.counts.reduce((a, b) => a + b, 0)).toBe(3);
	});
});
