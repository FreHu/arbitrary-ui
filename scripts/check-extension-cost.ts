/**
 * What the extension costs a page that no panel watches: a page fetches a ~2.5 MB JSON response
 * 100 times (a changing URL, so nothing merges) and parses each, CPU throttled 4x. Compares
 * Chromium without the extension, with it and no panel, and with a side panel watching the tab:
 * median time per request (fetch and json()), and the tab's JS heap after a forced GC.
 *
 * Run `npm run build:extension` first, then `node scripts/check-extension-cost.ts`.
 */
import { chromium, type BrowserContext, type Page } from 'playwright';
import { activeTabId, EXT_DIR, serviceWorker } from './lib/extension.ts';

const SITE = 'https://cost.test';
const RUNS = 100;
const body = JSON.stringify({
	items: Array.from({ length: 40_000 }, (_, i) => ({
		id: i,
		name: `item ${i}`,
		price: (i * 37) % 1000,
		tags: ['a', 'b', 'c'].slice(0, i % 4)
	}))
});

async function launch(extension: boolean) {
	const ctx = await chromium.launchPersistentContext('', {
		channel: 'chromium',
		args: extension
			? [
					`--disable-extensions-except=${EXT_DIR}`,
					`--load-extension=${EXT_DIR}`
				]
			: []
	});
	await ctx.route(`${SITE}/**`, (route) =>
		new URL(route.request().url()).pathname === '/data'
			? route.fulfill({ contentType: 'application/json', body })
			: route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
	);
	return ctx;
}

/** Median ms per fetch-and-parse, and heap MB after GC. */
async function measure(ctx: BrowserContext, site: Page) {
	const cdp = await ctx.newCDPSession(site);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
	const times = await site.evaluate(async (runs) => {
		const out: number[] = [];
		for (let i = 0; i < runs; i++) {
			const t = performance.now();
			await (await fetch(`/data?i=${i}`)).json();
			out.push(performance.now() - t);
		}
		return out;
	}, RUNS);
	// Let the last copies arrive before weighing the heap.
	await site.waitForTimeout(1000);
	await cdp.send('HeapProfiler.collectGarbage');
	const { usedSize } = await cdp.send('Runtime.getHeapUsage');
	const sorted = times.sort((a, b) => a - b);
	return {
		medianMs: Math.round(sorted[sorted.length >> 1]),
		heapMB: Math.round(usedSize / 1e5) / 10
	};
}

const results: Record<string, unknown> = {};
for (const mode of [
	'no extension',
	'extension, no panel',
	'extension, panel watching'
]) {
	const ctx = await launch(mode !== 'no extension');
	const site = await ctx.newPage();
	await site.goto(`${SITE}/`);
	if (mode === 'extension, panel watching') {
		const worker = await serviceWorker(ctx);
		const tabId = await activeTabId(worker);
		const panel = await ctx.newPage();
		await panel.goto(
			`chrome-extension://${new URL(worker.url()).host}/sidepanel.html?tab=${tabId}`
		);
		await panel.waitForSelector('#app > *');
		await site.bringToFront();
	}
	results[mode] = await measure(ctx, site);
	await ctx.close();
}
console.log(`${(body.length / 1e6).toFixed(1)} MB × ${RUNS}, CPU 4x`);
console.table(results);
