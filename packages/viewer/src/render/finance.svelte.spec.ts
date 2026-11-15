import { describe, expect, it } from 'vitest';
import { show, table } from './table-testing';

describe('a trading table', () => {
	it('keeps a price’s digits, and signs and tones a change', async () => {
		await show([
			{
				symbol: 'SHIBUSDT',
				lastPrice: '0.00001234',
				priceChangePercent: '-2.726'
			},
			{
				symbol: 'BTCUSDT',
				lastPrice: '65414.00000000',
				priceChangePercent: '1.892'
			}
		]);
		const rows = [...table().querySelectorAll('tbody tr')];
		const cell = (row: number, column: number) =>
			rows[row].children[column] as HTMLElement;
		expect(cell(0, 1).textContent?.trim()).toBe('0.00001234');
		expect(cell(1, 1).textContent?.trim()).toBe('65,414.00');
		expect(cell(0, 2).textContent?.trim()).toBe('-2.73%');
		expect(cell(0, 2).querySelector('.bad-value')).toBeTruthy();
		expect(cell(1, 2).textContent?.trim()).toBe('+1.89%');
		expect(cell(1, 2).querySelector('.good-value')).toBeTruthy();
	});
});
