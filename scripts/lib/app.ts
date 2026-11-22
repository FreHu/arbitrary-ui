import { chromium, type Browser, type CDPSession, type Page } from 'playwright';

/** Points to the app on the running dev server. */
export const APP_URL = process.env.URL ?? 'http://localhost:5317/app';

/** Sizes the window a desktop reader has. */
const DESKTOP = { width: 1400, height: 900 };

/** Runs `run` with a launched Chromium, and closes it when `run` ends, thrown or not. */
export async function withBrowser<T>(
	run: (browser: Browser) => Promise<T>
): Promise<T> {
	const browser = await chromium.launch();
	try {
		return await run(browser);
	} finally {
		await browser.close();
	}
}

type PageOptions = NonNullable<Parameters<Browser['newPage']>[0]> & {
	/** Names what to load instead of the app. */
	url?: string;
	/** Runs after the page exists and before it loads: for routes and init scripts. */
	beforeLoad?: (page: Page) => Promise<unknown>;
};

/**
 * Opens a new page, desktop-sized unless `viewport` says otherwise, and loads the app in it.
 * Other options go to `browser.newPage` (`colorScheme`, `acceptDownloads`…).
 */
export async function newAppPage(
	browser: Browser,
	{
		url = APP_URL,
		beforeLoad,
		viewport = DESKTOP,
		...options
	}: PageOptions = {}
): Promise<Page> {
	const page = await browser.newPage({ ...options, viewport });
	await beforeLoad?.(page);
	await page.goto(url);
	return page;
}

/**
 * Opens the app in a new page (see newAppPage), with a DevTools session for the heap, and its
 * long tasks recorded (see longTasks), once its heading shows.
 */
export async function openApp(
	browser: Browser,
	options: PageOptions = {}
): Promise<{ page: Page; cdp: CDPSession }> {
	const page = await newAppPage(browser, options);
	const cdp = await page.context().newCDPSession(page);
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	await trackLongTasks(page);
	return { page, cdp };
}

/**
 * Slows the page's main thread by `rate` (4 = a phone's 4× slower CPU), through its DevTools
 * session, or through one made for the page when given a Page. Returns the session.
 */
export async function throttleCpu(
	target: Page | CDPSession,
	rate: number
): Promise<CDPSession> {
	const cdp =
		'context' in target ? await target.context().newCDPSession(target) : target;
	await cdp.send('Emulation.setCPUThrottlingRate', { rate });
	return cdp;
}

/**
 * Opens the context menu of the column `key`'s first heading, as a right-click at its top left
 * corner would, but sent as an event so that where the menu lands on screen doesn't matter.
 * Returns false when no such heading is on screen within `timeout`.
 */
export async function openColumnMenu(
	page: Page,
	key: string,
	timeout = 2000
): Promise<boolean> {
	const th = page.locator(`th[data-key="${key}"]`).first();
	const box = await th.boundingBox({ timeout }).catch(() => null);
	if (!box) return false;
	await th.dispatchEvent('contextmenu', {
		bubbles: true,
		cancelable: true,
		clientX: box.x + 5,
		clientY: box.y + 5
	});
	return true;
}

/** Finds the sidebar's list of documents, once the app is up, opening the sidebar if it is closed. */
export async function documentsNav(page: Page) {
	const nav = page.getByRole('navigation', { name: 'Documents' });
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	if (!(await nav.isVisible()))
		await page.getByRole('button', { name: 'Documents' }).click();
	return nav;
}

/** Picks an example in the sidebar, by id or `{ label }`, opening the sidebar if it is closed. */
export async function loadExample(
	page: Page,
	example: string | { label: string }
) {
	const nav = await documentsNav(page);
	const item =
		typeof example === 'string'
			? nav.locator(`[data-tooltip="${example}.json"]`)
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

/** Lists the durations of the long tasks since `trackLongTasks`, or since the last `reset`. */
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

/** Measures the page's JS heap after a forced garbage collection, in MB to one decimal. */
export async function heapMb(cdp: CDPSession): Promise<number> {
	await cdp.send('HeapProfiler.collectGarbage');
	const { usedSize } = await cdp.send('Runtime.getHeapUsage');
	return Math.round(usedSize / 1e5) / 10;
}

/**
 * Waits until a table of `rows` rows, not one inside another's opened row, is on the page:
 * TableView marks `au:table` with its row count after each DOM update. Marks are buffered, so
 * one made before the wait started counts. Text such as "of 100,000" can be prose.
 */
export async function tableShown(page: Page, rows: number, timeout = 600_000) {
	await page.waitForFunction(
		(rows) =>
			performance.getEntriesByName('au:table').some((e) => {
				const d = (e as PerformanceMark).detail as
					{ rows: number; nested: boolean } | undefined;
				return d?.rows === rows && !d.nested;
			}),
		rows,
		{ timeout, polling: 100 }
	);
}
