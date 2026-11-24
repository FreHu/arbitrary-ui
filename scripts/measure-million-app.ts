/**
 * Measures the app with a table of N rows (the 100k-row example repeated, fresh ids), as a reader meets
 * it, in one scenario: opened through the file input until the table counts every row, a search and
 * the next one, three sorts, grouping by status and ungrouping, then the page left alone. Each step is
 * timed until the next painted frame, with the longest main-thread task meanwhile (how long the page
 * froze) and the tab's heap after it. With `--snapshot` it writes a heap snapshot once grouped and
 * prints what holds the heap, by kind of object, so a cut can be aimed and its effect checked.
 *
 *   node scripts/measure-million-app.ts [rows] [--snapshot]   (dev server; default 1000000; `npm run examples` first)
 *
 * A snapshot of a million rows is several GB; take it at 100k rows and check the heap grows in step.
 */
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { openApp, heapMb, longTasks, painted, tableShown } from './lib/app.ts';
import { MILLION_DIR, writeOrdersFile } from './lib/huge-table.ts';
import { summarizeSnapshot } from './lib/heap-snapshot.ts';

const args = process.argv.slice(2);
const snapshot = args.includes('--snapshot');
const N = Number(args.find((a) => /^\d+$/.test(a)) ?? 1_000_000);
/** Holds how long the page is left alone at the end, reported every 10 s. */
const IDLE_S = 30;
const file = writeOrdersFile(N);
const total = N.toLocaleString('en');

const longest = async (page: Page) =>
	Math.round(Math.max(0, ...(await longTasks(page, { reset: true }))));

const browser = await chromium.launch();
try {
	const { page, cdp } = await openApp(browser);
	const heap = async () => `heap ${String(await heapMb(cdp)).padStart(7)} MB`;
	/** Prints a timed step: how long it took, how long the page froze meanwhile, the heap after it. */
	const report = async (name: string, ms: number) =>
		console.log(
			`${name.padEnd(30)} ${String(ms).padStart(7)} ms   longest freeze ${String(await longest(page)).padStart(6)} ms   ${await heap()}`
		);
	/** Prints the heap alone, for a moment with nothing timed. */
	const reportHeap = async (name: string) =>
		console.log(
			`${name.padEnd(30)} ${' '.repeat(10)}   ${' '.repeat(21)}   ${await heap()}`
		);

	await reportHeap('app open, no file');
	let t = Date.now();
	await page.locator('input[type=file]').first().setInputFiles(file);
	await tableShown(page, N, 300_000);
	await painted(page);
	await report(`open ${total} rows`, Date.now() - t);

	await page.getByRole('button', { name: 'Search items' }).first().click();
	// The table's own box, by its placeholder ("Search 1,000,000 items…"): the header's searches the document.
	const search = page.getByPlaceholder(/^Search [\d,]+ items?…$/).first();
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
	const firstMatches = Date.now() - t;
	// A big table's search streams: done when its count no longer says it's searching.
	const done = page.getByText(/^[\d,]+ of [\d,]+$/).first();
	await done.waitFor({ timeout: 300_000 });
	await painted(page);
	console.log(
		`search "vienna" first matches   ${String(firstMatches).padStart(7)} ms`
	);
	await report('search "vienna" (complete)', Date.now() - t);

	t = Date.now();
	await search.fill('vienna ship');
	await done.waitFor({ timeout: 300_000 });
	await painted(page);
	await report('search "vienna ship" (next)', Date.now() - t);

	await search.fill('');
	await painted(page);
	await longest(page);
	for (const column of ['customer', 'amount', 'createdAt']) {
		t = Date.now();
		await page.locator(`th[data-key="${column}"] button`).first().click();
		await painted(page);
		await report(`sort by ${column}`, Date.now() - t);
	}

	t = Date.now();
	await page
		.locator('th[data-key="status"]')
		.first()
		.click({ button: 'right' });
	const group = page
		.locator('[role^=menuitem]', { hasText: /^\s*Group\s*$/ })
		.first();
	await group.waitFor();
	await painted(page);
	await report('open the status column menu', Date.now() - t);

	t = Date.now();
	await group.click();
	await page.getByRole('combobox', { name: 'Grouped by' }).waitFor();
	await painted(page);
	await report('group by status', Date.now() - t);

	if (snapshot) {
		const out = join(MILLION_DIR, `heap-${N}.heapsnapshot`);
		const stream = createWriteStream(out);
		cdp.on('HeapProfiler.addHeapSnapshotChunk', ({ chunk }) =>
			stream.write(chunk)
		);
		await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
		await new Promise((r) => stream.end(r));
		console.log(`snapshot: ${out}`);
		summarizeSnapshot(out);
	}

	t = Date.now();
	await page.getByRole('button', { name: 'Ungroup' }).click();
	await painted(page);
	await report('ungroup', Date.now() - t);

	// What the page does once left alone (a table reads its columns ahead in idle moments) only shows
	// after a while: the reader doesn't close the tab when the table appears.
	for (let s = 10; s <= IDLE_S; s += 10) {
		await page.waitForTimeout(10_000);
		await reportHeap(`left idle ${s} s`);
	}
} finally {
	await browser.close();
}
