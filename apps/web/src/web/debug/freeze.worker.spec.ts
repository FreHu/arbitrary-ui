// Runs the freeze recorder's worker against a stand-in clock and store. The worker may load late on a
// busy machine, while the page is already stopped and its messages haven't arrived.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Report } from './freeze-store';

const saved: Report[] = [];
vi.mock('./freeze-store', () => ({
	saveReport: async (r: Report) => void saved.push(r),
	reportText: () => ''
}));

let post: (data: unknown) => void;

beforeEach(async () => {
	vi.useFakeTimers();
	vi.resetModules();
	saved.length = 0;
	const worker: { onmessage?: (e: { data: unknown }) => void } = {};
	vi.stubGlobal('self', worker);
	vi.stubGlobal('fetch', async () => new Response());
	await import('./freeze.worker');
	post = (data) => worker.onmessage!({ data });
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const beat = () =>
	post({ type: 'beat', beat: {}, visible: true, url: 'https://ui.test/app' });

it('records nothing before the page’s first beat, as there is no silence to measure', async () => {
	await vi.advanceTimersByTimeAsync(10_000);
	expect(saved).toEqual([]);
});

it('records a page that falls silent after a beat', async () => {
	beat();
	await vi.advanceTimersByTimeAsync(4000);
	expect(saved).toHaveLength(1);
});

it('records nothing while the browser asks the reader something, and a silence after their answer', async () => {
	beat();
	post({ type: 'asking' });
	await vi.advanceTimersByTimeAsync(60_000);
	expect(saved).toEqual([]);
	beat();
	expect(saved).toEqual([]);
	await vi.advanceTimersByTimeAsync(4000);
	expect(saved).toHaveLength(1);
});
