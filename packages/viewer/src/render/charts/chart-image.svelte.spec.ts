import { describe, expect, it, onTestFinished } from 'vitest';
import type { Component } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { renderView } from '../table-testing';
import BarChart from './BarChart.svelte';
import BoxPlot from './BoxPlot.svelte';
import Heatmap from './Heatmap.svelte';
import HistogramChart from './HistogramChart.svelte';
import LineChart from './LineChart.svelte';
import ScatterChart from './ScatterChart.svelte';
import { chartSvg } from './chart-image';
import { stackOf, stackOver } from './stack-testing';

/** Draws a chart and gives its figure, once `ready` finds what it draws last. */
async function drawn<P extends Record<string, unknown>>(
	chart: Component<P>,
	props: P,
	ready: string
) {
	await renderView(chart, props);
	await expect.poll(() => document.querySelector(ready)).toBeTruthy();
	return document.querySelector<HTMLElement>('figure')!;
}

/** Lists the words of the image that stand outside the chart's own drawing. */
const words = (svg: SVGSVGElement) =>
	[...svg.querySelectorAll(':scope > text')].map((el) => el.textContent);

/** Draws `svg` on the page, to read where its parts are. */
function placed(svg: SVGSVGElement) {
	document.body.append(svg);
	onTestFinished(() => svg.remove());
	const image = svg.getBoundingClientRect();
	const at = (el: Element) => {
		const r = el.getBoundingClientRect();
		return {
			left: r.left - image.left,
			right: r.right - image.left,
			middle: (r.left + r.right) / 2 - image.left,
			top: r.top - image.top,
			bottom: r.bottom - image.top
		};
	};
	const text = (s: string) =>
		at(
			[...svg.querySelectorAll(':scope > text')].find(
				(el) => el.textContent === s
			)!
		);
	const all = [...svg.querySelectorAll(':scope > *')].map(at);
	return {
		text,
		plot: at(svg.querySelector(':scope > svg')!),
		width: image.width,
		height: image.height,
		all
	};
}

const line = (dates: (string | undefined)[], values: number[]) =>
	drawn(
		LineChart,
		{
			title: 'Visitors',
			format: String,
			locale: 'en-US',
			period: 'day',
			stack: stackOver(dates, 'day', { Web: values })
		},
		'figure.au-line .label'
	);

