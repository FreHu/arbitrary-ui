import { watchCopies } from './clipboard-testing';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import type { Stack } from '@arbitrary-ui/core/infer/bars';
import BarChart from './BarChart.svelte';
import { chartSvg } from './chart-image';
import { pointer, renderOnce, renderView, rightClick } from './table-testing';

/** Groups `labels` with a series per entry of `series`, its values in the groups' order. */
function stackOf(labels: string[], series: Record<string, number[]>): Stack {
	const names = Object.keys(series);
	return {
		series: names.map((label) => ({ key: label, label })),
		bars: labels.map((label, i) => {
			const values = names.map((n) => series[n][i]);
			return {
				label,
				values,
				total: values.reduce((a, b) => a + b, 0)
			};
		}),
		other: false,
		clipped: false,
		notAmounts: false
	};
}

const MONTHS = ['Jul', 'Aug', 'Sep'];
const format = (n: number) => String(n);

async function drawn(
	props: Omit<ComponentProps<typeof BarChart>, 'title' | 'format'>
) {
	await renderView(BarChart, {
		title: 'Orders',
		format,
		...props
	});
	await expect
		.poll(() => document.querySelectorAll('figure.au-bars rect.seg').length)
		.toBeGreaterThan(0);
	return document.querySelector<HTMLElement>('figure.au-bars')!;
}

const boxes = (figure: Element, selector: string) =>
	[...figure.querySelectorAll(selector)].map((e) => e.getBoundingClientRect());

/** Reads a polyline's points on the page. */
function pointsOf(figure: Element, n = 0) {
	const line = figure.querySelectorAll<SVGPolylineElement>('polyline')[n];
	const svg = line.ownerSVGElement!.getBoundingClientRect();
	return [...line.points].map((p) => ({ x: svg.left + p.x, y: svg.top + p.y }));
}

const tipText = () =>
	document
		.querySelector('figure.au-bars .au-chart-tip')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

/** Holds one series of columns and a line over them. */
const ordersWithTarget = {
	vertical: true,
	stack: stackOf(MONTHS, { Orders: [100, 200, 300] }),
	lines: [{ label: 'Target', values: [300, 400, 100] }]
};

