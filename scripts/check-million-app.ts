/**
 * The app with a table of N rows (the 100k-row example repeated, fresh ids), as a reader meets
 * it: opened through the file input until the table counts every row, then a search and two
 * sorts, each timed until the next painted frame, with the longest main-thread task meanwhile
 * (how long the page froze) and the tab's heap.
 *
 *   node scripts/check-million-app.ts [rows]      (dev server; default 1000000; `npm run examples` first)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { APP_URL as URL } from './lib/app.ts';

const N = Number(process.argv[2] ?? 1_000_000);
const base = JSON.parse(
	readFileSync('packages/examples/src/01-tables/07-huge-table.json', 'utf8')
) as Record<string, unknown>[];
const dir = join(tmpdir(), 'arbitrary-ui-million');
mkdirSync(dir, { recursive: true });
const file = join(dir, `orders-${N}.json`);
writeFileSync(
	file,
	JSON.stringify(
		Array.from({ length: N }, (_, i) => ({
			...base[i % base.length],
			id: 100_000 + i,
			orderNumber: `ORD-${String(i).padStart(9, '0')}`
		}))
	)
);
const total = N.toLocaleString('en');

const painted = (page: Page) =>
	page.evaluate(
		() =>
			new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
	);
async function longest(page: Page): Promise<number> {
	return page.evaluate(() => {
		const w = window as unknown as { longTasks: number[] };
		const max = Math.max(0, ...w.longTasks);
		w.longTasks = [];
		return Math.round(max);
	});
}

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1400, height: 900 }
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Performance.enable');
	const heap = async () => {
		await cdp.send('HeapProfiler.collectGarbage');
		const { metrics } = await cdp.send('Performance.getMetrics');
		return Math.round(
			(metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1e6
		);
	};
	await page.goto(URL);
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	await page.evaluate(() => {
		const w = window as unknown as { longTasks: number[] };
		w.longTasks = [];
		new PerformanceObserver((l) =>
			l.getEntries().forEach((e) => w.longTasks.push(e.duration))
		).observe({ type: 'longtask', buffered: false });
	});
	const report = async (name: string, ms: number) =>
		console.log(
			`${name.padEnd(30)} ${String(ms).padStart(7)} ms   longest freeze ${String(await longest(page)).padStart(6)} ms   heap ${await heap()} MB`
		);

	let t = Date.now();
	await page.locator('input[type=file]').first().setInputFiles(file);
	// The pager's `1–25 of N`: the welcome page mentions row counts too.
	await page
		.getByText(new RegExp(`^1–\\d+ of ${total}$`))
		.first()
		.waitFor({ timeout: 300_000 });
	await painted(page);
	await report(`open ${total} rows`, Date.now() - t);

	await page.getByRole('button', { name: 'Search rows' }).first().click();
	const search = page.locator('input[type=search]').first();
	t = Date.now();
	await search.fill('vienna');
	await page
		.getByText(new RegExp(`of ${total}`))
		.first()
		.waitFor();
	await page.waitForFunction(
		() => !!document.querySelector('.au-table tbody tr td'),
		null,
		{ timeout: 300_000 }
	);
	await page
		.getByText(/^[\d,]+ of /)
		.first()
		.waitFor({ timeout: 300_000 });
	await painted(page);
	await report('search "vienna" (first)', Date.now() - t);

	t = Date.now();
	await search.fill('vienna ship');
	await page
		.getByText(/^[\d,]+ of /)
		.first()
		.waitFor({ timeout: 300_000 });
	await painted(page);
	await report('search "vienna ship" (next)', Date.now() - t);

	await search.fill('');
	await painted(page);
	await longest(page);
	for (const column of ['customer', 'amount']) {
		t = Date.now();
		await page.locator(`th[data-key="${column}"] button`).first().click();
		await painted(page);
		await report(`sort by ${column}`, Date.now() - t);
	}
} finally {
	await browser.close();
}
