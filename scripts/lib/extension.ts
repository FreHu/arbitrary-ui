import { join } from 'node:path';
import {
	chromium,
	type BrowserContext,
	type Page,
	type Worker
} from 'playwright';

export const EXT_DIR = join(
	import.meta.dirname,
	'..',
	'..',
	'apps',
	'chrome',
	'build',
	'extension'
);

export const serviceWorker = async (ctx: BrowserContext) =>
	ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));

interface LaunchOptions {
	channel?: string;
	headless?: boolean;
	/** `false`: the same browser without it, for a probe's control run. */
	extension?: boolean;
}

/** How every probe launches its browser: with build/extension loaded unless told not to. */
export const launchOptions = (o: LaunchOptions = {}) => ({
	channel: o.channel ?? 'chromium',
	headless: o.headless,
	args:
		o.extension === false
			? []
			: [
					`--disable-extensions-except=${EXT_DIR}`,
					`--load-extension=${EXT_DIR}`
				]
});

/** A browser with build/extension loaded, its service worker and the extension's id. */
export async function launchExtension(
	o: Omit<LaunchOptions, 'extension'> = {}
) {
	const ctx = await chromium.launchPersistentContext('', launchOptions(o));
	const worker = await serviceWorker(ctx);
	return { ctx, worker, extId: new URL(worker.url()).host };
}

/**
 * The side panel, opened as a page that watches the active tab (`sidepanel.html?tab=<id>`):
 * Playwright can't open the browser's own side panel.
 */
export async function openSidePanel(
	ctx: BrowserContext,
	worker: Worker,
	o: { width?: number; height?: number } = {}
): Promise<Page> {
	const tabId = await activeTabId(worker);
	const panel = await ctx.newPage();
	if (o.width && o.height)
		await panel.setViewportSize({ width: o.width, height: o.height });
	await panel.goto(
		`chrome-extension://${new URL(worker.url()).host}/sidepanel.html?tab=${tabId}`
	);
	return panel;
}

/** Matching tabs by URL would need the `tabs` permission; the site is the active tab. */
export async function activeTabId(worker: Worker): Promise<number> {
	const id = await worker.evaluate(
		async () =>
			(await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]
				?.id
	);
	if (id === undefined) throw new Error('No active tab');
	return id;
}
