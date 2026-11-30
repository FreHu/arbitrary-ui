/**
 * What a scene of `npm run screenshots` is, and the helpers scenes share: a VS Code of its own,
 * dark, with the examples copied in (the UI tests' harness), and a still taken of it.
 */
import type { BrowserContext, Locator, Page, Worker } from 'playwright';
import {
	withVSCode,
	type Options
} from '../../apps/vscode/ui-tests/harness.ts';
import {
	activeTabId,
	launchExtension,
	openSidePanel
} from '../lib/extension.ts';
import { serveTestSite, TEST_SITE } from '../lib/test-site.ts';
import { annotate, clearAnnotations } from './lib/annotate.mjs';

/** Describes one still of a GIF: the picture and how long it shows. */
export interface Frame {
	png: Buffer;
	holdMs: number;
	/** Crossfades into the next frame over this long; a hard cut without it. */
	fadeMs?: number;
}

export interface Scene {
	/** Names where it is published, from the repository's root: `apps/vscode/media/open-preview.gif`. */
	output: string;
	/** Records it in a window of its own: one PNG, or the frames of a GIF. */
	record(): Promise<Buffer | Frame[]>;
}

/** Describes one callout of the annotation library: what it points at and what it says. */
export type Callout = Parameters<typeof annotate>[1][number];

/** Runs `body` in a VS Code of its own (the UI tests' `withVSCode`) and gives back what it returns. */
export async function inVSCode<T>(
	name: string,
	opts: Options,
	body: (page: Page) => Promise<T>
): Promise<T> {
	let result: T | undefined;
	await withVSCode(`screenshots-${name}`, opts, async ({ page }) => {
		result = await body(page);
	});
	return result as T;
}

/** Screenshots the window with `callouts` drawn over it, then takes them off again. */
export async function still(page: Page, callouts: Callout[] = []) {
	if (callouts.length) await annotate(page, callouts);
	const png = await page.screenshot();
	if (callouts.length) await clearAnnotations(page);
	return png;
}

const STORE_WIDTH = 1280;
const STORE_HEIGHT = 800;
const PANEL_WIDTH = 480;

/** Holds what a Chrome scene works with: the made-up site's tab and the side panel beside it. */
export interface SiteAndPanel {
	worker: Worker;
	site: Page;
	panel: Page;
	/** Names the site's tab, taken while it was the active one, before the panel opened. */
	tabId: number;
}

/**
 * Opens `path` of the made-up site beside the dark side panel, runs `body`, and sets the two stills
 * it returns side by side in one picture the size the Web Store takes. Playwright can't open
 * Chrome's own side panel, so the panel's page is screenshotted on its own.
 */
export async function siteBesidePanel(
	path: string,
	ready: (site: Page) => Promise<unknown>,
	body: (opened: SiteAndPanel) => Promise<{ site: Buffer; panel: Buffer }>
) {
	const { ctx, worker } = await launchExtension({ sites: [TEST_SITE] });
	try {
		await serveTestSite(ctx);
		const site = await ctx.newPage();
		await site.setViewportSize({
			width: STORE_WIDTH - PANEL_WIDTH,
			height: STORE_HEIGHT
		});
		await site.goto(`${TEST_SITE}${path}`);
		await ready(site);
		const tabId = await activeTabId(worker);
		const panel = await openSidePanel(ctx, worker, {
			width: PANEL_WIDTH,
			height: STORE_HEIGHT,
			asInstalled: true
		});
		await panel.emulateMedia({ colorScheme: 'dark' });
		const stills = await body({ worker, site, panel, tabId });
		return await sideBySide(ctx, stills.site, stills.panel);
	} finally {
		await ctx.close();
	}
}

/** Sets two screenshots side by side in one store-sized picture. */
async function sideBySide(ctx: BrowserContext, left: Buffer, right: Buffer) {
	const both = await ctx.newPage();
	await both.setViewportSize({ width: STORE_WIDTH, height: STORE_HEIGHT });
	const img = (png: Buffer) =>
		`<img src="data:image/png;base64,${png.toString('base64')}">`;
	await both.setContent(
		`<body style="margin:0;display:flex">${img(left)}${img(right)}</body>`
	);
	return await both.screenshot();
}

/**
 * Waits for the panel to show `shown`. What loaded before the panel opened is listed as missed,
 * unless the page was quicker to register: the panel's reload button then reads it again.
 */
export async function afterCapture(panel: Page, shown: Locator) {
	const reload = panel.getByRole('button', { name: 'Reload to capture' });
	await reload.or(shown).first().waitFor({ timeout: 15_000 });
	if (await reload.isVisible()) await reload.click();
	await shown.waitFor({ timeout: 15_000 });
}
