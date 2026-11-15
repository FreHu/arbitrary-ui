import { describe, expect, it } from 'vitest';
import { show, table } from './table-testing';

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
		expect(figure()!.querySelector('g title')?.textContent).toContain(
			'O 65,414.00'
		);
		// The table is still there under the chart.
		expect(table().querySelectorAll('tbody tr')).toHaveLength(3);
	});

	it('is not drawn for a table that is not OHLC', async () => {
		await show([
			{ a: 1, b: 2 },
			{ a: 3, b: 4 }
		]);
		expect(document.querySelector('figure.au-candles')).toBeNull();
	});
});
