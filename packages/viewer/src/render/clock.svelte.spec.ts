import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { show, table } from './table-testing';

const NOW = Date.UTC(2026, 9, 30, 12);
const rows = [
	{ id: 1, createdAt: new Date(NOW - 30 * 60_000).toISOString() },
	{ id: 2, createdAt: new Date(NOW - 2 * 3_600_000).toISOString() }
];
const cell = () => table().querySelector('tbody tr .au-td:nth-child(2)')!;

describe('the clock for relative dates', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		vi.setSystemTime(NOW);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('moves "30 minutes ago" on as minutes pass', async () => {
		await show(
			rows,
			{},
			{
				locale: 'en-US',
				timeZone: 'UTC',
				dates: 'relative'
			}
		);
		expect(cell().textContent?.trim()).toBe('30 minutes ago');
		expect(vi.getTimerCount()).toBe(1);
		vi.advanceTimersByTime(5 * 60_000);
		await expect.poll(() => cell().textContent?.trim()).toBe('35 minutes ago');
	});

	it('does not run when no date shows relative', async () => {
		await show(
			rows,
			{},
			{
				locale: 'en-US',
				timeZone: 'UTC',
				dates: 'absolute'
			}
		);
		expect(cell().textContent).not.toContain('ago');
		expect(vi.getTimerCount()).toBe(0);
	});

	it('runs for one column whose option asks for relative dates', async () => {
		await show(
			rows,
			{ createdAt: { dateFormat: 'relative' } },
			{
				locale: 'en-US',
				timeZone: 'UTC',
				dates: 'absolute'
			}
		);
		expect(cell().textContent?.trim()).toBe('30 minutes ago');
		expect(vi.getTimerCount()).toBe(1);
	});
});
