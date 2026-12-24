// A browser that stops the page to ask the reader something (Safari's Paste bubble, the print dialog,
// "Leave site?") is no freeze. Stood in for by holding the main thread, which is what those do: no
// automated browser shows the bubble or waits on the dialogs.
import { beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { startFreezeRecorder } from '#web/debug/freeze.ts';
import { takeReport } from '#web/debug/freeze-store.ts';
import { readPasted } from './paste';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Holds the page's only thread for longer than the recorder takes to call it a freeze. */
function stopPage() {
	const until = Date.now() + 4000;
	while (Date.now() < until);
}

/** Lets the page beat again, and the recorder save what it saw. */
const reported = async () => {
	await wait(1000);
	return takeReport();
};

beforeAll(async () => {
	startFreezeRecorder();
	await wait(1000);
	await takeReport();
});

it.each([
	[
		'the Paste bubble',
		async () => {
			vi.spyOn(navigator.clipboard, 'readText').mockImplementation(async () => {
				stopPage();
				return 'Ostrava';
			});
			onTestFinished(() => void vi.restoreAllMocks());
			expect(await readPasted()).toBe('Ostrava');
		}
	],
	...['beforeprint', 'beforeunload'].map(
		(name) =>
			[
				name,
				async () => {
					dispatchEvent(new Event(name, { cancelable: true }));
					stopPage();
				}
			] as const
	)
])(
	'records no freeze while %s waits for the reader',
	async (_, ask) => {
		await ask();
		expect(await reported()).toBeUndefined();
	},
	10_000
);

it('records a page that stops by itself, after a question too', async () => {
	stopPage();
	expect(await reported()).toBeDefined();
}, 10_000);
