/**
 * Measures how fast a search can read every string and number of a large document with no index: a
 * substring (case-sensitive and not) and regular expressions, over the parsed tree each time and
 * over a flat array of the values collected once. Runs in node, then in Chromium in a worker and
 * on the page's main thread, at full speed and with the CPU slowed 4×. Prints medians.
 *
 *   node scripts/measure-search.ts [rows]      (default the 100k-row example; a row count repeats it; needs `npm run examples`)
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright';
import { messageOf } from '../packages/core/src/infer/guards.ts';
import { fold } from '../packages/core/src/infer/fold.ts';
import { HUGE_TABLE, loadHugeOrders, repeatOrders } from './lib/huge-table.ts';
import { median } from './lib/stats.ts';

const ROWS = process.argv[2] ? Number(process.argv[2]) : undefined;
const RUNS = 7;

type Timing = { name: string; ms: number[]; hits: number };
type Report = {
	parseMs: number;
	items: number;
	values: number;
	timings: Timing[];
};

/**
 * Parses `text` and times each search `runs` times after a warm-up. Self-contained: it is sent to
 * the browser as source, so it may use nothing from outside itself.
 */
function bench(text: string, runs: number): Report {
	type Test = (s: string) => boolean;
	const now = () => performance.now();
	let t = now();
	const doc: unknown = JSON.parse(text);
	const parseMs = now() - t;

	let items = 0;
	let values = 0;
	const count = (v: unknown) => {
		items++;
		if (typeof v === 'string' || typeof v === 'number') values++;
		else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) count(v[i]);
		else if (v && typeof v === 'object')
			for (const k in v) count((v as Record<string, unknown>)[k]);
	};
	count(doc);

	const walk = (v: unknown, test: Test): number => {
		if (typeof v === 'string') return test(v) ? 1 : 0;
		if (typeof v === 'number') return test(String(v)) ? 1 : 0;
		if (v === null || typeof v !== 'object') return 0;
		let n = 0;
		if (Array.isArray(v))
			for (let i = 0; i < v.length; i++) n += walk(v[i], test);
		else for (const k in v) n += walk((v as Record<string, unknown>)[k], test);
		return n;
	};
	/** Collects each value as text; with `where`, also the object or array holding it and its key there, to point at a hit. */
	const collect = (where: boolean) => {
		const texts: string[] = [];
		const owners: object[] = [];
		const keys: (string | number)[] = [];
		const add = (v: unknown, owner: object | null, key: string | number) => {
			if (typeof v === 'string' || typeof v === 'number') {
				texts.push(typeof v === 'string' ? v : String(v));
				if (where && owner) {
					owners.push(owner);
					keys.push(key);
				}
			} else if (Array.isArray(v)) {
				for (let i = 0; i < v.length; i++) add(v[i], v, i);
			} else if (v && typeof v === 'object') {
				for (const k in v) add((v as Record<string, unknown>)[k], v, k);
			}
		};
		add(doc, null, '');
		return texts;
	};
	const scan = (texts: string[], test: Test) => {
		let n = 0;
		for (let i = 0; i < texts.length; i++) if (test(texts[i])) n++;
		return n;
	};

	const timings: Timing[] = [];
	const time = (name: string, run: () => number) => {
		let hits = run();
		const ms: number[] = [];
		for (let i = 0; i < runs; i++) {
			t = now();
			hits = run();
			ms.push(now() - t);
		}
		timings.push({
			name,
			ms,
			hits
		});
	};
	time('collect values into a flat array', () => collect(false).length);
	time('collect values with where each is', () => collect(true).length);
	const flat = collect(false);

	const ord = /ORD-\d{4}/;
	const vowels = /[aeiou]{2}/;
	const anyCase = /novak/i;
	const tests: [string, Test][] = [
		['"Novak", case-sensitive', (s) => s.includes('Novak')],
		[
			'"novak", any case, toLowerCase',
			(s) => s.toLowerCase().includes('novak')
		],
		['"novak", any case, /novak/i', (s) => anyCase.test(s)],
		['/ORD-\\d{4}/', (s) => ord.test(s)],
		[
			'/ORD-\\d{4}/, "ORD-" checked first',
			(s) => s.includes('ORD-') && ord.test(s)
		],
		['/[aeiou]{2}/ (no fixed text)', (s) => vowels.test(s)]
	];
	for (const [name, test] of tests) {
		time(`tree: ${name}`, () => walk(doc, test));
		time(`flat: ${name}`, () => scan(flat, test));
	}
	return {
		parseMs,
		items,
		values,
		timings
	};
}

