/**
 * Opens the extension's DevTools panel page as a tab, with chrome.devtools simulated: Playwright
 * can't open DevTools itself. Checks the panel lists the network log's JSON (not an image), takes
 * an entry once when it comes both from the log and as finished, counts a repeat, reads a
 * base64 body, renders the newest list, and starts afresh on navigation.
 * Screenshot: .scratch/claude/devtools-panel.png
 *
 * Run `npm run build:extension` first, then `node scripts/try-devtools-panel.ts`.
 * `--devtools-only` checks the DevTools-only build instead (`npm run build:extension:devtools`).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchDevtoolsOnly, launchExtension } from './lib/extension.ts';

const root = join(import.meta.dirname, '..');
const { ctx, extId } = process.argv.includes('--devtools-only')
	? await launchDevtoolsOnly()
	: await launchExtension();

// Runs in the panel before its scripts: a network log, and hooks to drive it from here.
await ctx.addInitScript(() => {
	if (!location.href.endsWith('/panel.html')) return;
	type Entry = {
		startedDateTime: string;
		request: { method: string; url: string };
		response: { status: number; content: { mimeType: string } };
		body: string;
		encoding?: string;
	};
	const listeners: Record<string, ((x: unknown) => void)[]> = {
		finished: [],
		navigated: []
	};
	const asRequest = (e: Entry) => ({
		...e,
		getContent: (cb: (c: string, enc: string) => void) =>
			setTimeout(() => cb(e.body, e.encoding ?? ''), 0)
	});
	const orders = JSON.stringify({
		items: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, total: i * 10 }))
	});
	const log: Entry[] = [
		{
			startedDateTime: '2026-10-27T10:00:00.000Z',
			request: { method: 'GET', url: 'https://shop.test/api/orders' },
			response: { status: 200, content: { mimeType: 'application/json' } },
			body: orders
		},
		{
			startedDateTime: '2026-10-27T10:00:00.100Z',
			request: { method: 'GET', url: 'https://shop.test/logo.png' },
			response: { status: 200, content: { mimeType: 'image/png' } },
			body: 'iVBORw0KGgo=',
			encoding: 'base64'
		}
	];
	const w = window as unknown as Record<string, unknown>;
	w.__fire = (kind: 'finished' | 'navigated', x: unknown) =>
		listeners[kind].forEach((f) =>
			f(kind === 'finished' ? asRequest(x as Entry) : x)
		);
	const event = (kind: string) => ({
		addListener: (f: (x: unknown) => void) => listeners[kind].push(f),
		removeListener: () => {}
	});
	(chrome as unknown as Record<string, unknown>).devtools = {
		network: {
			getHAR: (cb: (har: unknown) => void) =>
				cb({ entries: log.map(asRequest) }),
			onRequestFinished: event('finished'),
			onNavigated: event('navigated')
		},
		inspectedWindow: {
			tabId: 1,
			eval: (_: string, cb: (r: string) => void) =>
				cb('https://shop.test/admin')
		},
		panels: { themeName: 'dark' }
	};
	w.__log = log;
});

const panel = await ctx.newPage();
await panel.setViewportSize({ width: 700, height: 800 });
await panel.goto(`chrome-extension://${extId}/panel.html`);
const list = () =>
	panel
		.locator('[aria-label="Captured responses"] button')
		.allInnerTexts()
		.then((ts) => ts.map((t) => t.replace(/\s+/g, ' ')));
await panel.waitForSelector('[aria-label="Captured responses"]');
console.log('from the log:', await list());

await panel.evaluate(() => {
	const w = window as unknown as Record<string, (...a: unknown[]) => void> & {
		__log: unknown[];
	};
	// The log's first entry again as finished: already listed.
	w.__fire('finished', w.__log[0]);
	// The same response requested again later: a repeat.
	w.__fire('finished', {
		...(w.__log[0] as object),
		startedDateTime: '2026-10-27T10:00:05.000Z'
	});
	// A body DevTools hands over as base64.
	w.__fire('finished', {
		startedDateTime: '2026-10-27T10:00:06.000Z',
		request: { method: 'POST', url: 'https://api.other.test/me' },
		response: { status: 200, content: { mimeType: 'application/json' } },
		body: btoa('{"name":"Frederik","role":"admin"}'),
		encoding: 'base64'
	});
});
await panel.waitForTimeout(300);
console.log('after requests:', await list());
const filter = panel.getByRole('searchbox', { name: 'Filter by URL' });
await filter.fill('post other');
console.log('filtered by "post other":', await list());
await filter.fill('nothing');
console.log(
	'filtered by "nothing":',
	await panel.locator('[aria-label="Captured responses"] li').innerText()
);
await filter.fill('');
await panel.locator('[aria-label="Captured responses"] button').last().click();
console.log('rows:', await panel.locator('.au-root tbody tr').count());
console.log(
	'theme:',
	await panel.evaluate(() => document.documentElement.dataset.theme)
);
mkdirSync(join(root, '.scratch', 'claude'), { recursive: true });
await panel.screenshot({
	path: join(root, '.scratch', 'claude', 'devtools-panel.png')
});

await panel.evaluate(() =>
	(window as unknown as Record<string, (...a: unknown[]) => void>).__fire(
		'navigated',
		'https://shop.test/other'
	)
);
await panel.waitForTimeout(200);
console.log(
	'after navigating:',
	(await panel.locator('.au-root, [aria-label="Captured responses"]').count())
		? await list()
		: await panel.locator('p').first().innerText()
);
await ctx.close();
