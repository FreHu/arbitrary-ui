/**
 * Checks that a loaded dev build picks up rebuilds, by writing build stamps into build/extension
 * as `npm run dev:extension` does:
 * - scripts changed: the old service worker is gone and the extension loads again (Chrome starts
 *   the new worker lazily, on its next event);
 * - panel changed: the panel page reloads and the extension keeps running.
 *
 * Run `npm run dev:extension` once (or let it keep running), then `node scripts/try-extension-reload.ts`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXT_DIR, launchExtension, serviceWorker } from './lib/extension.ts';

const stamp = join(EXT_DIR, 'dev-build.txt');
if (!existsSync(stamp))
	throw new Error(
		'No dev-build.txt: build with `npm run dev:extension` first.'
	);

const { ctx, worker, extId } = await launchExtension({
	// Playwright's own Chromium doesn't bring back a command-line extension after it reloads;
	// Edge does, like Chrome with Load unpacked. CHANNEL=chromium to compare.
	channel: process.env.CHANNEL ?? 'msedge',
	headless: !process.env.HEADED
});

// Let the first poll read the current stamp before changing it: a new scripts hash, as when
// a content script changed.
await new Promise((r) => setTimeout(r, 1000));
writeFileSync(
	stamp,
	JSON.stringify({ built: Date.now(), scripts: String(Date.now()) })
);
await new Promise((r) => setTimeout(r, 4000));

const oldGone = await worker.evaluate(() => false).catch(() => true);
const panel = await ctx.newPage();
let loads = false;
for (let i = 0; i < 15 && !loads; i++) {
	loads = await panel
		.goto(`chrome-extension://${extId}/sidepanel.html`)
		.then(() => panel.waitForSelector('#app > *', { timeout: 2000 }))
		.then(() => true)
		.catch(() => false);
	if (!loads) await new Promise((r) => setTimeout(r, 1000));
}
console.log(
	`scripts changed → old worker gone: ${oldGone}; extension loads again: ${loads}`
);

// A panel-only change, same scripts hash: the panel page reloads, the extension doesn't.
const worker2 = await serviceWorker(ctx);
const scripts = JSON.parse(readFileSync(stamp, 'utf8')).scripts;
await panel.evaluate(
	() => ((window as unknown as { marker: number }).marker = 1)
);
await new Promise((r) => setTimeout(r, 1000));
writeFileSync(stamp, JSON.stringify({ built: Date.now(), scripts }));
await new Promise((r) => setTimeout(r, 4000));
const pageReloaded = await panel.evaluate(
	() => !(window as unknown as { marker?: number }).marker
);
const workerKept = await worker2.evaluate(() => true).catch(() => false);
console.log(
	`panel changed → page reloaded: ${pageReloaded}; extension kept: ${workerKept}`
);

console.log(oldGone && loads && pageReloaded && workerKept ? 'OK' : 'FAILED');
await ctx.close();
