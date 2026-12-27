import { amountIn } from '../values/money';
import { describe, expect, it } from 'vitest';
import { MAX_SERIES, splitCandidates, stackBars } from './bars';

const label = (v: unknown) => String(v);

/** Holds a segment of +10 and −3, one of −5 alone, and one of 4. */
const signed = stackBars(
	[
		{
			label: 'x',
			members: [
				{ k: 'a', n: 10 },
				{ k: 'a', n: -3 },
				{ k: 'b', n: -5 },
				{ k: 'c', n: 4 }
			]
		}
	],
	'k',
	'n',
	label,
	amountIn
);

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
	const summed = stackBars(groups, 'product', 'revenue', label, amountIn);
	it('counts or sums per split value, largest series first', () => {
		const counted = stackBars(groups, 'product', undefined, label, amountIn);
		expect(counted.series.map((s) => s.label)).toEqual(['tea', 'coffee']);
		expect(counted.bars.map((b) => b.values)).toEqual([
			[1, 2],
			[1, 0]
		]);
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
			label,
			amountIn
		);
		expect(s.bars[0].total).toBe(14);
		expect(s.notAmounts).toBe(true);
		expect(summed.notAmounts).toBe(false);
	});
	it('folds the smallest series into Other past the palette', () => {
		const members = Array.from({ length: 12 }, (_, i) =>
			Array.from({ length: 12 - i }, () => ({ k: `v${i}` }))
		).flat();
		const s = stackBars(
			[{ label: 'all', members }],
			'k',
			undefined,
			label,
			amountIn
		);
		expect(s.series).toHaveLength(MAX_SERIES);
		expect(s.series.at(-1)!.label).toBe('Other (5)');
		expect(s.series.at(-1)!.folded).toEqual(['v7', 'v8', 'v9', 'v10', 'v11']);
		expect(s.series.slice(0, -1).every((x) => !x.folded)).toBe(true);
		expect(s.bars[0].total).toBe(members.length);
	});
	it('sums each segment with its negatives, its sign kept, and the total is the net', () => {
		expect(signed.bars[0].values).toEqual([7, -5, 4]);
		expect(signed.bars[0].total).toBe(6);
	});
	it('ranks series by size, one below zero by how far below it is', () => {
		expect(signed.series.map((s) => s.key)).toEqual(['a', 'b', 'c']);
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
