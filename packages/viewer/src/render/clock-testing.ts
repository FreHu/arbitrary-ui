// Moves a stopped clock in rendering specs: a pause the code makes takes no real time, and what comes
// before and after it is the test's to say, not the machine's.
import { expect, onTestFinished, vi } from 'vitest';

/** Stops the clock for the rest of the test. Animation frames, workers and the pointer go on. */
export function stopClock() {
	const at = performance.now();
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
	const from = Date.now();
	// It goes on from where it is. Faked, it would start again at 0, before what earlier tests did.
	const now = vi
		.spyOn(performance, 'now')
		.mockImplementation(() => at + Date.now() - from);
	onTestFinished(() => {
		now.mockRestore();
		vi.useRealTimers();
	});
}

/** Lets `ms` pass on the stopped clock, with all that is due in it. */
export const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Polls `read` as `expect.poll` does, the stopped clock going on 20 ms before each look. */
export const pollClock = <T>(read: () => T) =>
	expect.poll(
		async () => {
			await pass(20);
			return read();
		},
		{ interval: 1 }
	);

/** Lets the stopped clock go on until `work` is done. */
export async function finish<T>(work: Promise<T>): Promise<T> {
	let done = false;
	const end = () => void (done = true);
	work.then(end, end);
	for (let ms = 0; !done; ms += 10) {
		if (ms > 10_000) throw new Error('Not done after 10 s on the clock.');
		await pass(10);
	}
	return work;
}
