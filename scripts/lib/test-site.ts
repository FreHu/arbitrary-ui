/**
 * Serves the made-up shop in apps/chrome/test-site/ at a fake origin, inside a Playwright browser
 * context: no server, and nothing reaches the network. Its orders come from the app's examples,
 * so the extension shows the same data the other hosts' screenshots do.
 */
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { BrowserContext } from 'playwright';

const root = join(import.meta.dirname, '..', '..');
const SITE_DIR = join(root, 'apps', 'chrome', 'test-site');

/** Names the origin the site answers at; grant it to the extension with `launchExtension({ sites })`. */
export const TEST_SITE = 'https://orbit-shop.test';

/** Maps the site's API paths to the files that answer them, beyond those in test-site/api/. */
const API: Record<string, string> = {
	'/api/orders': join(
		root,
		'packages',
		'examples',
		'src',
		'tables',
		'orders.json'
	)
};

/** Answers every request to `origin` in `ctx` from the site's files; anything else is a 404. */
export async function serveTestSite(
	ctx: BrowserContext,
	origin = TEST_SITE
): Promise<void> {
	await ctx.route(`${origin}/**`, (route) => {
		const path = new URL(route.request().url()).pathname;
		// An API path answers from test-site/api/<name>.json, as a server leaves out the extension.
		let own = path === '/' ? 'index.html' : path.slice(1);
		if (path.startsWith('/api/')) own += '.json';
		const file = API[path] ?? resolve(SITE_DIR, own);
		const inside = API[path] !== undefined || file.startsWith(SITE_DIR + sep);
		if (!inside || !existsSync(file)) return route.fulfill({ status: 404 });
		return route.fulfill({ path: file });
	});
}
