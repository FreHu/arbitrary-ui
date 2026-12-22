/**
 * Exports the price-list comparison as an HTML page, opens the file with the network cut off and
 * fails unless it shows the same rows as the app and still sorts them.
 *
 * The release runs it, and CI, as `npm run check:export`, which builds the page's renderer first. Uses the
 * dev server that runs, or starts one of its own.
 *
 *   node scripts/check-export.ts
 */
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, Page } from 'playwright';
import { loadExample, newAppPage, withBrowser } from './lib/app.ts';
import { withDevServer } from './lib/dev-server.ts';

const skus = (page: Page) =>
	page
		.locator('.au-diff-view tbody td[data-key="sku"]')
		.evaluateAll((tds) => tds.map((td) => td.textContent.trim()));

await withDevServer(() => withBrowser(check));

async function check(browser: Browser) {
	const app = await newAppPage(browser, { acceptDownloads: true });
	await loadExample(app, 'price-list-changes');
	await app.locator('.au-diff-view tbody tr').first().waitFor();
	const shown = await skus(app);

	const [download] = await Promise.all([
		app.waitForEvent('download'),
		app.getByRole('button', { name: 'Export', exact: true }).click()
	]);
	const file = join(
		mkdtempSync(join(tmpdir(), 'au-export-')),
		download.suggestedFilename()
	);
	await download.saveAs(file);

	const offline = await browser.newContext();
	const requests: string[] = [];
	await offline.route('**/*', (route) => {
		const url = route.request().url();
		if (url.startsWith('file:') || url.startsWith('data:'))
			return route.continue();
		requests.push(url);
		return route.abort();
	});
	const page = await offline.newPage();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(pathToFileURL(file).href);
	await page
		.locator('.au-diff-view tbody tr')
		.first()
		.waitFor({ timeout: 10_000 });
	const exported = await skus(page);

	await page
		.locator('.au-diff-view th[data-key="price"] button')
		.first()
		.click();
	const sorted = await skus(page);

	const fail: string[] = [];
	if (JSON.stringify(exported) !== JSON.stringify(shown))
		fail.push(
			`rows differ: app ${shown.join(',')} / export ${exported.join(',')}`
		);
	if (JSON.stringify(sorted) === JSON.stringify(exported))
		fail.push('sorting by price changed nothing');
	if (requests.length) fail.push(`fetched: ${requests.join(', ')}`);
	if (errors.length) fail.push(`errors: ${errors.join('; ')}`);
	console.log(
		`${download.suggestedFilename()} (${Math.round(statSync(file).size / 1024)} KB): ${exported.length} rows, sorted ${sorted.join(',')}`
	);
	for (const f of fail) console.error(f);
	if (fail.length) process.exitCode = 1;
}
