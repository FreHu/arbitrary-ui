// A browser that stops the page to ask the reader something (Safari's Paste bubble, the print dialog,
// "Leave site?") is no freeze. Stood in for by holding the main thread, which is what those do: no
// automated browser shows the bubble or waits on the dialogs.
import { beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { startFreezeRecorder } from '#web/debug/freeze.ts';
import { takeReport } from '#web/debug/freeze-store.ts';
import { readPasted } from './paste';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Sets the silence that counts as a freeze here (ms): half the app's, yet more than a busy machine makes. */
const STALL_MS = 1500;

/** Holds the page's only thread for longer than the recorder takes to call it a freeze. */
function stopPage() {
	const until = Date.now() + STALL_MS + 800;
	while (Date.now() < until);
}

/** Lets the page beat again, and the recorder save what it saw. */
const reported = async () => {
	await wait(1000);
	return takeReport();
};

beforeAll(async () => {
	startFreezeRecorder(STALL_MS);
	await wait(1000);
	await takeReport();
});

/** Holds the page for the print dialog or "Leave site?", as the event before each says. */
const dialog = (event: string) => () => {
	dispatchEvent(new Event(event, { cancelable: true }));
	stopPage();
	return Promise.resolve();
};

/** Holds the page inside a Paste, as Safari's bubble does. */
async function pasteBubble() {
	vi.spyOn(navigator.clipboard, 'readText').mockImplementation(async () => {
		stopPage();
		return 'Ostrava';
	});
	onTestFinished(() => void vi.restoreAllMocks());
	expect(await readPasted()).toBe('Ostrava');
}

it.each([
	{ asks: 'the Paste bubble', wait: pasteBubble },
	{ asks: 'the print dialog', wait: dialog('beforeprint') },
	{ asks: '"Leave site?"', wait: dialog('beforeunload') }
])(
	'records no freeze while $asks waits for the reader',
	async ({ wait: ask }) => {
		await ask();
		expect(await reported()).toBeUndefined();
	},
	10_000
);

it('records a page that stops by itself, after a question too', async () => {
	stopPage();
	expect(await reported()).toBeDefined();
}, 10_000);
