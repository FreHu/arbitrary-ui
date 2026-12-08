import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import LineChart from './LineChart.svelte';
import { stackOf } from './stack-testing';
import { renderView } from '../table-testing';

const tipText = () =>
	document
		.querySelector('figure.au-line .au-chart-tip')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

describe('line chart', () => {
	it('walks its periods from the keyboard, the tooltip over each in turn', async () => {
		await renderView(LineChart, {
			title: 'Visitors',
			format: String,
			stack: stackOf(['Jul', 'Aug', 'Sep'], { Web: [100, 200, 300] })
		});
		const figure = document.querySelector<HTMLElement>('figure.au-line')!;
		await expect.poll(() => figure.querySelector('polyline')).toBeTruthy();
		figure.focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toBe('Jul 100');
		const first = figure
			.querySelector('.au-chart-tip')!
			.getBoundingClientRect();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toBe('Aug 200');
		// The tooltip moves along with the period.
		expect(
			figure.querySelector('.au-chart-tip')!.getBoundingClientRect().left
		).toBeGreaterThan(first.left);
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
		await expect.poll(tipText).toBe('Jul 100');
	});
});
