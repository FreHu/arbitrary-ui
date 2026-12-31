/**
 * Opens a file in the app through the file input with the CPU profiler on, until the table counts
 * every row, and says where the time went: self time by package and by function. With `--paths`,
 * it also prints the calls that lead to the functions named, and how long each path took. The
 * profile is saved beside the file (`<file>.cpuprofile`), for DevTools' Performance panel. With
 * `--read-all`, a file that opens as its first rows (a big Parquet file) opens first, unmeasured,
 * and what is measured is Read all, until the table counts every row.
 *
 *   node scripts/profile-open.ts <file> <rows> [--top 25] [--paths calendar,stringify] [--read-all]   (dev server)
 *
 * The dev server serves each module as its own file, so a function's name and line are the source's.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { openApp, painted, tableShown } from './lib/app.ts';
import { parentsOf, stopProfile, type ProfileNode } from './lib/cpu-profile.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		top: { type: 'string', default: '25' },
		paths: { type: 'string' },
		'read-all': { type: 'boolean' }
	}
});
const top = Number(values.top);
const paths = values.paths?.split(',') ?? [];
const readAll = values['read-all'];
const [file, rowsArg] = positionals;
const rows = Number(rowsArg);
if (!file || !rows) {
	console.error(
		'usage: node scripts/profile-open.ts <file> <rows> [--top n] [--paths a,b]'
	);
	process.exit(2);
}

type Frame = ProfileNode['callFrame'];

const SPECIAL = ['(idle)', '(program)', '(garbage collector)'];

/** Names the package a script belongs to: ours by folder, a dependency by its name. */
function packageOf(url: string): string {
	if (!url) return '(native)';
	const ours = /\/(packages|apps)\/([^/]+)\//.exec(url);
	if (ours) return `${ours[1]}/${ours[2]}`;
	const dep = /\.vite\/deps\/([^/?]+?)(?:-[\w]{8})?\.js/.exec(url);
	if (dep) return `dep:${dep[1]}`;
	return url.replace(/^https?:\/\/[^/]+/, '').slice(0, 60);
}

const where = (f: Frame) =>
	`${f.url.replace(/^.*\//, '').replace(/\?.*$/, '')}:${f.lineNumber + 1}`;

/** Prints a map's largest entries, in ms. */
function print(title: string, m: Map<string, number>, n: number) {
	console.log(`\n${title}`);
	for (const [k, ms] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n))
		console.log(`${String(Math.round(ms)).padStart(7)} ms  ${k}`);
}

const browser = await chromium.launch();
try {
	const { page, cdp } = await openApp(browser);
	await cdp.send('Profiler.enable');
	await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
	const input = page.locator('input[type=file]').first();
	if (readAll) {
		await input.setInputFiles(file);
		await page.locator('.au-part').waitFor({ timeout: 600_000 });
	}
	await cdp.send('Profiler.start');
	const t = Date.now();
	if (readAll) await page.getByRole('button', { name: 'Read all' }).click();
	else await input.setInputFiles(file);
	await tableShown(page, rows, 600_000);
	await painted(page);
	const wall = Date.now() - t;
	const profile = await stopProfile(cdp);
	writeFileSync(`${file}.cpuprofile`, JSON.stringify(profile));

	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const parent = parentsOf(profile);
	const self = new Map<number, number>();
	profile.samples.forEach((id, i) =>
		self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i] / 1000)
	);

	const byPackage = new Map<string, number>();
	const byFunction = new Map<string, number>();
	for (const [id, ms] of self) {
		const f = byId.get(id)!.callFrame;
		const special = SPECIAL.includes(f.functionName);
		const pkg = special ? f.functionName : packageOf(f.url);
		const fn = special
			? f.functionName
			: `${f.functionName || '(anonymous)'}  ${where(f)}`;
		byPackage.set(pkg, (byPackage.get(pkg) ?? 0) + ms);
		byFunction.set(fn, (byFunction.get(fn) ?? 0) + ms);
	}
	console.log(
		`${file}: ${rows.toLocaleString('en')} rows shown after ${wall} ms`
	);
	print('self time by package', byPackage, 20);
	print('self time by function', byFunction, top);

	/** Sums the self time of a node and everything it called. */
	const total = (id: number): number =>
		(self.get(id) ?? 0)
		+ (byId.get(id)!.children ?? []).reduce((s, c) => s + total(c), 0);
	/**
	 * Names the five calls that led to a node, or returns undefined when it sits inside another
	 * call of the same name, whose path counts it already.
	 */
	const pathTo = (id: number, name: string): string | undefined => {
		const chain: string[] = [];
		for (let up = parent.get(id); up !== undefined; up = parent.get(up)) {
			const f = byId.get(up)!.callFrame;
			if (f.functionName === name) return undefined;
			if (chain.length < 5)
				chain.push(`${f.functionName || '(anonymous)'}@${where(f)}`);
		}
		return `< ${chain.join(' < ')}`;
	};
	for (const name of paths) {
		const byPath = new Map<string, number>();
		for (const n of profile.nodes) {
			const key = n.callFrame.functionName === name && pathTo(n.id, name);
			if (key) byPath.set(key, (byPath.get(key) ?? 0) + total(n.id));
		}
		print(
			`${name}, with what it calls, by the calls that lead to it`,
			byPath,
			6
		);
	}
} finally {
	await browser.close();
}
