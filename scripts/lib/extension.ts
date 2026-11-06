import { join } from 'node:path';
import { chromium, type BrowserContext, type Worker } from 'playwright';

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

/** A browser with build/extension loaded, its service worker and the extension's id. */
export async function launchExtension(
	o: { channel?: string; headless?: boolean } = {}
) {
	const ctx = await chromium.launchPersistentContext('', {
		channel: o.channel ?? 'chromium',
		headless: o.headless,
		args: [
			`--disable-extensions-except=${EXT_DIR}`,
			`--load-extension=${EXT_DIR}`
		]
	});
	const worker = await serviceWorker(ctx);
	return { ctx, worker, extId: new URL(worker.url()).host };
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
