import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Row } from '@arbitrary-ui/core/infer/shape';
import {
	valueDistribution,
	type ValueDistribution
} from '@arbitrary-ui/core/infer/value-distribution';
import { describe, expect, it } from 'vitest';
import {
	binFigures,
	binText,
	chipTone,
	quartileTicks,
	shareColors,
	shareText,
	toneColor
} from './value-distribution';

const rows = (values: unknown[]): Row[] =>
	values.map((v, i) => ({ key: i, cells: { c: v } }));
const bins = (values: unknown[], kind: 'measure' | 'date' = 'measure') => {
	const s = valueDistribution(rows(values), 'c', kind, { timeZone: 'UTC' });
	if (s?.kind !== 'bins') throw new Error('expected bins');
	return s;
};
const shares = (values: unknown[]) => {
	const s = valueDistribution(rows(values), 'c', 'other');
	if (s?.kind !== 'shares') throw new Error('expected shares');
	return s;
};
const edge = (n: number, dates: boolean) =>
	dates ? new Date(n).toISOString().slice(0, 10) : String(n);
const count = String;
const figure = (
	name: 'count' | 'min' | 'median' | 'average' | 'max' | 'stdev' | 'p95',
	value: string
) => t('table.figure', { figure: t(`aggregate.${name}`), value });
const ONE_TO_TWENTY = Array.from({ length: 20 }, (_, i) => i + 1);

describe('toneColor', () => {
	it('gives a hue the chip’s color at full strength, a meaning its theme color', () => {
		expect(toneColor(30)).toBe('oklch(0.6 0.14 30)');
		expect(toneColor('bad')).toBe('var(--color-bad)');
		expect(toneColor('neutral')).toBe('var(--color-muted)');
	});
});

describe('chipTone', () => {
	it('draws a chip without a tone neutral, and anything else as no chip', () => {
		expect(chipTone({ kind: 'chip', text: 'x', tone: 'good' })).toBe('good');
		expect(chipTone({ kind: 'chip', text: 'x' })).toBe('neutral');
		expect(chipTone({ kind: 'text', text: 'x' })).toBeUndefined();
	});
});

describe('shareColors', () => {
	const s = shares(['md', 'json', 'md', '', 'md', 'json']);
	it('colors values as their chips, an empty cell beside them neutral', () => {
		const hues: Record<string, number> = { md: 30, json: 200 };
		expect(shareColors(s.shares, (v) => hues[v.key])).toEqual([
			'oklch(0.6 0.14 30)',
			'oklch(0.6 0.14 200)',
			'var(--color-muted)'
		]);
	});
	it('takes the palette where no value is a chip', () => {
		expect(shareColors(s.shares, () => undefined)).toEqual([
			'var(--cat-1)',
			'var(--cat-2)',
			'var(--cat-3)'
		]);
		expect(shareColors(s.shares, undefined)).toHaveLength(3);
	});
});

describe('shareText', () => {
	it('says a value’s rows and share, or that the filter drops it', () => {
		expect(shareText('paid', 3, 3, 6, count)).toBe(
			t('table.distributionShare', { value: 'paid', n: '3', share: '50%' })
		);
		expect(shareText('paid', 3, 0, 6, count)).toBe(
			t('table.distributionDropped', { value: 'paid', n: '3' })
		);
	});
});

