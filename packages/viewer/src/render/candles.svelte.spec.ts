import { describe, expect, it } from 'vitest';
import { hintsOf, pointer, show, table } from './table-testing';

const candle = (i: number, up: boolean) => {
	const open = 65414 + i * 10;
	const close = up ? open + 36 : open - 36;
	return {
		openTime: 1794655769001 + i * 3_600_000,
		open,
		high: Math.max(open, close) + 40,
		low: Math.min(open, close) - 40,
		close,
		volume: 1000 + i * 100
	};
};

describe('a candle table', () => {
	it('draws candles and their volume above the table', async () => {
		await show([candle(0, true), candle(1, false), candle(2, true)]);
		const figure = () => document.querySelector('figure.au-candles');
		await expect
			.poll(() => figure()?.querySelectorAll('rect.candle').length)
			.toBe(3);
		expect(figure()!.querySelector('.chart-title')?.textContent).toBe(
			'Candles'
		);
		expect(figure()!.querySelectorAll('rect.volume')).toHaveLength(3);
		expect(figure()!.querySelectorAll('rect.candle.up')).toHaveLength(2);
		expect(figure()!.querySelectorAll('rect.candle.down')).toHaveLength(1);
		// The price axis on round numbers, written as round numbers.
		const ticks = [...figure()!.querySelectorAll('.tick')].map((t) =>
			Number(t.textContent.replace(/,/g, ''))
		);
		expect(ticks.length).toBeGreaterThan(2);
		for (const v of ticks) expect(v % 10).toBe(0);
		// A gridline across the plot at each price tick, and the line under the volume, drawn in a colour.
		const lines = [...figure()!.querySelectorAll('line.gridline, line.grid')];
		expect(lines).toHaveLength(ticks.length + 1);
		// A colour token that doesn't exist leaves the stroke as none.
		for (const l of lines) expect(getComputedStyle(l).stroke).not.toBe('none');
		// The table is still there under the chart.
		expect(table().querySelectorAll('tbody tr')).toHaveLength(3);
	});

	it('hovered, shows the candle under the pointer: its prices and volume, its price column’s format', async () => {
		await show(
			[candle(0, true), candle(1, false), candle(2, true)],
			hintsOf(
				JSON.stringify({
					close: { format: 'money', currency: 'EUR' }
				})
			)
		);
		const plot = () => document.querySelector('figure.au-candles .chart-plot')!;
		await expect.poll(() => plot().querySelector('rect.candle')).toBeTruthy();
		// The middle of the plot is the middle candle.
		pointer(plot(), 'pointermove', 'mouse');
		const tipText = () =>
			document.querySelector('figure.au-candles .au-chart-tip')?.textContent;
		// Every price as the close column is formatted.
		await expect.poll(tipText).toContain('Open: €65,424.00');
		expect(tipText()).toContain('Close: €65,388.00');
		expect(tipText()).toContain('Volume: 1.1K');
		pointer(plot(), 'pointerleave', 'mouse');
		await expect.poll(tipText).toBeUndefined();
	});

	it('is not drawn for a table that is not OHLC', async () => {
		await show([
			{ a: 1, b: 2 },
			{ a: 3, b: 4 }
		]);
		expect(document.querySelector('figure.au-candles')).toBeNull();
	});
});
