/**
 * Opens N orders (the huge example's, repeated with fresh ids) as CSV and, as the control, as
 * JSON, through the page's file input, and times each until the table counts all rows, with the
 * main thread's long tasks meanwhile and the tab's heap after. A slow CSV step shows as the gap
 * between the two; a file the tab can't hold, as a crash or a timeout.
 *
 *   node scripts/measure-csv-load.ts [rows]     (dev server, default 100000; URL=http://localhost:5320 for a build)
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { messageOf } from '../packages/core/src/infer/guards.ts';
import { openApp, heapMb, longTasks, tableShown } from './lib/app.ts';
import { loadHugeOrders, ordersCsv, repeatOrders } from './lib/huge-table.ts';

const N = Number(process.argv[2] ?? 100_000);
const rows = repeatOrders(loadHugeOrders(), N);
const dir = join(tmpdir(), 'arbitrary-ui-csv-load');
mkdirSync(dir, { recursive: true });
const files = {
	csv: join(dir, `orders-${N}.csv`),
	json: join(dir, `orders-${N}.json`)
};
writeFileSync(files.csv, ordersCsv(rows));
writeFileSync(files.json, JSON.stringify(rows));
const runs = N > 200_000 ? [1] : [1, 2];

const browser = await chromium.launch();
try {
	for (const run of runs)
		for (const [kind, path] of Object.entries(files)) {
			const { page, cdp } = await openApp(browser);
			let crashed = false;
			page.on('crash', () => (crashed = true));
			const mb = (statSync(path).size / 1e6).toFixed(0);
			const t0 = Date.now();
			await page.locator('input[type=file]').first().setInputFiles(path);
			try {
				await tableShown(page, N);
			} catch (e) {
				console.log(
					`run ${run} ${kind.padEnd(4)} ${mb} MB: ${crashed ? 'the tab crashed' : 'no table'} after ${Date.now() - t0} ms (${messageOf(e).split('\n')[0]})`
				);
				await page.close().catch(() => {});
				continue;
			}
			const ms = Date.now() - t0;
			const long = await longTasks(page);
			console.log(
				`run ${run} ${kind.padEnd(4)} ${mb} MB ${String(ms).padStart(7)} ms to the table · long tasks ${long.length}, longest ${Math.round(Math.max(0, ...long))} ms, total ${Math.round(long.reduce((a, b) => a + b, 0))} ms · heap ${await heapMb(cdp)} MB`
			);
			await page.close();
		}
} finally {
	await browser.close();
}