describe('binText', () => {
	const distribution = (
		edges: number[],
		discrete: boolean
	): Extract<ValueDistribution, { kind: 'bins' }> => ({
		...bins(ONE_TO_TWENTY),
		edges,
		counts: edges.slice(1).map(() => 5),
		discrete
	});
	it('names a span of whole numbers up to the next edge less one', () => {
		expect(binText(distribution([0, 5, 10], true), 0, edge, count)).toBe(
			t('table.distributionBin', { from: '0', to: '4', n: '5' })
		);
	});
	it('names a bar of one value alone', () => {
		expect(binText(distribution([3, 4], true), 0, edge, count)).toBe(
			t('table.distributionValue', { value: '3', n: '5' })
		);
	});
	it('ends a bar of dates on its last moment, never on a day or hour no value reaches', () => {
		// The span as the language writes it, what both ends share once (EdgeText's `to`).
		const span = (n: number, _: boolean, step?: string, to?: number) =>
			to === undefined
				? `${new Date(n).toISOString()}/${step}`
				: `${new Date(n).toISOString()}–${new Date(to).toISOString()}/${step}`;
		const day = bins(['2026-11-24T08:00:00Z', '2026-11-24T08:00:00Z'], 'date');
		expect(binText(day, 0, span, count)).toBe(
			t('table.distributionValue', {
				value: '2026-11-24T08:00:00.000Z/second',
				n: '2'
			})
		);
		const hours = bins(
			Array.from({ length: 30 }, (_, i) =>
				new Date(Date.parse('2026-11-24T08:00:00Z') + i * 600_000).toISOString()
			),
			'date'
		);
		expect(hours.step).toBe('hour');
		expect(binText(hours, 0, span, count)).toBe(
			t('table.distributionValue', {
				value: '2026-11-24T08:00:00.000Z–2026-11-24T08:59:00.000Z/hour',
				n: '6'
			})
		);
	});
	it('runs a span of amounts to the next edge', () => {
		expect(binText(distribution([0, 2.5], false), 0, edge, count)).toBe(
			t('table.distributionBin', { from: '0', to: '2.5', n: '5' })
		);
	});
});

describe('binFigures', () => {
	it('counts, then where numbers lie, then how far they spread, one decimal past the values', () => {
		expect(binFigures(bins(ONE_TO_TWENTY), edge, count).split('\n')).toEqual([
			figure('count', '20'),
			[
				figure('min', '1'),
				figure('median', '10.5'),
				figure('average', '10.5'),
				figure('max', '20')
			].join(' · '),
			[figure('stdev', '5.9'), figure('p95', '19.1')].join(' · ')
		]);
	});
	it('counts the empty cells beside the values', () => {
		const [counts] = binFigures(
			bins([...ONE_TO_TWENTY, null, '']),
			edge,
			count
		).split('\n');
		expect(counts).toBe(
			[
				figure('count', '20'),
				t('table.figure', { figure: t('table.emptyCount'), value: '2' })
			].join(' · ')
		);
	});
	it('says how many once where one bar holds every value', () => {
		const one = bins(['2026-11-24T08:00:00Z', '2026-11-24T08:00:00Z'], 'date');
		expect(one.counts).toHaveLength(1);
		expect(binFigures(one, edge, count)).not.toContain(figure('count', '2'));
	});
	it('gives dates their earliest, median and latest alone', () => {
		const days = ONE_TO_TWENTY.map(
			(d) => `2026-01-${String(d).padStart(2, '0')}`
		);
		const lines = binFigures(bins(days, 'date'), edge, count).split('\n');
		expect(lines).toHaveLength(2);
		expect(lines[1]).toMatch(
			/^Earliest 2026-01-01 · Median .+ · Latest 2026-01-20$/
		);
	});
});

describe('quartileTicks', () => {
	it('places the quartiles across the value distribution, the median marked', () => {
		const ticks = quartileTicks(bins(ONE_TO_TWENTY));
		expect(ticks.map((k) => k.median)).toEqual([false, true, false]);
		const at = ticks.map((k) => k.at);
		expect(at).toEqual([...at].sort((a, b) => a - b));
		expect(at[0]).toBeGreaterThan(0);
		expect(at[2]).toBeLessThan(1);
	});
	it('keeps a value past the last edge inside the distribution', () => {
		const s = bins(ONE_TO_TWENTY);
		const ticks = quartileTicks({ ...s, summary: { ...s.summary, q3: 1e9 } });
		expect(ticks[2].at).toBe(1);
	});
});
