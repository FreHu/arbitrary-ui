/**
 * Loads build/extension into Chromium and checks each layer. On a site that isn't granted: nothing
 * of the extension's is in the page, and the panel says how to look at the tab. On a granted fake
 * site that fetches JSON two ways (fetch and XHR): the page still gets its data, a panel opened
 * afterwards lists what it missed, "Reload to capture" captures every response from the first, the
 * side panel renders the list, and "Open in app" hands it to the dev server.
 * Not checked here, as Playwright can do neither: the click on the toolbar button that lends a tab,
 * and the browser's question when a site is granted.
 * Screenshots: screenshots/chrome-extension/extension-panel.png, and extension-panel-dark.png in dark mode;
 * whats-new.png and whats-new-dark.png, What's new after an update (none on a fresh install, none twice);
 * a theme picked in the display settings and held over a reload in screenshots/chrome-settings/.
 *
 * Run `npm run build:extension` first, then `node scripts/try-extension.ts`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { launchExtension, openSidePanel } from './lib/extension.ts';
import { screenshotDir } from './lib/screenshot-dir.ts';

const panelShots = screenshotDir('chrome-extension');
mkdirSync(panelShots, { recursive: true });
/** Is granted, as "Always on" grants a site. */
const SITE = 'https://shop.test';
const OTHER = 'https://other.test';

const orders = Array.from({ length: 30 }, (_, i) => ({
	id: 1000 + i,
	customer: ['Ann Novak', 'Bob Smith', 'Cleo Berg'][i % 3],
	status: ['paid', 'pending', 'shipped'][i % 3],
	amount: Math.round(((i * 37) % 500) * 100 + 99) / 100,
	currency: 'EUR',
	createdAt: new Date(Date.UTC(2026, 5, 1 + i)).toISOString()
}));

// The page's own JSON-LD: listed beside the responses, but not opened over them.
const page = `<!doctype html><title>Old shop admin</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"Old shop admin"}</script>
<pre id="out">loading</pre><script>
	// A CSV of one column, before the orders: the newest list is the one that opens.
	fetch('/export').then((r) => r.text())
		.then(() => fetch('/api/orders?page=1')).then((r) => r.json()).then((d) => {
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

/**
 * Holds a server-rendered product page: it loads no JSON, and its schema.org blocks are all the data it
 * has. Two blocks, as a page with two plugins writes them, nodes naming each other by @id; and a
 * third that isn't JSON.
 */
const product = `<!doctype html><title>Kettle</title><h1>Stillwater kettle</h1>
<script type="application/ld+json">${JSON.stringify({
	'@context': 'https://schema.org',
	'@graph': [
		{
			'@type': 'Organization',
			'@id': `${SITE}/#organization`,
			name: 'Stillwater Home'
		},
		{
			'@type': 'Product',
			'@id': `${SITE}/product#product`,
			name: 'Stillwater kettle',
			brand: { '@id': `${SITE}/#organization` },
			offers: {
				'@type': 'Offer',
				price: '49.90',
				priceCurrency: 'USD'
			}
		}
	]
})}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Kettles"}]}</script>
<script type="application/ld+json">{"@type": "Broken",}</script>`;

/**
 * Holds a server-rendered page that wrote its state in: Next.js' `__NEXT_DATA__` with a TanStack Query
 * cache in its page props (as rohlik.cz does), and SvelteKit's copy of a fetch its server made
 * (as huggingface.co/chat does). Neither is a request the page made.
 */
const rendered = `<!doctype html><title>Shop</title>
<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
	props: {
		pageProps: {
			dehydratedState: {
				mutations: [],
				queries: [
					{
						queryKey: ['navigationCategories'],
						state: {
							data: orders
								.slice(0, 6)
								.map((o) => ({ id: o.id, name: o.customer }))
						}
					},
					{ queryKey: ['cart', {}], state: { data: { items: [], total: 0 } } }
				]
			}
		}
	},
	page: '/',
	query: {},
	buildId: 'b1'
})}</script>
<script type="application/json" data-sveltekit-fetched data-url="/api/models">${JSON.stringify(
	{
		status: 200,
		statusText: '',
		headers: {},
		body: JSON.stringify({
			json: [{ id: 'omni' }, { id: 'llama' }, { id: 'qwen' }]
		})
	}
)}</script>`;

const { ctx, worker } = await launchExtension({ sites: [SITE] });
await ctx.route(`${SITE}/**`, (route) => {
	const url = new URL(route.request().url());
	if (url.pathname === '/api/orders')
		return route.fulfill({
			json: {
				items: orders,
				total: 30,
				page: 1
			}
		});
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
	if (url.pathname === '/export')
		return route.fulfill({
			headers: { 'content-type': 'text/csv; charset=utf-8' },
			body: 'sku\nA-1\nA-2\n'
		});
	if (url.pathname === '/api/me')
		return route.fulfill({ json: { name: 'Frederik', role: 'admin' } });
	// A file opened by its address, served the way a code host serves raw files: as plain text,
	// under a policy that lets the page run and load nothing.
	if (url.pathname.startsWith('/raw/'))
		return route.fulfill({
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'content-security-policy':
					"default-src 'none'; style-src 'unsafe-inline'; sandbox",
				'x-content-type-options': 'nosniff'
			},
			body: url.pathname.endsWith('.json')
				? JSON.stringify(
						{
							name: 'shop',
							version: '1.2.0',
							scripts: { dev: 'vite' }
						},
						null,
						2
					)
				: 'Remember to water the plants.\n'
		});
	if (url.pathname === '/rendered')
		return route.fulfill({ contentType: 'text/html', body: rendered });
	if (url.pathname === '/product')
		return route.fulfill({ contentType: 'text/html', body: product });
	return route.fulfill({ contentType: 'text/html', body: page });
});

/** Gives `fetch` as the browser made it: no script of the extension's has wrapped it. */
const untouched = (p: Page) =>
	p.evaluate(() => String(window.fetch).includes('[native code]'));

