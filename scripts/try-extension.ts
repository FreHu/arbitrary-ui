/**
 * Loads build/extension into Chromium, opens a fake site that fetches JSON two ways (fetch and
 * XHR), and checks each layer: the page still gets its data, a panel opened afterwards lists
 * what it missed, "Reload to capture" captures every response from the first, the side panel
 * renders the list, and "Open in app" hands it to the dev server.
 * Screenshots: .scratch/claude/extension-panel.png, and extension-panel-dark.png in dark mode.
 *
 * Run `npm run build:extension` first, then `node scripts/try-extension.ts`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchExtension, openSidePanel } from './lib/extension.ts';

const root = join(import.meta.dirname, '..');
const SITE = 'https://shop.test';

const orders = Array.from({ length: 30 }, (_, i) => ({
	id: 1000 + i,
	customer: ['Ann Novak', 'Bob Smith', 'Cleo Berg'][i % 3],
	status: ['paid', 'pending', 'shipped'][i % 3],
	amount: Math.round(((i * 37) % 500) * 100 + 99) / 100,
	currency: 'EUR',
	createdAt: new Date(Date.UTC(2026, 5, 1 + i)).toISOString()
}));

const page = `<!doctype html><title>Old shop admin</title><pre id="out">loading</pre><script>
	fetch('/api/orders?page=1').then((r) => r.json()).then((d) => {
		out.textContent = 'page got ' + d.items.length + ' orders';
	});
	const x = new XMLHttpRequest();
	x.open('GET', '/api/me');
	x.send();
	// The same response again: the panel should list it once, as ×2.
	setTimeout(() => fetch('/api/me'), 300);
	// Gmail-style positional arrays, newest of all: listed, but not opened by itself.
	setTimeout(() => fetch('/sync', { method: 'POST' }), 400);
</script>`;

const { ctx, worker } = await launchExtension();
await ctx.route(`${SITE}/**`, (route) => {
	const url = new URL(route.request().url());
	if (url.pathname === '/api/orders')
		return route.fulfill({ json: { items: orders, total: 30, page: 1 } });
	if (url.pathname === '/sync')
		return route.fulfill({
			json: [
				null,
				null,
				[
					'0000001792195129163',
					[
						[20, [88147817, [1]]],
						[16, [88147817, [2]]]
					]
				]
			]
		});
	if (url.pathname === '/api/me')
		return route.fulfill({ json: { name: 'Frederik', role: 'admin' } });
	return route.fulfill({ contentType: 'text/html', body: page });
});

const site = await ctx.newPage();
await site.goto(`${SITE}/admin`);
await site.waitForFunction(() =>
	document.getElementById('out')?.textContent?.startsWith('page got')
);
console.log('page:', await site.locator('#out').textContent());
await site.waitForTimeout(600); // the repeat request

// No panel watched the page as it loaded: it lists what it missed, without the bodies.
const panel = await openSidePanel(ctx, worker, { width: 420, height: 800 });
const missed = panel.getByText(/before this panel opened/);
await missed.waitFor();
await missed.click();
console.log(
	'missed:',
	await missed.innerText(),
	'|',
	(await panel.locator('details:has(summary) li').allInnerTexts())
		.map((t) => t.replace(/\s+/g, ' '))
		.join(', ')
);
console.log(
	'captured before reload:',
	await panel.locator('[aria-label="Captured responses"] button').count()
);

// A reload with the panel watching: read from the page's first response.
await panel.getByRole('button', { name: 'Reload to capture' }).click();
await panel.waitForSelector('.au-root');
await panel.waitForTimeout(800); // the repeat request
console.log(
	'missed after reload:',
	await panel.getByText(/before this panel opened/).count()
);
console.log(
	'panel list:',
	(
		await panel
			.locator('[aria-label="Captured responses"] button')
			.allInnerTexts()
	).map((t) => t.replace(/\s+/g, ' '))
);
console.log('panel rows:', await panel.locator('.au-root tbody tr').count());

// "Open raw" puts the captured text in a tab of its own.
const [raw] = await Promise.all([
	ctx.waitForEvent('page'),
	panel.getByRole('button', { name: 'Open raw' }).click()
]);
await raw.waitForLoadState();
const rawText = await raw.evaluate(() => document.body.innerText);
console.log(
	'raw tab:',
	raw.url().startsWith('blob:') ? 'blob' : raw.url(),
	JSON.parse(rawText.match(/\{[\s\S]*\}/)![0]).items.length,
	'items'
);
// "Open in app" hands the response to the web app, tab to tab: the local dev server here.
await panel
	.getByRole('combobox', { name: 'Which app to open it in' })
	.selectOption('local');
const [app] = await Promise.all([
	ctx.waitForEvent('page'),
	panel.getByRole('button', { name: 'Open in app' }).click()
]);
await app.waitForSelector('.au-table tbody tr', { timeout: 30_000 });
console.log(
	'app tab:',
	new URL(app.url()).host,
	await app.locator('.au-table tbody tr').count(),
	'rows'
);
mkdirSync(join(root, '.scratch', 'claude'), { recursive: true });
await panel.screenshot({
	path: join(root, '.scratch', 'claude', 'extension-panel.png')
});
await panel.emulateMedia({ colorScheme: 'dark' });
await panel.screenshot({
	path: join(root, '.scratch', 'claude', 'extension-panel-dark.png')
});
await ctx.close();
