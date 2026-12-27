// A browser that stops the page to ask the reader something (Safari's Paste bubble, the print dialog,
// "Leave site?") is no freeze: the page tells the recorder's worker before each. What the worker does with
// that is in freeze.worker.spec.ts, on a clock that takes no time.
import { beforeAll, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { startFreezeRecorder } from '#web/debug/freeze.ts';
import { takeReport } from '#web/debug/freeze-store.ts';
import { readPasted } from './paste';

/** Sets the silence that counts as a freeze here (ms): half the app's, yet more than a busy machine makes. */
const STALL_MS = 1500;

/** Sees what the page tells the worker, which still gets it. */
const posted = vi.spyOn(Worker.prototype, 'postMessage');
const told = (type: string) =>
	posted.mock.calls.filter(([m]) => (m as { type: string }).type === type)
		.length;

beforeAll(async () => {
	startFreezeRecorder(STALL_MS);
	// The worker loads meanwhile.
	await new Promise((done) => setTimeout(done, 1000));
	await takeReport();
});
beforeEach(() => void posted.mockClear());

it.each(['beforeprint', 'beforeunload'])(
	'tells the recorder that the browser asks the reader something on %s',
	(event) => {
		dispatchEvent(new Event(event, { cancelable: true }));
		expect(told('asking')).toBe(1);
	}
);

it('tells the recorder so before a Paste reads the clipboard', async () => {
	let before = 0;
	const read = vi
		.spyOn(navigator.clipboard, 'readText')
		.mockImplementation(() => {
			before = told('asking');
			return Promise.resolve('Ostrava');
		});
	onTestFinished(() => read.mockRestore());
	expect(await readPasted()).toBe('Ostrava');
	expect(before).toBe(1);
});

it('records a page that stops by itself, after a question too', async () => {
	// The page answers again after the questions above.
	await expect.poll(() => told('beat')).toBeGreaterThan(0);
	const until = Date.now() + STALL_MS + 800;
	while (Date.now() < until);
	await expect.poll(takeReport).toBeDefined();
}, 10_000);