// A site the person never granted: the extension puts nothing into its pages, and a panel on it
// says how to look at the tab.
const other = await ctx.newPage();
await ctx.route(`${OTHER}/**`, (route) =>
	route.fulfill({ contentType: 'text/html', body: '<!doctype html>other' })
);
await other.goto(`${OTHER}/`);
console.log('site not granted, fetch untouched:', await untouched(other));
const otherPanel = await openSidePanel(ctx, worker);
await otherPanel.getByText(/Click the Arbitrary UI button/).waitFor();
console.log(
	'site not granted, panel:',
	await otherPanel.getByText(/Click the Arbitrary UI button/).innerText(),
	'| fetch still untouched:',
	await untouched(other)
);

// What's new: the panel above was the first on a fresh profile, so nothing showed. After an update
// (an older version stored as last run) the next panel shows it, inside the panel, and only it.
const whatsNew = (p: Page) => p.getByRole('dialog', { name: "What's new" });
console.log(
	"fresh install, What's new shown:",
	await whatsNew(otherPanel).count()
);
// Its setting is reachable with nothing captured: the display settings sit in the top box.
await otherPanel.getByRole('button', { name: 'Display settings' }).click();
console.log(
	"no access, What's new setting:",
	await otherPanel.getByRole('combobox', { name: "What's new" }).inputValue()
);
await otherPanel.screenshot({
	path: join(panelShots, 'whats-new-setting.png')
});
await otherPanel.close();
await worker.evaluate(() =>
	chrome.storage.local.set({ seenVersion: '0.11.0' })
);
const updated = await openSidePanel(ctx, worker, {
	width: 420,
	height: 800,
	asInstalled: true
});
await whatsNew(updated).waitFor();
console.log(
	"after an update from 0.11.0, What's new lists:",
	(await whatsNew(updated).locator('h3').allInnerTexts()).map((t) =>
		t.replace(/\s+/g, ' ')
	)
);
await updated.waitForTimeout(300);
await updated.screenshot({ path: join(panelShots, 'whats-new.png') });
await updated.emulateMedia({ colorScheme: 'dark' });
await updated.waitForTimeout(300);
await updated.screenshot({ path: join(panelShots, 'whats-new-dark.png') });
await whatsNew(updated).getByRole('button', { name: 'Close' }).click();
await whatsNew(updated).waitFor({ state: 'detached' });
await updated.close();
const again = await openSidePanel(ctx, worker);
await again.getByText(/Click the Arbitrary UI button/).waitFor();
await again.waitForTimeout(500);
console.log("the next panel, What's new shown:", await whatsNew(again).count());
await again.close();
await other.close();

