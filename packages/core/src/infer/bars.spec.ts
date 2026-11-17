import { describe, expect, it } from 'vitest';
import { MAX_SERIES, splitCandidates, stackBars } from './bars';

const label = (v: unknown) => String(v);

describe('stackBars', () => {
	const groups = [
		{
			label: 'Prague',
			members: [
				{ product: 'tea', revenue: 10 },
				{ product: 'coffee', revenue: 30 },
				{ product: 'coffee', revenue: 5 }
			]
		},
		{ label: 'Brno', members: [{ product: 'tea', revenue: 7 }] }
	];
	it('counts or sums per split value, largest series first', () => {
		const counted = stackBars(groups, 'product', undefined, label);
		expect(counted.series.map((s) => s.label)).toEqual(['tea', 'coffee']);
		expect(counted.bars.map((b) => b.values)).toEqual([
			[1, 2],
			[1, 0]
		]);
		const summed = stackBars(groups, 'product', 'revenue', label);
		expect(summed.series.map((s) => s.label)).toEqual(['coffee', 'tea']);
		expect(summed.bars[0]).toEqual({
			label: 'Prague',
			values: [35, 10],
			total: 45
		});
	});
	it('leaves out a measure that isn’t an amount, and says so, not counting it as 0', () => {
		const s = stackBars(
			[
				{
					label: 'Prague',
					members: [
						{ product: 'tea', revenue: '10' },
						{ product: 'tea', revenue: 'n/a' },
						{ product: 'coffee', revenue: 4 }
					]
				}
			],
			'product',
			'revenue',
			label
		);
		expect(s.bars[0].total).toBe(14);
		expect(s.notAmounts).toBe(true);
		expect(stackBars(groups, 'product', 'revenue', label).notAmounts).toBe(
			false
		);
	});
	it('folds the smallest series into Other past the palette', () => {
		const members = Array.from({ length: 12 }, (_, i) =>
			Array.from({ length: 12 - i }, () => ({ k: `v${i}` }))
		).flat();
		const s = stackBars([{ label: 'all', members }], 'k', undefined, label);
		expect(s.series).toHaveLength(MAX_SERIES);
		expect(s.series.at(-1)!.label).toBe('Other (5)');
		expect(s.bars[0].total).toBe(members.length);
	});
	it('leaves negative amounts out and says so', () => {
		const s = stackBars(
			[
				{
					label: 'x',
					members: [
						{ k: 'a', n: -5 },
						{ k: 'b', n: 3 }
					]
				}
			],
			'k',
			'n',
			label
		);
		expect(s.clipped).toBe(true);
		expect(s.bars[0].total).toBe(3);
	});
});

describe('splitCandidates', () => {
	it('a handful of plain values, not IDs or objects', () => {
		const rows = Array.from({ length: 50 }, (_, i) => ({
			id: i,
			status: ['open', 'closed'][i % 2],
			one: 'same',
			meta: { a: i }
		}));
		expect(splitCandidates(rows, ['id', 'status', 'one', 'meta'])).toEqual([
			'status'
		]);
	});
});