describe('bar chart', () => {
	describe('with a line over its columns', () => {
		renderOnce(() => drawn(ordersWithTarget));
		const chart = () => document.querySelector<HTMLElement>('figure.au-bars')!;

		it('draws lines over the bars: a point at each group’s middle, on the bars’ scale', async () => {
			const figure = chart();
			const bars = boxes(figure, 'rect.seg');
			const points = pointsOf(figure);
			expect(points).toHaveLength(3);
			points.forEach((p, i) =>
				expect(p.x).toBeCloseTo(bars[i].left + bars[i].width / 2, 0)
			);
			// One scale: the line's 300 at the top of the 300 bar, its 400 the top of the plot.
			expect(points[0].y).toBeCloseTo(bars[2].top, 0);
			expect(points[1].y).toBeLessThan(bars[2].top);
			expect(bars[2].height).toBeCloseTo(bars[0].height * 3, 0);

			expect(
				[...figure.querySelectorAll('.legend-item')].map((l) =>
					l.textContent?.trim()
				)
			).toEqual(['Orders', 'Target']);

			// Hovering a group shows every series' value there.
			const hits = figure.querySelectorAll('rect.hit');
			expect(hits).toHaveLength(3);
			pointer(hits[1], 'pointermove', 'mouse');
			await expect.poll(tipText).toBe('Aug Orders · 200 Target · 400');
			pointer(hits[1], 'pointerleave', 'mouse');
			await expect.poll(tipText).toBeUndefined();

			// The picture draws the lines.
			expect(chartSvg(figure)?.querySelector('polyline')).toBeTruthy();
		});

		it('takes the lines along as CSV, a column each after the bars', async () => {
			const copies = watchCopies();
			rightClick(chart());
			await page.getByRole('menuitemradio', { name: 'Copy' }).last().click();
			await expect
				.poll(copies.lastText)
				.toBe(
					'Group,Orders,Target\r\nJul,100,300\r\nAug,200,400\r\nSep,300,100\r\n'
				);
			copies.restore();
		});
	});

	it('draws several series side by side when grouped', async () => {
		const stack = stackOf(MONTHS, {
			Web: [100, 200, 300],
			Phone: [50, 100, 300]
		});
		const figure = await drawn({
			vertical: true,
			grouped: true,
			stack
		});
		const [web, phone] = boxes(figure, 'rect.seg');
		expect(phone.left).toBeGreaterThan(web.right - 0.5);
		expect(phone.bottom).toBeCloseTo(web.bottom, 0);
		expect(web.height).toBeCloseTo(phone.height * 2, 0);
		pointer(figure.querySelectorAll('rect.hit')[2], 'pointermove', 'mouse');
		await expect.poll(tipText).toBe('Sep Web · 300 Phone · 300');
	});

	it('stacks several series when not grouped, as before', async () => {
		const stack = stackOf(MONTHS, {
			Web: [100, 200, 300],
			Phone: [50, 100, 300]
		});
		const stackedFigure = await drawn({ vertical: true, stack });
		const [below, above] = boxes(stackedFigure, 'rect.seg');
		expect(above.bottom).toBeLessThanOrEqual(below.top + 0.5);
		expect(stackedFigure.querySelector('rect.hit')).toBeNull();
	});

	it('leaves a part below zero out of a stack, and says so', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Web: [100, 200, 300], Refunds: [-50, 0, 0] })
		});
		const parts = boxes(figure, 'rect.seg');
		expect(parts).toHaveLength(3);
		expect(parts[0].height * 3).toBeCloseTo(parts[2].height, 0);
		expect(figure.querySelector('.note')?.textContent).toContain(
			'Negative amounts'
		);
	});

	it('draws negatives below zero when grouped, with nothing left out', async () => {
		const figure = await drawn({
			vertical: true,
			grouped: true,
			stack: stackOf(MONTHS, { Web: [100, 200, 300], Refunds: [-50, 0, 0] })
		});
		const [web, refunds] = boxes(figure, 'rect.seg');
		expect(refunds.top).toBeGreaterThan(web.bottom - 0.5);
		expect(web.height).toBeCloseTo(refunds.height * 2, 0);
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('draws a line down the chart over bars across', async () => {
		const figure = await drawn({
			grouped: true,
			stack: stackOf(MONTHS, { Web: [100, 200, 300], Phone: [50, 100, 300] }),
			lines: [{ label: 'Target', values: [300, 100, 200] }]
		});
		const bars = boxes(figure, 'rect.seg');
		const points = pointsOf(figure);
		// Each point at its group's middle, down the side; Sep's 300 where its bars end.
		points.forEach((p, i) => {
			const [a, b] = [bars[2 * i], bars[2 * i + 1]];
			expect(p.y).toBeCloseTo((a.top + b.bottom) / 2, 0);
		});
		expect(points[1].y).toBeGreaterThan(points[0].y);
		expect(points[0].x).toBeCloseTo(bars[4].right, 0);
		// Several bars across: each group's bars one under the other.
		expect(bars[1].top).toBeGreaterThan(bars[0].bottom - 0.5);
	});

	it('shows axis titles and draws on the range it is given when every value fits', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [250, 500, 800] }),
			categoryTitle: 'Month',
			valueTitle: 'Orders placed',
			range: { min: 0, max: 1000 }
		});
		const words = [...figure.querySelectorAll('text.axis-title')].map(
			(t) => t.textContent
		);
		expect(words).toEqual(expect.arrayContaining(['Month', 'Orders placed']));
		// The top value is the range's, not the data's.
		expect(figure.querySelector('svg text.axis')?.textContent).toBe('1000');
		const [quarter, half] = boxes(figure, 'rect.seg');
		expect(half.height).toBeCloseTo(quarter.height * 2, 0);
		// 500 of 1000 is half the plot's 192px.
		expect(half.height).toBeCloseTo(96, 0);
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('ignores a range a value goes past, drawing on the values’ own scale', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [300, 600, 900] }),
			lines: [{ label: 'Target', values: [400, 1200, 800] }],
			valueTitle: 'Orders placed',
			range: { min: 0, max: 1000 }
		});
		expect(figure.querySelector('svg text.axis')?.textContent).toBe('1200');
		// 600 of 1200 is half the plot.
		expect(boxes(figure, 'rect.seg')[1].height).toBeCloseTo(96, 0);
		expect(
			[...figure.querySelectorAll('text.axis-title')].map((t) => t.textContent)
		).toEqual(['Orders placed']);
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('ignores a range a value falls below, starting the bars at zero', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [600, 800, 1000] }),
			range: { min: 700, max: 1000 }
		});
		const [six, , thousand] = boxes(figure, 'rect.seg');
		expect(thousand.height).toBeCloseTo(192, 0);
		expect(six.height).toBeCloseTo(192 * 0.6, 0);
		expect(
			[...figure.querySelectorAll('svg text.axis')].map((t) => t.textContent)
		).not.toContain('700');
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('starts the bars at a range’s lower end above zero, and writes both ends', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [600, 800, 1000] }),
			range: { min: 500, max: 1000 }
		});
		const [six, eight, thousand] = boxes(figure, 'rect.seg');
		expect(thousand.height).toBeCloseTo(192, 0);
		expect(eight.height).toBeCloseTo(six.height * 3, 0);
		expect(
			[...figure.querySelectorAll('svg text.axis')]
				.slice(0, 2)
				.map((t) => t.textContent)
		).toEqual(['1000', '500']);
	});
});