const site = await ctx.newPage();
await site.goto(`${SITE}/admin`);
console.log('granted site, fetch wrapped:', !(await untouched(site)));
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

// The response shown the other ways a pane of the web app shows a document, and the app's display
// settings, here too.
const showAs = panel.getByRole('combobox', { name: 'Show as' });
await showAs.selectOption('outline');
await panel.locator('.au-outline').waitFor();
console.log(
	'as an outline:',
	(await panel.locator('.au-outline-line').count()) > 3,
	(await panel.locator('.au-outline').innerText())
		.replace(/\s+/g, ' ')
		.slice(0, 60)
);
await panel.screenshot({
	path: join(panelShots, 'extension-panel-outline.png')
});
await showAs.selectOption('structure');
await panel.locator('.au-structure').waitFor();
await panel.waitForTimeout(400);
await panel.screenshot({
	path: join(panelShots, 'extension-panel-structure.png')
});
console.log(
	'as a structure:',
	(await panel.locator('.au-structure').innerText())
		.replace(/\s+/g, ' ')
		.slice(0, 70)
);
await showAs.selectOption('preview');
await panel.locator('.au-root tbody tr').first().waitFor();
await panel.getByRole('button', { name: 'Display settings' }).click();
const settingsMenu = panel.getByRole('dialog');
const headings = settingsMenu.getByRole('combobox', { name: 'Headings' });
await headings.selectOption('names');
console.log(
	'settings menu:',
	await settingsMenu.locator('label').count(),
	'settings | headings as property names:',
	(await panel.locator('.au-root thead th').allInnerTexts()).slice(0, 3)
);
await headings.selectOption('labels');

// A theme picked in the panel restyles the preview, and the next panel opens in it.
const shots = screenshotDir('chrome-settings');
mkdirSync(shots, { recursive: true });
await panel.screenshot({ path: join(shots, '1-menu-default-look.png') });
/** Reads the theme's colors as the panel puts them on its page (DisplaySettings' `page-theme`). */
const pageTheme = (p: Page) =>
	p.evaluate(
		() =>
			document.querySelector('style[data-arbitrary-ui="page-theme"]')
				?.textContent ?? ''
	);
const defaultLook = await pageTheme(panel);
await settingsMenu
	.getByRole('combobox', { name: 'Theme' })
	.selectOption('builtin:color-blind-safe');
const themed = async (p: Page) => {
	const css = await pageTheme(p);
	return css !== '' && css !== defaultLook;
};
console.log('theme picked, preview in it:', await themed(panel));
await panel.screenshot({ path: join(shots, '2-color-blind-safe-picked.png') });
await panel.keyboard.press('Escape');
await panel.reload();
await panel.locator('.au-root tbody tr').first().waitFor();
await panel.getByRole('button', { name: 'Display settings' }).click();
console.log(
	'after reloading the panel, theme held:',
	await themed(panel),
	'| picker shows:',
	await panel
		.getByRole('dialog')
		.getByRole('combobox', { name: 'Theme' })
		.evaluate((s: HTMLSelectElement) => s.selectedOptions[0]?.text.trim())
);
await panel.screenshot({ path: join(shots, '3-after-reload.png') });
await panel.emulateMedia({ colorScheme: 'dark' });
await panel.keyboard.press('Escape');
await panel.screenshot({ path: join(shots, '4-after-reload-dark.png') });
await panel.emulateMedia({ colorScheme: 'light' });
await panel.getByRole('button', { name: 'Display settings' }).click();
await panel
	.getByRole('dialog')
	.getByRole('combobox', { name: 'Theme' })
	.selectOption('builtin:slate');
