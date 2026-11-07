import type { CDPSession, Page } from 'playwright';

/** The running dev server. */
export const APP_URL = process.env.URL ?? 'http://localhost:5317';

/** Picks an example in the sidebar, by id or `{ label }`, opening the sidebar if it is closed. */
export async function loadExample(
	page: Page,
	example: string | { label: string }
) {
	const nav = page.getByRole('navigation', { name: 'Documents' });
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	if (!(await nav.isVisible()))
		await page.getByRole('button', { name: 'Documents' }).click();
	const item =
		typeof example === 'string'
			? nav.getByTitle(`${example}.json`, { exact: true })
			: nav.getByRole('button', { name: example.label, exact: true });
	// Only the current example's category starts open.
	const closed = nav.locator('button[aria-expanded="false"]');
	while (!(await item.count()) && (await closed.count()))
		await closed.first().click();
	await item.click();
}

/** Waits until what has changed is on screen: the frame after the next one has started. */
export const painted = (page: Page) =>
	page.evaluate(
		() =>
			new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
	);

type LongTasks = { longTasks: number[] };

/** Starts recording the page's long tasks (main-thread work over 50 ms) for `longTasks`. */
export async function trackLongTasks(page: Page) {
	await page.evaluate(() => {
		const w = window as unknown as LongTasks;
		w.longTasks = [];
		new PerformanceObserver((l) =>
			l.getEntries().forEach((e) => w.longTasks.push(e.duration))
		).observe({ type: 'longtask', buffered: false });
	});
}

/** The durations of the long tasks since `trackLongTasks`, or since the last `reset`. */
export async function longTasks(
	page: Page,
	{ reset = false } = {}
): Promise<number[]> {
	return page.evaluate((reset) => {
		const w = window as unknown as LongTasks;
		const out = w.longTasks;
		if (reset) w.longTasks = [];
		return out;
	}, reset);
}

/** The page's JS heap after a forced garbage collection, in MB to one decimal. */
export async function heapMb(cdp: CDPSession): Promise<number> {
	await cdp.send('HeapProfiler.collectGarbage');
	const { usedSize } = await cdp.send('Runtime.getHeapUsage');
	return Math.round(usedSize / 1e5) / 10;
}
