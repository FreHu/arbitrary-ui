/**
 * Opens the huge example's 100k orders as CSV and, as the control, as JSON, through the page's
 * file input, and times each until the table counts all rows, with the main thread's long tasks
 * meanwhile. A slow CSV step shows as the gap between the two.
 *
 *   node scripts/check-csv-load.ts            (dev server; URL=http://localhost:5320 for a build)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { APP_URL as URL } from './lib/app.ts';
import { csv } from './lib/text-formats.ts';

const rows = JSON.parse(
	readFileSync('packages/examples/src/01-tables/07-huge-table.json', 'utf8')
) as Record<string, unknown>[];
const keys = Object.keys(rows[0]);
const text = (v: unknown) => {
	if (v == null) return '';
	if (typeof v === 'string') return v;
	return JSON.stringify(v);
};
const dir = join(tmpdir(), 'arbitrary-ui-csv-load');
mkdirSync(dir, { recursive: true });
const files = {
	csv: join(dir, 'orders.csv'),
	json: join(dir, 'orders.json')
};
writeFileSync(
	files.csv,
	csv([keys, ...rows.map((r) => keys.map((k) => text(r[k])))])
);
writeFileSync(files.json, JSON.stringify(rows));

const browser = await chromium.launch();
try {
	for (const run of [1, 2])
		for (const [kind, path] of Object.entries(files)) {
			const page = await browser.newPage({
				viewport: { width: 1400, height: 900 }
			});
			await page.goto(URL);
			await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
			await page.evaluate(() => {
				const w = window as unknown as { longTasks: number[] };
				w.longTasks = [];
				new PerformanceObserver((l) =>
					l.getEntries().forEach((e) => w.longTasks.push(e.duration))
				).observe({ type: 'longtask', buffered: false });
			});
			const t0 = Date.now();
			await page.locator('input[type=file]').first().setInputFiles(path);
			await page
				.getByText(/of 100,000|z 100 000/)
				.first()
				.waitFor({ timeout: 60_000 });
			const ms = Date.now() - t0;
			const long = await page.evaluate(
				() => (window as unknown as { longTasks: number[] }).longTasks
			);
			console.log(
				`run ${run} ${kind.padEnd(4)} ${String(ms).padStart(6)} ms to the table · long tasks ${long.length}, longest ${Math.round(Math.max(0, ...long))} ms, total ${Math.round(long.reduce((a, b) => a + b, 0))} ms`
			);
			await page.close();
		}
} finally {
	await browser.close();
}
