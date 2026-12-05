// What the value distribution under a column's heading says and how it is colored: ValueDistribution.svelte draws it,
// FilterMenu writes a bar's line with binText.
import type {
	ValueDistribution,
	DistributionShare
} from '@arbitrary-ui/core/infer/value-distribution';
import type { Aggregate, ValueText } from '@arbitrary-ui/core/infer/table';
import type { Formatted, Tone } from '@arbitrary-ui/core/infer/values';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { aggregateLabel } from './table-view';
import { share } from '../charts/chart.svelte';
import { seriesVar } from '../charts/palette';

type Bins = Extract<ValueDistribution, { kind: 'bins' }>;

/** Names what a click on the value distribution picked: a value, the folded rest, or a bin of numbers or dates. */
export type DistributionPick =
	| { kind: 'share'; key: ValueText }
	| { kind: 'rest' }
	| {
			kind: 'bin';
			from: number;
			to: number;
			dates: boolean;
			discrete: boolean;
	  };

/**
 * Returns a chip tone's color: the one its chip is tinted with (hooks.css, `.au-chip-hue` from
 * `--h`), at full strength.
 */
export const toneColor = (tone: Tone) =>
	typeof tone === 'number'
		? `oklch(0.6 0.14 ${tone})`
		: {
				good: 'var(--color-good)',
				bad: 'var(--color-bad)',
				warn: 'var(--color-warn)',
				neutral: 'var(--color-muted)'
			}[tone];

/** Gives the tone a cell shown as `f` is drawn in, or undefined when it isn't a chip. */
export const chipTone = (f: Formatted): Tone | undefined =>
	// A chip with no tone of its own is drawn neutral (Chip.svelte).
	f.kind === 'chip' ? (f.tone ?? 'neutral') : undefined;

/**
 * Colors each value as its chip in the cells: "cancelled" red in both. In a column of chips, a
 * value shown as none (an empty cell) is neutral; a column with no chips takes the palette.
 */
export function shareColors(
	shares: DistributionShare[],
	toneOf: ((v: DistributionShare) => Tone | undefined) | undefined
): string[] {
	const tones = shares.map((v) => toneOf?.(v));
	return tones.some((t) => t !== undefined)
		? tones.map((t) => toneColor(t ?? 'neutral'))
		: shares.map((_, i) => `var(${seriesVar(i)})`);
}

/** Writes a segment's tooltip: its value, rows and share, or that the column's filter drops it. */
export const shareText = (
	label: string,
	n: number,
	kept: number,
	of: number,
	count: (n: number) => string
) =>
	kept
		? t('table.distributionShare', {
				value: label,
				n: count(n),
				share: share(n, of)
			})
		: t('table.distributionDropped', { value: label, n: count(n) });

/**
 * Writes bar `i`'s span and rows, for its tooltip: `100 – 200 · 1,204`. Whole numbers hold the
 * bar's start up to the next edge less one, and a bar of one value is named alone: `3 · 99`.
 */
export function binText(
	bins: Bins,
	i: number,
	edgeText: (n: number, dates: boolean) => string,
	count: (n: number) => string
): string {
	const from = bins.edges[i];
	const last = bins.discrete ? bins.edges[i + 1] - 1 : bins.edges[i + 1];
	const n = count(bins.counts[i]);
	return last === from
		? t('table.distributionValue', { value: edgeText(from, bins.dates), n })
		: t('table.distributionBin', {
				from: edgeText(from, bins.dates),
				to: edgeText(last, bins.dates),
				n
			});
}

/**
 * Sums up a column of numbers or dates for every bar's tooltip, under the bar's own line: how many,
 * how many empty, then where the values lie and how far they spread. Dates give their earliest, median
 * and latest alone: an average or a deviation of moments isn't a date.
 */
export function binFigures(
	bins: Bins,
	edgeText: (n: number, dates: boolean) => string,
	count: (n: number) => string
): string {
	const { summary: s, dates } = bins;
	// A computed figure keeps one decimal more than the values have (summarize), not every digit.
	const rounded = (v: number | undefined) =>
		v === undefined || dates ? v : Number(v.toFixed(s.decimals));
	const figure = (fn: Aggregate, v: number | undefined) =>
		v === undefined
			? []
			: [
					t('table.figure', {
						figure: aggregateLabel(fn, dates),
						value: edgeText(v, dates)
					})
				];
	const counts = [
		t('table.figure', {
			figure: aggregateLabel('count', dates),
			value: count(s.count)
		}),
		...(s.empty
			? [
					t('table.figure', {
						figure: t('table.emptyCount'),
						value: count(s.empty)
					})
				]
			: [])
	];
	const where = [
		...figure('min', s.min),
		...figure('median', rounded(s.median)),
		...(dates ? [] : figure('avg', rounded(s.mean))),
		...figure('max', s.max)
	];
	const spread = dates
		? []
		: [
				...figure('stdev', rounded(s.stdev)),
				...figure('p95', rounded(s.percentiles[95]))
			];
	return [counts, where, spread]
		.filter((l) => l.length)
		.map((l) => l.join(' · '))
		.join('\n');
}

/**
 * Places the quartiles over the bars, 0 to 1 across the value distribution, the median strongest: the distribution reads
 * as a box plot too. Each bar is as wide as the next, so a value sits in its bar's share of the width.
 */
export function quartileTicks(bins: Bins): { at: number; median: boolean }[] {
	const { edges, summary: s } = bins;
	const bars = edges.length - 1;
	const at = (v: number) => {
		let i = 0;
		while (i < bars - 1 && v >= edges[i + 1]) i++;
		const width = edges[i + 1] - edges[i] || 1;
		return (i + Math.min(1, Math.max(0, (v - edges[i]) / width))) / bars;
	};
	return [
		{ at: at(s.q1), median: false },
		{ at: at(s.median), median: true },
		{ at: at(s.q3), median: false }
	];
}
