import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import flatsCsv from '@arbitrary-ui/examples/blocks/charts/flats.csv?raw';
import flatsOptions from '@arbitrary-ui/examples/blocks/charts/flats.aui.json?raw';
import { auiOf, csvRows, show } from '../table-testing';
import HistogramChart from './HistogramChart.svelte';
import Heatmap from './Heatmap.svelte';

/** Lists the labels left of `figure`'s plot, and whether each starts inside the chart. */
const leftLabels = (figure: string) =>
	[
		...document.querySelectorAll<SVGTextElement>(
			`${figure} text[text-anchor="end"]`
		)
	]
		.filter((t) => t.textContent.trim())
		.map((t) => ({ text: t.textContent.trim(), inside: t.getBBox().x >= 0 }));

/** Waits for the labels to be drawn, then expects every one to start inside the chart. */
const expectWhole = async (figure: string) => {
	await expect.poll(() => leftLabels(figure).length).toBeGreaterThan(1);
	await expect
		.poll(() => leftLabels(figure).filter((l) => !l.inside))
		.toEqual([]);
};

describe('the labels left of a plot', () => {
	it('show whole on a scatter of prices in the hundreds of thousands', async () => {
		await show(csvRows(flatsCsv), auiOf(flatsOptions));
		await expectWhole('figure.au-scatter');
		expect(leftLabels('figure.au-scatter').map((l) => l.text)).toContain(
			'€800,000'
		);
	});

	it('show whole on a candle chart of prices in the millions', async () => {
		const candles = [0, 1, 2].map((i) => ({
			openTime: 1794655769001 + i * 3_600_000,
			open: 6_500_000 + i * 1000,
			high: 6_520_000 + i * 1000,
			low: 6_480_000 + i * 1000,
			close: 6_510_000 + i * 1000,
			volume: 1000
		}));
		await show(
			candles,
			auiOf(JSON.stringify({ close: { format: 'money', currency: 'EUR' } }))
		);
		await expectWhole('figure.au-candles');
	});

	it('show whole on a histogram of millions of items a bin', async () => {
		await render(HistogramChart, {
			data: {
				edges: [0, 10, 20, 30],
				counts: [1_200_000, 3_400_000, 800_000],
				discrete: false
			},
			title: 'Sizes',
			format: String
		});
		await expectWhole('figure.au-histogram');
	});

	it('show whole on a heatmap whose rows are named by large numbers', async () => {
		await render(Heatmap, {
			grid: [
				[1, 2, 3],
				[4, 5, 6],
				[7, 8, 9]
			],
			axes: {
				rows: { key: 'account', values: [10_000_001, 10_000_002, 10_000_003] },
				columns: { key: 'day', values: [1, 2, 3] }
			},
			labels: { rows: 'Account', columns: 'Day' },
			title: 'Payments'
		});
		await expectWhole('figure.au-heatmap');
	});

	it('show whole on a heatmap with string row labels', async () => {
		await render(Heatmap, {
			grid: [
				[1, 2, 3, 4],
				[5, 6, 7, 8],
				[9, 10, 11, 12]
			],
			axes: {
				rows: { key: 'days', values: ['Mon', 'Tue', 'Wed'] },
				columns: { key: 'hours', values: [0, 1, 2, 3] }
			},
			labels: { rows: 'Days', columns: 'Hours' },
			title: 'Errors'
		});
		await expectWhole('figure.au-heatmap');
		expect(document.querySelector('figure.au-heatmap')?.textContent).toContain(
			'Mon'
		);
	});
});
