/**
 * Shows where the page's main thread goes while it opens N orders as CSV: a CPU profile from picking
 * the file until the table is up, summed by function, self time and time including callees.
 * Pairs with `measure.ts open --format csv`, which only times it.
 *
 *   node scripts/profile-csv-load.ts [rows]     (dev server, default 1000000; URL=http://localhost:5320 for a build)
 */
import { chromium } from 'playwright';
import { openApp, tableShown } from './lib/app.ts';
import {
	selfTimes,
	startProfile,
	stopProfile,
	totalTimes
} from './lib/cpu-profile.ts';
import { writeOrdersFile } from './lib/huge-table.ts';

const N = Number(process.argv[2] ?? 1_000_000);
const file = writeOrdersFile(N, 'csv');

const browser = await chromium.launch();
try {
	const { page, cdp } = await openApp(browser);
	await startProfile(cdp, 200);
	const t0 = Date.now();
	await page.locator('input[type=file]').first().setInputFiles(file);
	await tableShown(page, N);
	const ms = Date.now() - t0;
	const profile = await stopProfile(cdp);
	const self = selfTimes(profile);
	const total = totalTimes(profile);
	const idle = ['(idle)', '(program)', '(root)'];
	const busy = [...self]
		.filter(([l]) => !idle.some((i) => l.startsWith(i)))
		.reduce((a, [, v]) => a + v, 0);
	console.log(
		`${N} rows: table after ${ms} ms, main thread busy ${busy.toFixed(0)} ms (sampled; (program) is the browser's own work: ${(self.get('(program)  :0') ?? 0).toFixed(0)} ms)`
	);
	const top = (m: Map<string, number>, n: number) =>
		[...m]
			.filter(([l]) => !idle.some((i) => l.startsWith(i)))
			.sort((a, b) => b[1] - a[1])
			.slice(0, n)
			.map(([l, v]) => `${v.toFixed(0).padStart(7)} ms  ${l}`)
			.join('\n');
	console.log(`\nself time:\n${top(self, 20)}`);
	console.log(`\nincluding callees:\n${top(total, 30)}`);
} finally {
	await browser.close();
}