describe('the image of a chart', () => {
	it('has a line chart’s dates and highest value, where the page has them', async () => {
		const figure = await line(
			['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05'],
			[4, 9, 6, 8]
		);
		const box = figure.querySelector('.plot')!.getBoundingClientRect();
		const labels = [...figure.querySelectorAll('.label')].map((el) => {
			const r = el.getBoundingClientRect();
			return {
				text: el.textContent.trim(),
				middle: (r.left + r.right) / 2 - box.left
			};
		});
		expect(labels.length).toBeGreaterThan(1);
		const svg = chartSvg(figure)!;
		expect(words(svg)).toEqual(['Visitors', '9', ...labels.map((l) => l.text)]);
		const image = placed(svg);
		expect(image.text('9').bottom).toBeLessThanOrEqual(image.plot.top + 1);
		for (const l of labels) {
			const at = image.text(l.text);
			expect(at.top).toBeGreaterThanOrEqual(image.plot.bottom - 1);
			expect(Math.abs(at.middle - image.plot.left - l.middle)).toBeLessThan(2);
		}
		// The line under the plot, and a mark over each date.
		expect(svg.querySelectorAll(':scope > rect')).toHaveLength(
			2 + figure.querySelectorAll('.tick').length
		);
		for (const part of image.all) {
			expect(part.left).toBeGreaterThanOrEqual(0);
			expect(part.right).toBeLessThanOrEqual(image.width + 0.5);
			expect(part.bottom).toBeLessThanOrEqual(image.height + 0.5);
		}
	});

	it('draws the dots beside a pause, and says what is off the line', async () => {
		const figure = await line(
			['2026-10-01', '2026-10-02', '2026-10-20', undefined],
			[4, 9, 6, 8]
		);
		const svg = chartSvg(figure)!;
		const dots = [...svg.querySelectorAll('path')].find((p) =>
			p.getAttribute('d')?.includes('h0')
		)!;
		// A dot is a line of no length: only round ends show it.
		expect(dots.style.strokeLinecap).toBe('round');
		expect(words(svg).at(-1)).toBe(t('chart.undated', { value: '8' }));
	});

	it('has a scatter chart’s axis names and count', async () => {
		const figure = await drawn(
			ScatterChart,
			{
				title: 'Flats',
				xLabel: 'Area',
				yLabel: 'Price',
				series: [],
				formatX: String,
				formatY: String,
				points: [1, 2, 3].map((x) => ({
					x,
					y: x * 2,
					label: `Flat ${x}`,
					series: 0
				}))
			} as never,
			'figure.au-scatter .axes'
		);
		const svg = chartSvg(figure)!;
		expect(words(svg)).toEqual(
			expect.arrayContaining(['Flats', '↑ Price', 'Area →'])
		);
		expect(words(svg)[1]).toContain(
			t('common.itemCount', { count: 3, n: '3' })
		);
	});

	it('names a heatmap’s rows, and has its key and note', async () => {
		const figure = await drawn(
			Heatmap,
			{
				grid: [
					[1, 2],
					[3, 4]
				],
				axes: {
					rows: { key: 'users', values: [10, 20] },
					columns: { key: 'size', values: [1, 2] }
				},
				labels: { rows: 'Users', columns: 'Size' },
				title: 'Wait',
				outline: { rows: [0, 1], columns: [0, 1], key: 'Working hours' },
				note: 'Two were left out'
			},
			'figure.au-heatmap svg text'
		);
		const svg = chartSvg(figure)!;
		expect(words(svg)).toEqual([
			'Wait',
			'· Users × Size',
			'Working hours',
			'Two were left out'
		]);
		// The grid, and the dashed box beside the key's words.
		expect(svg.querySelectorAll(':scope > svg')).toHaveLength(2);
	});

	it('has a box plot’s key', async () => {
		const spread = {
			count: 5,
			min: 1,
			low: 1,
			q1: 2,
			median: 3,
			q3: 4,
			high: 5,
			max: 5,
			outliers: []
		};
		const box = await drawn(
			BoxPlot,
			{
				title: 'Hours',
				format: String,
				groups: [{ label: 'Post', spread }]
			},
			'figure.au-spread .median'
		);
		expect(words(chartSvg(box)!)).toEqual(['Hours', t('chart.boxPlotKey')]);
	});

	it('has a histogram’s count', async () => {
		const figure = await drawn(
			HistogramChart,
			{
				data: { edges: [0, 10, 20], counts: [2, 3], discrete: false },
				title: 'Sizes',
				format: String
			},
			'figure.au-histogram .bar'
		);
		expect(words(chartSvg(figure)!)).toEqual([
			'Sizes',
			`· ${t('common.valueCount', { count: 5, n: '5' })}`
		]);
	});

	it('says how many bars are left out, in lines no wider than the plot', async () => {
		const names = Array.from({ length: 50 }, (_, i) => `Town ${i}`);
		const figure = await drawn(
			BarChart,
			{
				title: 'Orders',
				format: String,
				stack: stackOf(names, { Orders: names.map((_, i) => i + 1) }),
				unshown: () => 'The table below has all of them. '.repeat(12).trim()
			},
			'figure.au-bars rect.seg'
		);
		const svg = chartSvg(figure)!;
		const note = words(svg).slice(1);
		expect(note.length).toBeGreaterThan(1);
		expect(note.join(' ')).toBe(
			'The table below has all of them. '.repeat(12).trim()
		);
		const image = placed(svg);
		for (const part of image.all)
			expect(part.right).toBeLessThanOrEqual(image.width + 0.5);
	});

	it('names a sum in its heading, whose icon is not taken for the drawing', async () => {
		const figure = await drawn(
			BarChart,
			{
				title: '∑ Size',
				format: String,
				stack: stackOf(['a', 'b'], { '∑ Size': [1, 2] })
			},
			'figure.au-bars rect.seg'
		);
		expect(words(chartSvg(figure)!)[0]).toBe('∑ Size');
		// Without its drawing there is nothing to save: the heading's icon is none.
		figure.querySelector('rect.seg')!.closest('svg')!.remove();
		expect(chartSvg(figure)).toBeUndefined();
	});
});
