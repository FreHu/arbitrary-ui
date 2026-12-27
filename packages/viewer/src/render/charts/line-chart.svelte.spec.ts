import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DateBucket } from '@arbitrary-ui/core/infer/shapes/buckets';
import LineChart from './LineChart.svelte';
import { stackOver } from './stack-testing';
import { renderView } from '../table-testing';

const tipText = () =>
	document
		.querySelector('figure.au-line .au-chart-tip')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

/** Draws a line over `dates`, once its axis is measured. */
async function line(
	dates: (string | undefined)[],
	period: DateBucket,
	series: Record<string, number[]>,
	onpick?: (i: number) => void
) {
	await renderView(LineChart, {
		title: 'Visitors',
		format: String,
		locale: 'en-US',
		period,
		stack: stackOver(dates, period, series),
		onpick
	});
	const figure = [
		...document.querySelectorAll<HTMLElement>('figure.au-line')
	].at(-1)!;
	await expect.poll(() => figure.querySelector('.label')).toBeTruthy();
	return figure;
}

/** Reads how far along the plot, in percent, each point of the line is. */
const places = (figure: HTMLElement) =>
	figure
		.querySelector('polyline')!
		.getAttribute('points')!
		.split(' ')
		.map((p) => Math.round(Number(p.split(',')[0])));

describe('line chart', () => {
	it('walks its periods from the keyboard, the tooltip over each in turn', async () => {
		const figure = await line(
			['2026-07-01', '2026-08-01', '2026-09-01'],
			'month',
			{ Web: [100, 200, 300] }
		);
		figure.focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toBe('Jul 2026 100');
		const first = figure
			.querySelector('.au-chart-tip')!
			.getBoundingClientRect();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toBe('Aug 2026 200');
		// The tooltip moves along with the period.
		expect(
			figure.querySelector('.au-chart-tip')!.getBoundingClientRect().left
		).toBeGreaterThan(first.left);
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
		await expect.poll(tipText).toBe('Jul 2026 100');
	});

	it('breaks where a period has no value, a point beside the gap marked, and a 0 drawn', async () => {
		const figure = await line(
			['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05'],
			'day',
			{ Web: [4, 0, NaN, 3, 2] }
		);
		const runs = [...figure.querySelectorAll('polyline')].map((p) =>
			p
				.getAttribute('points')!
				.split(' ')
				.map((q) => q.split(',').map(Number))
		);
		expect(runs.map((r) => r.map(([x]) => x))).toEqual([
			[0, 25],
			[75, 100]
		]);
		expect(runs[0][1][1]).toBe(100);
		expect(
			figure.querySelector('.mark')!.getAttribute('d')!.match(/M/g)
		).toHaveLength(2);
	});

	it('gives a pause its width, and marks the points it lies between', async () => {
		const figure = await line(
			['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-11'],
			'day',
			{ Web: [1, 2, 3, 4], Shop: [2, 3, 4, 5] }
		);
		expect(places(figure)).toEqual([0, 10, 20, 100]);
		const marks = [...figure.querySelectorAll('.mark')];
		expect(marks).toHaveLength(2);
		for (const m of marks)
			expect(m.getAttribute('d')!.match(/M\d+/g)).toEqual(['M20', 'M100']);
	});

	it('marks nothing on a line without a pause, and draws a point alone', async () => {
		const months = await line(['2026-01-01', '2026-02-01'], 'month', {
			Web: [1, 2]
		});
		expect(months.querySelector('.mark')!.getAttribute('d')).toBe('');
		const one = await line(['2026-01-01'], 'month', { Web: [1] });
		expect(one.querySelector('.mark')!.getAttribute('d')).toMatch(/^M50 /);
	});

	it('finds the period nearest the pointer by its time, and picks it', async () => {
		const onpick = vi.fn();
		const figure = await line(
			['2026-10-01', '2026-10-02', '2026-10-11'],
			'day',
			{ Web: [1, 2, 3] },
			onpick
		);
		const plot = figure.querySelector<HTMLElement>('.plot')!;
		const { width } = plot.getBoundingClientRect();
		// Halfway along is nearest the second day, a tenth of the way in.
		await userEvent.hover(plot, { position: { x: width / 2, y: 40 } });
		await expect.poll(tipText).toBe('Oct 2, 2026 2');
		await userEvent.click(plot, { position: { x: width * 0.7, y: 40 } });
		expect(onpick).toHaveBeenCalledExactlyOnceWith(2);
	});

	it('leaves items without a date off the line, and says what they come to', async () => {
		const onpick = vi.fn();
		const figure = await line(
			['2026-10-01', '2026-10-02', undefined],
			'day',
			{ Web: [10, 20, 900] },
			onpick
		);
		expect(places(figure)).toEqual([0, 100]);
		// The axis fits the line, not what is off it.
		expect(figure.querySelector('.axis-label')!.textContent).toBe('20');
		const note = figure.querySelector<HTMLElement>('.small-note button')!;
		expect(note.textContent.trim()).toBe('No date, so not on the line: 900');
		note.click();
		expect(onpick).toHaveBeenCalledExactlyOnceWith(2);
	});
});
