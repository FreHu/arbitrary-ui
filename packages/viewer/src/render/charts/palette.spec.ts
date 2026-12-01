import { describe, expect, it } from 'vitest';
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import { overlayFill, seriesFill } from './chart.svelte';
import { place } from '../diagram/graph-layout';
import { seriesVar, tailStart } from './palette';

const colors = (count: number, other = false) =>
	Array.from({ length: count }, (_, i) => seriesFill(i, count, other));

describe('the palette slot of a series', () => {
	it('gives every series its own color up to the palette size, never the neutral one', () => {
		const all = colors(MAX_SERIES);
		expect(new Set(all).size).toBe(MAX_SERIES);
		expect(all).not.toContain('var(--cat-other)');
	});

	it('gives a folded series the neutral color, only on the last', () => {
		const folded = colors(MAX_SERIES, true);
		expect(folded.at(-1)).toBe('var(--cat-other)');
		expect(new Set(folded.slice(0, -1)).size).toBe(MAX_SERIES - 1);
	});

	it('shares the neutral color from the last slot on, when there are more than the palette holds', () => {
		expect(tailStart(MAX_SERIES)).toBe(MAX_SERIES);
		expect(tailStart(MAX_SERIES + 1)).toBe(MAX_SERIES - 1);
		const tail = tailStart(MAX_SERIES + 5);
		expect(seriesVar(tail - 1, tail)).not.toBe('--cat-other');
		expect(seriesVar(tail, tail)).toBe('--cat-other');
		expect(seriesVar(MAX_SERIES + 20, tail)).toBe('--cat-other');
	});
});

describe('the color of an overlay line', () => {
	it('continues after the series, without reusing one', () => {
		const series = new Set(colors(3));
		const lines = [0, 1].map((k) => overlayFill(k, 3));
		expect(new Set([...series, ...lines]).size).toBe(5);
	});

	it('takes the ink color when the series use the whole palette, even a folded one', () => {
		expect(overlayFill(0, MAX_SERIES)).toBe('var(--color-ink-soft)');
		expect(overlayFill(3, MAX_SERIES)).toBe('var(--color-ink-soft)');
		expect(overlayFill(MAX_SERIES, 0)).toBe('var(--color-ink-soft)');
	});
});

describe('the color slots of a graph’s groups', () => {
	const groups = (count: number) => ({
		nodes: Array.from({ length: count }, (_, i) => ({
			id: `n${i}`,
			fields: {},
			group: `g${i}`
		})),
		edges: [] as [string, string][],
		placed: false
	});

	it('gives each group a color of its own up to the palette size', () => {
		const placed = place(groups(MAX_SERIES), 'force')!;
		expect(placed.legend).toHaveLength(MAX_SERIES);
		expect(placed.other).toBe(0);
	});

	it('folds the groups past the palette into "Other", from the last slot', () => {
		const placed = place(groups(MAX_SERIES + 3), 'force')!;
		expect(placed.legend).toHaveLength(MAX_SERIES - 1);
		expect(placed.other).toBe(4);
	});
});
