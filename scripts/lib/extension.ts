import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
	/**
	 * Sites the extension reads from a page's first response, as a person grants them with
	 * "Always on": `https://shop.test`. Playwright can't answer the browser's own question, so a
	 * copy of the build is loaded with them written into its manifest.
	 */
	sites?: string[];
}

/** The build as it is, or a copy whose manifest has `sites` granted from the start. */
function extensionDir(sites: string[] = []): string {
	if (!sites.length) return EXT_DIR;
	const dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-extension-'));
	cpSync(EXT_DIR, dir, { recursive: true });
	const file = join(dir, 'manifest.json');
	const manifest = JSON.parse(readFileSync(file, 'utf8'));
	manifest.host_permissions = sites.map((s) => `${s}/*`);
	writeFileSync(file, JSON.stringify(manifest, null, '\t'));
	return dir;
}

/** How every probe launches its browser: with build/extension loaded unless told not to. */
export function launchOptions(o: LaunchOptions = {}) {
	const dir = o.extension === false ? undefined : extensionDir(o.sites);
	return {
		channel: o.channel ?? 'chromium',
		headless: o.headless,
		args: dir
			? [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`]
			: []
	};
}

/** Waits until the worker has registered the page scripts for the sites granted. */
export async function pageScriptsRegistered(worker: Worker) {
	for (let i = 0; i < 50; i++) {
		const n = await worker.evaluate(
			async () => (await chrome.scripting.getRegisteredContentScripts()).length
		);
		if (n) return;
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error('The extension registered no page scripts');
}

/** A browser with build/extension loaded, its service worker and the extension's id. */
export async function launchExtension(
	o: Omit<LaunchOptions, 'extension'> = {}
) {
	const ctx = await chromium.launchPersistentContext('', launchOptions(o));
	const worker = await serviceWorker(ctx);
	if (o.sites?.length) await pageScriptsRegistered(worker);
	return {
		ctx,
		worker,
		extId: new URL(worker.url()).host
	};
}

/**
 * A browser with the DevTools-only build loaded (`npm run build:extension:devtools`). It has no
 * worker to ask for its id, so the browser's own list of extensions is read.
 */
export async function launchDevtoolsOnly() {
	const dir = `${EXT_DIR}-devtools`;
	const ctx = await chromium.launchPersistentContext('', {
		channel: 'chromium',
		args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`]
	});
	const list = await ctx.newPage();
	await list.goto('chrome://extensions');
	const extId = await list.evaluate(async () => {
		type Listed = { id: string; name: string };
		const privateApi = (
			globalThis as unknown as {
				chrome: {
					developerPrivate: { getExtensionsInfo(): Promise<Listed[]> };
				};
			}
		).chrome.developerPrivate;
		const all = await privateApi.getExtensionsInfo();
		return all.find((e) => e.name.startsWith('Arbitrary UI'))?.id;
	});
	await list.close();
	if (!extId) throw new Error('The DevTools-only build did not load');
	return { ctx, extId };
}

/**
 * The side panel, opened as a page that watches the active tab (`sidepanel.html?tab=<id>`):
 * Playwright can't open the browser's own side panel, nor click the toolbar button that lends
 * the extension a tab, so the tab's site has to be granted (`sites`).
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
