import { describe, expect, it } from 'vitest';
import { followDisk } from './follow';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('followDisk', () => {
	it('checks again and again, never two at once, and not after it is stopped', async () => {
		let running = 0;
		let most = 0;
		let calls = 0;
		const stop = followDisk(async () => {
			calls++;
			most = Math.max(most, ++running);
			await sleep(5);
			running--;
		}, 20);
		await expect.poll(() => calls, { timeout: 2000 }).toBeGreaterThanOrEqual(4);
		stop();
		const after = calls;
		await sleep(100);
		expect(calls).toBe(after);
		expect(most).toBe(1);
	});

	it('spaces the checks out to twice a slow one’s time', async () => {
		const at: number[] = [];
		const stop = followDisk(async () => {
			at.push(performance.now());
			await sleep(80);
		}, 20);
		await expect
			.poll(() => at.length, { timeout: 3000 })
			.toBeGreaterThanOrEqual(3);
		stop();
		// 80 ms of check and its paint, then at least twice that before the next starts.
		for (let i = 1; i < at.length; i++)
			expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(160);
	});
});
