/**
 * Measures where the app's memory goes with a table of N rows (the 100k-row example repeated, fresh
 * ids): the tab's heap before opening, once the table counts every row, after grouping by status,
 * and after ungrouping. With `--snapshot` it then writes a heap snapshot and prints what holds the
 * heap, by kind of object, so a cut can be aimed and its effect checked.
 *
 *   node scripts/measure-memory.ts [rows] [--snapshot]   (dev server; default 1000000; `npm run examples` first)
 *
 * A snapshot of a million rows is several GB; take it at 100k rows and check the heap grows in step.
 */
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { openApp, heapMb, painted, tableShown } from './lib/app.ts';
import { MILLION_DIR, writeOrdersFile } from './lib/huge-table.ts';
import { summarizeSnapshot } from './lib/heap-snapshot.ts';

const args = process.argv.slice(2);
const snapshot = args.includes('--snapshot');
const N = Number(args.find((a) => /^\d+$/.test(a)) ?? 1_000_000);
const file = writeOrdersFile(N);

const browser = await chromium.launch();
try {
	const { page, cdp } = await openApp(browser);
	const report = async (name: string) =>
		console.log(`${name.padEnd(28)} heap ${await heapMb(cdp)} MB`);

	await report('app open, no file');
	const opened = Date.now();
	await page.locator('input[type=file]').first().setInputFiles(file);
	await tableShown(page, N, 300_000);
	await painted(page);
	await report(
		`${N.toLocaleString('en')} rows shown (${((Date.now() - opened) / 1000).toFixed(1)} s)`
	);

	await page
		.locator('th[data-key="status"]')
		.first()
		.click({ button: 'right' });
	await page
		.locator('[role^=menuitem]', { hasText: /^\s*Group\s*$/ })
		.first()
		.click();
	await page.getByRole('combobox', { name: 'Grouped by' }).waitFor();
	await painted(page);
	await report('grouped by status');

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

	await page.getByRole('button', { name: 'Ungroup' }).click();
	await painted(page);
	await report('ungrouped');
} finally {
	await browser.close();
}
