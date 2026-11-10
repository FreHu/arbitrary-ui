/**
 * Where the page's main thread goes while it opens N orders as CSV: a CPU profile from picking
 * the file until the table is up, summed by function, self time and time including callees.
 * Pairs with check-csv-load.ts, which only times it.
 *
 *   node scripts/profile-csv-load.ts [rows]     (dev server, default 1000000; URL=http://localhost:5320 for a build)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { APP_URL as URL, tableShown } from './lib/app.ts';
import { loadHugeOrders, ordersCsv, repeatOrders } from './lib/huge-table.ts';

interface ProfileNode {
	id: number;
	callFrame: { functionName: string; url: string; lineNumber: number };
	children?: number[];
}

const N = Number(process.argv[2] ?? 1_000_000);
const dir = join(tmpdir(), 'arbitrary-ui-csv-load');
mkdirSync(dir, { recursive: true });
const file = join(dir, `orders-${N}.csv`);
writeFileSync(file, ordersCsv(repeatOrders(loadHugeOrders(), N)));

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1400, height: 900 }
	});
	await page.goto(URL);
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Profiler.enable');
	await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
	await cdp.send('Profiler.start');
	const t0 = Date.now();
	await page.locator('input[type=file]').first().setInputFiles(file);
	await tableShown(page, N);
	const ms = Date.now() - t0;
	const { profile } = (await cdp.send('Profiler.stop')) as {
		profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] };
	};

	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const parent = new Map<number, number>();
	for (const n of profile.nodes)
		for (const c of n.children ?? []) parent.set(c, n.id);
	const label = (n: ProfileNode) => {
		const f = n.callFrame;
		const at = f.url.split('/').pop()?.split('?')[0] ?? '';
		return `${f.functionName || '(anonymous)'}  ${at}:${f.lineNumber + 1}`;
	};
	const self = new Map<string, number>();
	const total = new Map<string, number>();
	profile.samples.forEach((id, i) => {
		const dt = profile.timeDeltas[i] / 1000;
		const leaf = byId.get(id)!;
		self.set(label(leaf), (self.get(label(leaf)) ?? 0) + dt);
		// Each function once per sample, however deep it recurses.
		const seen = new Set<string>();
		for (let n: number | undefined = id; n !== undefined; n = parent.get(n)) {
			const l = label(byId.get(n)!);
			if (seen.has(l)) continue;
			seen.add(l);
			total.set(l, (total.get(l) ?? 0) + dt);
		}
	});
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