await panel.keyboard.press('Escape');

// "Open as text" puts the captured text in a tab of its own.
const [raw] = await Promise.all([
	ctx.waitForEvent('page'),
	panel.getByRole('button', { name: 'Open as text' }).click()
]);
await raw.waitForLoadState();
const valueText = await raw.evaluate(() => document.body.innerText);
console.log(
	'raw tab:',
	raw.url().startsWith('blob:') ? 'blob' : raw.url(),
	JSON.parse(valueText.match(/\{[\s\S]*\}/)![0]).items.length,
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
await panel.screenshot({
	path: join(panelShots, 'extension-panel.png')
});
await panel.emulateMedia({ colorScheme: 'dark' });
await panel.screenshot({
	path: join(panelShots, 'extension-panel-dark.png')
});

// A page that was open before the extension could read it (as one is when its tab is lent by a
// click): the panel puts the scripts in, says what it can't list, and reads what loads from then on.
await worker.evaluate(() => chrome.scripting.unregisterContentScripts());
const open = await ctx.newPage();
await open.goto(`${SITE}/already-open`);
await open.waitForFunction(() =>
	document.getElementById('out')?.textContent?.startsWith('page got')
);
await open.waitForTimeout(600);
console.log('page already open, fetch untouched:', await untouched(open));
const latePanel = await openSidePanel(ctx, worker, { width: 420, height: 800 });
await latePanel.getByText(/already open/).waitFor();
console.log(
	'page already open, panel:',
	await latePanel.getByText(/already open/).innerText(),
	'| captured:',
	await latePanel.locator('[aria-label="Captured responses"] button').count()
);
await open.evaluate(() => fetch('/api/orders?page=2').then((r) => r.json()));
await latePanel.waitForSelector('.au-root');
console.log(
	'page already open, after a new request:',
	(
		await latePanel
			.locator('[aria-label="Captured responses"] button')
			.allInnerTexts()
	).map((t) => t.replace(/\s+/g, ' '))
);
await latePanel.screenshot({
	path: join(panelShots, 'extension-panel-late.png')
});

// The tab shows a file, not a page: the panel lists the file itself, read from the tab as it is
// (the scripts are still unregistered, so this is also a tab opened before it could be read).
// A text file whose name says nothing isn't listed.
const listedFor = async (path: string) => {
	const tab = await ctx.newPage();
	await tab.goto(`${SITE}${path}`);
	const filePanel = await openSidePanel(ctx, worker, {
		width: 420,
		height: 800
	});
	await filePanel.getByText(/On for shop.test/).waitFor();
	await filePanel.waitForTimeout(500);
	const list = (
		await filePanel
			.locator('[aria-label="Captured responses"] button')
			.allInnerTexts()
	).map((t) => t.replace(/\s+/g, ' '));
	const fields = await filePanel
		.locator('.au-root')
		.innerText()
		.catch(() => '');
	const shot = {
		'/raw/package.json': 'file',
		'/product': 'json-ld',
		'/rendered': 'page-state'
	}[path];
	if (shot)
		await filePanel.screenshot({
			path: join(panelShots, `extension-panel-${shot}.png`)
		});
	await filePanel.close();
	await tab.close();
	return { list, shows: fields.replace(/\s+/g, ' ').slice(0, 60) };
};
console.log(
	'the tab shows package.json:',
	await listedFor('/raw/package.json')
);
console.log('the tab shows notes.txt:', await listedFor('/raw/notes.txt'));
// A server-rendered page that loads no JSON: its JSON-LD is listed, and opened as nothing else is.
console.log('the tab shows a product page:', await listedFor('/product'));
// Page state written in: each query and each server fetch listed, the first list opened.
console.log('the tab shows a rendered page:', await listedFor('/rendered'));
await ctx.close();
