import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import { foldSlices, largestSlicesFirst, type Slice } from './pie-slices';

const slice = (label: string, value: number): Slice => ({
	label,
	value,
	display: String(value)
});
const format = (n: number) => `#${n}`;

describe('foldSlices', () => {
	it('keeps every slice while there is a palette slot for each', () => {
		const slices = Array.from({ length: MAX_SERIES }, (_, i) =>
			slice(`s${i}`, i + 1)
		);
		expect(foldSlices(slices, format)).toEqual(slices);
	});

	it('leaves out slices that are zero, negative or not a number', () => {
		expect(
			foldSlices(
				[
					slice('a', 3),
					slice('zero', 0),
					slice('minus', -2),
					slice('nan', NaN),
					slice('inf', Infinity),
					slice('b', 1)
				],
				format
			).map((s) => s.label)
		).toEqual(['a', 'b']);
	});

	it('folds the smallest into one “Other”, largest first, once the slots run out', () => {
		const slices = Array.from({ length: MAX_SERIES + 2 }, (_, i) =>
			slice(`s${i}`, i + 1)
		);
		const folded = foldSlices(slices, format);
		expect(folded).toHaveLength(MAX_SERIES);
		const kept = folded.slice(0, -1);
		expect(kept.map((s) => s.value)).toEqual(
			Array.from({ length: MAX_SERIES - 1 }, (_, i) => MAX_SERIES + 2 - i)
		);
		// 1 + 2 + 3: the three smallest.
		expect(folded.at(-1)).toEqual({
			label: t('group.other', { count: 3 }),
			value: 6,
			display: '#6',
			other: true,
			folded: ['s2', 's1', 's0']
		});
	});
});

describe('largestSlicesFirst', () => {
	it('orders by value and keeps "Other" last even when it is the largest', () => {
		const other = { ...slice('rest', 500), other: true };
		const given = [
			slice('small', 10),
			other,
			slice('big', 90),
			slice('mid', 40)
		];
		expect(largestSlicesFirst(given).map((s) => s.label)).toEqual([
			'big',
			'mid',
			'small',
			'rest'
		]);
	});

	it('leaves the given list as it was', () => {
		const given = [slice('a', 1), slice('b', 2)];
		largestSlicesFirst(given);
		expect(given.map((s) => s.label)).toEqual(['a', 'b']);
	});
});
