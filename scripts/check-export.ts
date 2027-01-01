/**
 * Exports the price-list comparison as an HTML page, opens the file with the network cut off and
 * fails unless it shows the same rows as the app and still sorts them, prints them, and shows them once
 * after a browser has saved the open page, twice over. Without scripts it has to show the rows as text. A damaged copy has to say that it is.
 *
 * The release runs it, and CI, as `npm run check:export`, which builds the page's renderer first. Uses the
 * dev server that runs, or starts one of its own.
 *
 *   node scripts/check-export.ts
 */
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import type { Browser, Page } from 'playwright';
import { loadExample, newAppPage, withBrowser } from './lib/app.ts';
import { withDevServer } from './lib/dev-server.ts';

/**
 * Saves the open page as a browser's "Webpage, complete" writes it, its DOM as it stands, opens the copy
 * and saves that, and says what is wrong with either: the document shown more than once, other rows, or a
 * file grown by more than what one page draws.
 */
async function savedProblems(page: Page, file: string, rows: string[]) {
	const out: string[] = [];
	const first = statSync(file).size;
	const sizes = [first];
	for (const time of [1, 2]) {
		const html = await page.evaluate(() => {
			// Tells what was drawn before the save from what the copy draws.
			const was = document.createElement('i');
			was.id = 'was-drawn';
			document.getElementById('app')!.append(was);
			return `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;
		});
		const copy = file.replace(/\.html$/, ` saved ${time}.html`);
		writeFileSync(copy, html);
		sizes.push(statSync(copy).size);
		await page.goto(pathToFileURL(copy).href);
		// What was drawn before is there at once: the code clears it, then draws.
		await page.locator('#was-drawn').waitFor({ state: 'detached' });
		await page.locator('.au-diff-view tbody tr').first().waitFor();
		const viewers = await page.locator('.au-root').count();
		if (viewers !== 1)
			out.push(`saved ${time} time(s), shows ${viewers} times`);
		const now = await skus(page);
		if (JSON.stringify(now) !== JSON.stringify(rows))
			out.push(`saved ${time} time(s), shows ${now.join(',')}`);
	}
	console.log(`saved: ${sizes.map((n) => Math.round(n / 1024)).join(', ')} KB`);
	if (sizes[2] > sizes[1] * 1.01 || sizes[1] > first * 1.3)
		out.push(`grows with each save: ${sizes.join(', ')} bytes`);
	return out;
}

/**
 * Opens copies of the page as a mail or a download may leave them, cut off or with its data changed, and copies
 * whose code fails, and says which of them doesn't tell the reader so, over the page's plain copy.
 */
async function damagedProblems(page: Page, file: string) {
	const html = readFileSync(file, 'utf8');
	const data = html.indexOf('>', html.indexOf('id="au-doc"')) + 1;
	const code = html.indexOf('>', html.indexOf('id="au-code"')) + 1;
	const damaged = {
		'cut off in its data': html.slice(0, data + 1000),
		'cut off in its code': html.slice(0, html.length >> 1),
		'with its data changed': `${html.slice(0, data + 1000)}AAAAAAAA${html.slice(data + 1008)}`,
		'with code that throws': `${html.slice(0, code)}${gzipSync('throw new Error()').toString('base64')}${html.slice(html.indexOf('<', code))}`,
		'with settings its code can’t start with': `${html.slice(0, html.lastIndexOf('<', data))}<script type="application/json" id="au-doc">{"value":1}${html.slice(html.indexOf('</script>', data))}`
	};
	const out: string[] = [];
	for (const [how, text] of Object.entries(damaged)) {
		const copy = file.replace(/\.html$/, ' damaged.html');
		writeFileSync(copy, text);
		await page.goto(pathToFileURL(copy).href);
		await page
			.getByRole('alert')
			.waitFor({ timeout: 5000 })
			.catch(() => out.push(`${how}, says nothing`));
		if (!(await page.locator('#au-plain').isVisible()))
			out.push(`${how}, doesn't show the plain copy`);
	}
	return out;
}

/** Opens the page where scripts don't run, and says what its plain copy lacks, and what it asks for. */
async function plainProblems(browser: Browser, file: string, rows: string[]) {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	const asked: string[] = [];
	page.on('request', (r) => asked.push(r.url()));
	await page.goto(pathToFileURL(file).href);
	const text = await page.locator('#au-plain .plain').innerText();
	await context.close();
	const missing = rows.filter((sku) => !text.includes(sku));
	return [
		...(missing.length
			? [`without scripts, doesn't show ${missing.join(', ')}`]
			: []),
		...(asked.length > 1
			? [`without scripts, asks for ${asked.slice(1).join(', ')}`]
			: [])
	];
}

const skus = (page: Page) =>
	page
		.locator('.au-diff-view tbody .au-td[data-key="sku"]')
		.evaluateAll((tds) => tds.map((td) => td.textContent.trim()));

await withDevServer(() => withBrowser(check));

async function check(browser: Browser) {
	const app = await newAppPage(browser, { acceptDownloads: true });
	await loadExample(app, 'price-list-changes');
	await app.locator('.au-diff-view tbody tr').first().waitFor();
	const shown = await skus(app);

	await app.getByRole('button', { name: 'Export', exact: true }).click();
	const [download] = await Promise.all([
		app.waitForEvent('download'),
		app
			.getByRole('dialog')
			.getByRole('button', { name: 'Export', exact: true })
			.click()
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
	// Counts the frames that show the plain copy: where scripts run, it may not flash up before the page draws.
	await page.addInitScript(() => {
		const seen = { frames: 0, copy: 0 };
		Object.assign(globalThis, { seen });
		const look = () => {
			seen.frames++;
			if (document.getElementById('au-plain')?.getClientRects().length)
				seen.copy++;
			requestAnimationFrame(look);
		};
		requestAnimationFrame(look);
	});
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(pathToFileURL(file).href);
	await page
		.locator('.au-diff-view tbody tr')
		.first()
		.waitFor({ timeout: 10_000 });
	const exported = await skus(page);
	const { frames, copy, left } = await page.evaluate(() => ({
		...(globalThis as unknown as { seen: { frames: number; copy: number } })
			.seen,
		left: !!document.getElementById('au-plain')
	}));

	await page
		.locator('.au-diff-view th[data-key="price"] button')
		.first()
		.click();
	const sorted = await skus(page);

	const printed = await page.evaluate(() => {
		dispatchEvent(new Event('beforeprint'));
		const shown = document.querySelectorAll('.au-diff-view tbody tr').length;
		dispatchEvent(new Event('afterprint'));
		return shown;
	});

	const fail: string[] = [];
	if (copy) fail.push(`shows the plain copy in ${copy} of ${frames} frames`);
	if (left) fail.push('keeps the plain copy once it has drawn');
	if (printed !== exported.length)
		fail.push(`prints ${printed} rows of ${exported.length}`);
	fail.push(...(await savedProblems(page, file, exported)));
	if (JSON.stringify(exported) !== JSON.stringify(shown))
		fail.push(
			`rows differ: app ${shown.join(',')} / export ${exported.join(',')}`
		);
	if (JSON.stringify(sorted) === JSON.stringify(exported))
		fail.push('sorting by price changed nothing');
	if (requests.length) fail.push(`fetched: ${requests.join(', ')}`);
	if (errors.length) fail.push(`errors: ${errors.join('; ')}`);
	fail.push(...(await plainProblems(browser, file, exported)));
	fail.push(...(await damagedProblems(page, file)));
	console.log(
		`${download.suggestedFilename()} (${Math.round(statSync(file).size / 1024)} KB): ${exported.length} rows, sorted ${sorted.join(',')}`
	);
	for (const f of fail) console.error(f);
	if (fail.length) process.exitCode = 1;
}
