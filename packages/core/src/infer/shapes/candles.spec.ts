import { describe, expect, it } from 'vitest';
import { candlesOf } from './candles';
import type { Row } from '../shape';

const rows = (cells: Record<string, unknown>[]): Row[] =>
	cells.map((c, i) => ({ key: i, cells: c }));

describe('candlesOf', () => {
	it('reads named OHLC rows, with their time and base volume', () => {
		const c = candlesOf(
			rows([
				{
					openTime: 1794655769001,
					open: '65414.00',
					high: '67322.87',
					low: '62006.00',
					close: '65414.01',
					volume: '41700.90',
					quoteVolume: '2700528512.60'
				},
				{
					openTime: 1794742169001,
					open: 65414.01,
					high: 65500,
					low: 65000,
					close: 65200,
					volume: 1200,
					quoteVolume: 78000000
				}
			]),
			['openTime', 'open', 'high', 'low', 'close', 'volume', 'quoteVolume']
		);
		expect(c?.columns).toEqual({
			open: 'open',
			high: 'high',
			low: 'low',
			close: 'close',
			time: 'openTime',
			volume: 'volume'
		});
		expect(c?.candles[0]).toMatchObject({
			open: 65414,
			high: 67322.87,
			low: 62006,
			close: 65414.01,
			volume: 41700.9
		});
		expect(c?.candles[0].time).toBe(1794655769001);
		expect(c?.candles[1].close).toBe(65200);
	});

	it('prefers the plain open and close to their time fields, and quote volume is not volume', () => {
		const c = candlesOf(
			rows([
				{
					openTime: 1,
					openPrice: 10,
					highPrice: 12,
					lowPrice: 9,
					closePrice: 11,
					quoteVolume: 5000
				},
				{
					openTime: 2,
					openPrice: 11,
					highPrice: 13,
					lowPrice: 10,
					closePrice: 12,
					quoteVolume: 6000
				}
			]),
			[
				'openTime',
				'openPrice',
				'highPrice',
				'lowPrice',
				'closePrice',
				'quoteVolume'
			]
		);
		expect(c?.columns).toEqual({
			open: 'openPrice',
			high: 'highPrice',
			low: 'lowPrice',
			close: 'closePrice',
			time: 'openTime',
			volume: undefined
		});
		expect(c?.candles).toHaveLength(2);
	});

	it('needs all four prices, numbers, and at least two bars', () => {
		const base = {
			open: 1,
			high: 2,
			low: 0.5,
			close: 1.5
		};
		expect(
			candlesOf(rows([base]), ['open', 'high', 'low', 'close'])
		).toBeUndefined();
		expect(
			candlesOf(rows([base, { ...base, close: '—' }]), [
				'open',
				'high',
				'low',
				'close'
			])
		).toBeUndefined();
		expect(
			candlesOf(rows([base, { ...base }]), ['open', 'high', 'low'])
		).toBeUndefined();
		// Text a price is read from is a number as JSON writes one, nothing JavaScript also takes.
		for (const close of ['0x1F', ' 12 ', 'Infinity', '1e400'])
			expect(
				candlesOf(rows([base, { ...base, close }]), [
					'open',
					'high',
					'low',
					'close'
				])
			).toBeUndefined();
		// One broken row is skipped; the two good ones still make a chart.
		expect(
			candlesOf(rows([base, { ...base, close: null }, { ...base }]), [
				'open',
				'high',
				'low',
				'close'
			])?.candles
		).toHaveLength(2);
	});
});