function print(title: string, r: Report, bytes: number) {
	console.log(
		`\n${title}: JSON.parse ${Math.round(r.parseMs)} ms, ${r.items.toLocaleString('en')} items, ${r.values.toLocaleString('en')} strings and numbers`
	);
	for (const { name, ms, hits } of r.timings) {
		const m = median(ms);
		const perS = (n: number) => `${(n / m / 1e3).toFixed(1)}M/s`;
		console.log(
			`  ${name.padEnd(52)} ${m.toFixed(1).padStart(7)} ms  items ${perS(r.items).padStart(7)}  values ${perS(r.values).padStart(7)}  ${Math.round(
				bytes / 1e3 / m
			)
				.toString()
				.padStart(5)} MB/s  hits ${hits}`
		);
	}
}

const text = ROWS
	? JSON.stringify(repeatOrders(loadHugeOrders(), ROWS))
	: readFileSync(HUGE_TABLE, 'utf8');
const bytes = Buffer.byteLength(text);
console.log(
	`${ROWS ? `${ROWS.toLocaleString('en')} rows` : HUGE_TABLE}: ${(bytes / 1e6).toFixed(1)} MB`
);

print('node', bench(text, RUNS), bytes);

{
	// The app's own folding (accents, width, full case folding) costs too much to run per search: once, into a cache.
	const doc = JSON.parse(text) as Record<string, unknown>[];
	const flat: string[] = [];
	for (const row of doc)
		for (const k in row) {
			const v = row[k];
			if (typeof v === 'string' || typeof v === 'number') flat.push(String(v));
		}
	let t = performance.now();
	const folded = flat.map(fold);
	const foldMs = performance.now() - t;
	const q = fold('novak');
	const ms: number[] = [];
	let hits = 0;
	for (let i = 0; i < RUNS; i++) {
		t = performance.now();
		hits = 0;
		for (const s of folded) if (s.includes(q)) hits++;
		ms.push(performance.now() - t);
	}
	console.log(
		`  fold every value once (the app's search folding)   ${Math.round(foldMs).toString().padStart(7)} ms\n  then "novak" over the folded values               ${median(ms).toFixed(1).padStart(7)} ms  hits ${hits}`
	);
}

// Served from here rather than through Playwright's routing, whose pipe can't carry 200 MB.
const server = createServer((req, res) => {
	const data = req.url === '/data.json';
	res.writeHead(200, {
		'content-type': data ? 'application/json' : 'text/html'
	});
	res.end(data ? text : '<!doctype html><title>probe</title>');
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const browser = await chromium.launch();
// CDP's CPU throttling slows the page's main thread and not its workers (a throttled worker
// measures as fast as an unthrottled one), so the main thread stands in for a slow device's worker.
const cases = [
	[1, 'worker'],
	[1, 'main thread'],
	[4, 'main thread']
] as const;
try {
	for (const [slowdown, where] of cases) {
		const title = `Chromium, ${where}, ${slowdown === 1 ? 'CPU at full speed' : `CPU throttled ${slowdown}×`}`;
		const page = await browser.newPage();
		await page.goto(origin);
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
		try {
			const report = await page.evaluate(
				async ({ src, runs, where }) => {
					const buffer = await (await fetch('/data.json')).arrayBuffer();
					if (where === 'main thread') {
						const run = new Function(`return (${src})`)() as typeof bench;
						return run(new TextDecoder().decode(buffer), runs);
					}
					const worker = new Worker(
						URL.createObjectURL(
							new Blob(
								[
									`const bench = ${src};\nonmessage = (e) => postMessage(bench(new TextDecoder().decode(e.data), ${runs}));`
								],
								{ type: 'text/javascript' }
							)
						)
					);
					return new Promise<Report>((resolve) => {
						worker.onmessage = (e) => {
							worker.terminate();
							resolve(e.data as Report);
						};
						worker.postMessage(buffer, [buffer]);
					});
				},
				{
					src: bench.toString(),
					runs: RUNS,
					where
				}
			);
			print(title, report, bytes);
		} catch (e) {
			console.log(`\n${title}: failed, ${messageOf(e).split('\n')[0]}`);
		}
		await page.close().catch(() => {});
	}
} finally {
	await browser.close();
	server.close();
}
