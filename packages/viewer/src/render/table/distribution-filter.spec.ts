import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
import type { ValueText } from '@arbitrary-ui/core/infer/table';
import { describe, expect, it } from 'vitest';
import { spanFilter, distributionFilter } from './distribution-filter';

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

describe('spanFilter', () => {
	it('keeps amounts up to the next bar, whole numbers up to one below it', () => {
		const span = { from: 10, to: 20, dates: false };
		expect(spanFilter({ ...span, discrete: false })).toMatchObject({
			kind: 'range',
			min: 10,
			max: 20
		});
		expect(spanFilter({ ...span, discrete: true })).toMatchObject({
			kind: 'range',
			min: 10,
			max: 19
		});
	});

	it('keeps whole days, the last the day before the next bar starts', () => {
		const f = spanFilter({
			from: day('2024-03-01'),
			to: day('2024-03-08'),
			dates: true,
			discrete: true
		});
		expect(f).toMatchObject({
			kind: 'dates',
			from: '2024-03-01',
			to: '2024-03-07'
		});
	});

	it('keeps the values ticked off in the filter it replaces, when of the same kind', () => {
		const range: ColumnFilter = { kind: 'range', min: 0, except: [5] };
		const dates: ColumnFilter = { kind: 'dates', except: ['2024-03-02'] };
		const amounts = { from: 0, to: 10, dates: false, discrete: true };
		const days = {
			from: day('2024-03-01'),
			to: day('2024-03-03'),
			dates: true,
			discrete: true
		};
		expect(spanFilter(amounts, range)).toMatchObject({ except: [5] });
		expect(spanFilter(days, dates)).toMatchObject({
			except: ['2024-03-02']
		});
		expect(spanFilter(amounts, dates)).toMatchObject({ except: undefined });
		expect(spanFilter(days, range)).toMatchObject({ except: undefined });
	});
});

describe('distributionFilter', () => {
	const bin = {
		kind: 'bin',
		from: 1,
		to: 4,
		dates: false,
		discrete: true
	} as const;

	it('keeps the clicked value alone, or the clicked bar', () => {
		expect(
			distributionFilter(undefined, { kind: 'share', key: 'paid' as ValueText })
		).toEqual({ kind: 'values', keep: new Set(['paid']) });
		expect(distributionFilter(undefined, bin)).toMatchObject({
			kind: 'range',
			min: 1,
			max: 3
		});
	});

	it('clears the filter when clicked on what it keeps already', () => {
		const share = { kind: 'share', key: 'paid' as ValueText } as const;
		expect(
			distributionFilter(distributionFilter(undefined, share), share)
		).toBeUndefined();
		expect(
			distributionFilter({ kind: 'range', min: 1, max: 3 }, bin)
		).toBeUndefined();
	});

	it('starts afresh, the values ticked off in the filter menu dropped', () => {
		expect(
			distributionFilter({ kind: 'range', min: 1, max: 3, except: [2] }, bin)
		).toMatchObject({ kind: 'range', min: 1, max: 3, except: undefined });
	});
});
