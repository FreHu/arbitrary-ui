/**
 * Exports a data file with the command line twice, compressed (the default) and with
 * --readable-data, then opens each page from disk with the network off and times it to the given text: five runs unthrottled, five with
 * the CPU 4× slower. Fails on a page error.
 *
 *   npm run build:cli
 *   node scripts/measure-export-open.ts [data file] [text the page shows once loaded]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { median } from './lib/stats.ts';

const root = join(import.meta.dirname, '..');
const data =
	process.argv[2]
	?? join(root, 'packages/examples/src/01-tables/07-huge-table.json');
const loaded = process.argv[3] ?? 'of 100,000';
const out = join(root, '.scratch/claude/export-open');
mkdirSync(out, { recursive: true });

const cli = join(root, 'apps/cli/build/cli.mjs');
const pages = {
	compressed: join(out, 'compressed.html'),
	readable: join(out, 'readable.html')
};
for (const [name, file] of Object.entries(pages))
	execFileSync(process.execPath, [
		cli,
		'export',
		data,
		'-o',
		file,
		'--lang',
		'en',
		...(name === 'readable' ? ['--readable-data'] : [])
	]);

const browser = await chromium.launch();
async function open(file: string, slowdown: number) {
	const context = await browser.newContext({ offline: true });
	const tab = await context.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (e) => errors.push(String(e)));
	if (slowdown > 1)
		await (
			await context.newCDPSession(tab)
		).send('Emulation.setCPUThrottlingRate', { rate: slowdown });
	const t0 = performance.now();
	await tab.goto(pathToFileURL(file).href, { waitUntil: 'commit' });
	await tab.getByText(loaded).first().waitFor({ timeout: 180_000 });
	const seconds = (performance.now() - t0) / 1000;
	await context.close();
	if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
	return Number(seconds.toFixed(2));
}

try {
	const runs = async (file: string, slowdown: number) => {
		const s: number[] = [];
		for (let i = 0; i < 5; i++) s.push(await open(file, slowdown));
		return `${median(s)} s (${Math.min(...s)}–${Math.max(...s)})`;
	};
	for (const [name, file] of Object.entries(pages))
		console.log(
			`${name.padEnd(10)} ${(statSync(file).size / 1e6).toFixed(2)} MB`
				+ `  open, median of 5: ${await runs(file, 1)}  at 4× slower CPU ${await runs(file, 4)}`
		);
	console.log('Unthrottled times are a best case: a 24-core laptop.');
} finally {
	await browser.close();
}
