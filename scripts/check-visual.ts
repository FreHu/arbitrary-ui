/**
 * Screenshots every example the sidebar offers and the landing page, and compares them against a
 * baseline, to catch layouts that break while the styling changes. It flags what changed and by
 * how much; a person decides which changes matter.
 *
 *   node scripts/check-visual.ts baseline [filter]   # writes screenshots/visual/baseline/
 *   node scripts/check-visual.ts compare [filter]    # writes current/, diff/ and report.html
 *
 * A filter runs only the shots whose name contains it (`tables`, `dark-1400`). Each page is shot
 * light and dark at 1400×900 and light at 390×844, grown to show what its scrolling panes hold,
 * up to MAX_HEIGHT. Animations, transitions and carets are off and the clock is fixed, so a
 * compare with no code change reports nothing. A pixel counts as changed when a channel moved by
 * more than TOLERANCE; a shot whose size changed counts the area only one of them covers as changed.
 * The ~20 MB huge-table example is skipped. Needs the dev server (`npm run dev`).
 */
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page, type Request } from 'playwright';
import { APP_URL, painted } from './lib/app.ts';
import { messageOf } from '../packages/core/src/infer/guards.ts';
import { screenshotDir } from './lib/screenshot-dir.ts';
import { fileStem } from '../packages/core/src/input/file-name.ts';

const OUT = screenshotDir('visual');
const MAX_HEIGHT = 4000;
/** Sets the per-channel difference (0–255) under which a pixel counts as the same: rounding, not a change. */
const TOLERANCE = 8;
const WORKERS = Number(process.env.WORKERS ?? 6);
const FIXED_TIME = new Date('2026-06-15T10:00:00Z');
/** Sets how long nothing may change, in the DOM or on the network, before a page counts as drawn. */
const QUIET = 400;
const SETTLE_CAP = 20_000;
/** Sets how long a request in flight holds the wait (see `settled`). */
const STUCK = 3000;

const VARIANTS = [
	{
		mode: 'light',
		width: 1400,
		height: 900
	},
	{
		mode: 'dark',
		width: 1400,
		height: 900
	},
	{
		mode: 'light',
		width: 390,
		height: 844
	}
] as const;

interface Shot {
	name: string;
	url: string;
	/** Names the example the app must say it opened; undefined for the landing page. */
	example?: string;
	variant: (typeof VARIANTS)[number];
}

/**
 * Turns off everything that moves on its own: animations, transitions, carets, and Monaco's scrollbar
 * sliders, which show for a while after the editor scrolls and are caught on or off at random.
 */
const STILL_CSS = `*, *::before, *::after {
	animation: none !important;
	transition: none !important;
	caret-color: transparent !important;
}
.monaco-editor .cursors-layer,
.monaco-scrollable-element > .scrollbar > .slider { visibility: hidden !important; }`;

/** Matches a file the examples' lists take as an example; a sidecar beside one is none. */
const EXAMPLE_FILE = /\.(?:json|yaml|csv|tsv|log|jsonl|ndjson|xml|md)$/;
const SIDECAR = /(?:\.hints|\.labels|\.schema|^labels)\.json$/;

/**
 * Lists the examples the app offers, read from their folders as packages/examples' and each
 * plugin's `examples/index.ts` glob them: [category folder, id], in the order the app lists them.
 * The app's own also has folder examples, a folder of files opened together.
 */
function listExamples(): [string, string][] {
	const packages = join(import.meta.dirname, '..', 'packages');
	const roots = [
		{ dir: join(packages, 'examples', 'src'), folders: true },
		...readdirSync(packages)
			.map((p) => join(packages, p, 'src', 'examples'))
			.filter((dir) => existsSync(dir))
			.map((dir) => ({ dir, folders: false }))
	];
	const list = roots.flatMap(({ dir, folders }) =>
		readdirSync(dir, { withFileTypes: true })
			.filter((c) => c.isDirectory() && /^\d+-/.test(c.name))
			.flatMap((c) =>
				readdirSync(join(dir, c.name), { withFileTypes: true })
					.filter((e) =>
						e.isDirectory()
							? folders
							: EXAMPLE_FILE.test(e.name) && !SIDECAR.test(e.name)
					)
					.map((e): [string, string] => [
						c.name,
						e.isDirectory() ? e.name : fileStem(e.name)
					])
			)
	);
	if (!list.length) throw new Error('Found no examples in packages/');
	return list.sort(
		([a, x], [b, y]) => a.localeCompare(b) || x.localeCompare(y)
	);
}

function shotsFor(examples: [string, string][]): Shot[] {
	const pages = [
		{ name: '00-landing', url: new URL('/', APP_URL).href },
		...examples
			.filter(([, id]) => !id.includes('huge-table'))
			.map(([category, id]) => ({
				name: `${category}.${id}`,
				url: `${APP_URL}?example=${encodeURIComponent(id)}`,
				example: id
			}))
	];
	return pages.flatMap((p) =>
		VARIANTS.map((variant) => ({
			...p,
			name: `${p.name}.${variant.mode}-${variant.width}`,
			variant
		}))
	);
}

/** Counts, in the page, its DOM changes (see `settled`); the page's clock is fixed, so no times. */
function countChanges() {
	const w = window as unknown as { changes: number };
	w.changes = 0;
	new MutationObserver(() => w.changes++).observe(document, {
		subtree: true,
		childList: true,
		attributes: true,
		characterData: true
	});
}

/** Tracks when the page's last request started or ended, and those started recently and still in flight. */
function trackRequests(page: Page) {
	const net = { last: performance.now(), pending: new Map<Request, number>() };
	const end = (r: Request) => {
		net.pending.delete(r);
		net.last = performance.now();
	};
	page.on('request', (r) => {
		net.pending.set(r, performance.now());
		net.last = performance.now();
	});
	page.on('requestfinished', end);
	page.on('requestfailed', end);
	return net;
}

/**
 * Waits until the page has stopped changing: no DOM change and no request started or ended for
 * QUIET ms, none started in the last STUCK ms still in flight, fonts loaded, then a frame painted.
 * Playwright reports some of a page's module requests as never finishing once its clock is set,
 * though the page has them: an older one in flight doesn't hold the wait. Gives up after SETTLE_CAP.
 */
async function settled(page: Page, net: ReturnType<typeof trackRequests>) {
	const start = performance.now();
	let changes = -1;
	let since = start;
	let quiet = false;
	while (performance.now() - start < SETTLE_CAP) {
		const now = performance.now();
		const count = await page.evaluate(
			() => (window as unknown as { changes: number }).changes
		);
		if (count !== changes) [changes, since] = [count, now];
		const loading = [...net.pending.values()].some((t) => now - t < STUCK);
		if (!loading && now - since >= QUIET && now - net.last >= QUIET) {
			quiet = true;
			break;
		}
		await new Promise((r) => setTimeout(r, 50));
	}
	await page.evaluate(() => document.fonts.ready);
	await painted(page);
	return quiet;
}

/** Measures how much taller the viewport would have to be to show all its tallest scrolling pane holds. */
const hiddenHeight = (page: Page) =>
	page.evaluate(() => {
		let most = 0;
		const root = document.scrollingElement!;
		for (const el of [root, ...document.querySelectorAll('body *')]) {
			if (el.clientHeight < 200) continue;
			if (el !== root && !/auto|scroll/.test(getComputedStyle(el).overflowY))
				continue;
			most = Math.max(most, el.scrollHeight - el.clientHeight);
		}
		return most;
	});

async function take(browser: Browser, shot: Shot, dir: string) {
	const { mode, width, height } = shot.variant;
	const context = await browser.newContext({
		viewport: { width, height },
		colorScheme: mode,
		deviceScaleFactor: 1,
		locale: 'en-US',
		timezoneId: 'UTC'
	});
	await context.clock.setFixedTime(FIXED_TIME);
	await context.addInitScript(countChanges);
	const page = await context.newPage();
	const net = trackRequests(page);
	try {
		await page.goto(shot.url);
		await page.addStyleTag({ content: STILL_CSS });
		let quiet = await settled(page, net);
		if (shot.example && !new URL(page.url()).searchParams.get('example'))
			throw new Error(`the app didn't open example ${shot.example}`);
		const grow = await hiddenHeight(page);
		if (grow > 0) {
			await page.setViewportSize({
				width,
				height: Math.min(height + grow, MAX_HEIGHT)
			});
			quiet = (await settled(page, net)) && quiet;
		}
		if (!quiet)
			console.log(
				`  ${shot.name} kept changing for ${SETTLE_CAP / 1000} s; shot as it was`
			);
		await page.screenshot({
			path: join(dir, `${shot.name}.png`),
			animations: 'disabled',
			caret: 'hide'
		});
	} finally {
		await context.close();
	}
}

async function shootAll(browser: Browser, shots: Shot[], dir: string) {
	mkdirSync(dir, { recursive: true });
	const queue = [...shots];
	const failed: string[] = [];
	let done = 0;
	await Promise.all(
		Array.from({ length: WORKERS }, async () => {
			for (let s = queue.shift(); s; s = queue.shift()) {
				try {
					await take(browser, s, dir);
				} catch (e) {
					failed.push(s.name);
					console.error(`  failed ${s.name}: ${messageOf(e).split('\n')[0]}`);
				}
				if (++done % 25 === 0) console.log(`  ${done}/${shots.length}`);
			}
		})
	);
	return failed;
}

interface Result {
	name: string;
	/** Share of pixels changed, 0–1; 1 when one side is missing. */
	share: number;
	changed: number;
	note: string;
}

/** Runs in the page: compares two PNGs, returns the count changed and a diff image if any. */
async function diffInPage({
	before,
	after,
	tolerance
}: {
	before: string;
	after: string;
	tolerance: number;
}) {
	const pixels = async (src: string) => {
		const bitmap = await createImageBitmap(await (await fetch(src)).blob());
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(bitmap, 0, 0);
		return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
	};
	const [a, b] = await Promise.all([pixels(before), pixels(after)]);
	const w = Math.max(a.width, b.width);
	const h = Math.max(a.height, b.height);
	const out = new ImageData(w, h);
	let changed = 0;
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const o = (y * w + x) * 4;
			const inA = x < a.width && y < a.height;
			const inB = x < b.width && y < b.height;
			const ia = (y * a.width + x) * 4;
			const ib = (y * b.width + x) * 4;
			let differs = inA !== inB;
			if (inA && inB)
				for (let c = 0; c < 3 && !differs; c++)
					differs = Math.abs(a.data[ia + c] - b.data[ib + c]) > tolerance;
			if (differs) {
				changed++;
				out.data.set([255, 0, 64, 255], o);
			} else {
				// The baseline, greyed and faded, so the red reads against it.
				const g = (a.data[ia] + a.data[ia + 1] + a.data[ia + 2]) / 3;
				const v = 200 + g * 0.2;
				out.data.set([v, v, v, 255], o);
			}
		}
	let diff = '';
	if (changed) {
		const canvas = new OffscreenCanvas(w, h);
		canvas.getContext('2d')!.putImageData(out, 0, 0);
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		const bytes = new Uint8Array(await blob.arrayBuffer());
		let s = '';
		for (let i = 0; i < bytes.length; i += 0x8000)
			s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		diff = btoa(s);
	}
	return {
		changed,
		total: w * h,
		sizes: [`${a.width}×${a.height}`, `${b.width}×${b.height}`],
		diff
	};
}

async function compare(browser: Browser, names: string[]): Promise<Result[]> {
	const diffDir = join(OUT, 'diff');
	rmSync(diffDir, { recursive: true, force: true });
	mkdirSync(diffDir, { recursive: true });
	const page = await browser.newPage();
	const dataUrl = (file: string) =>
		`data:image/png;base64,${readFileSync(file).toString('base64')}`;
	const results: Result[] = [];
	for (const name of names) {
		const before = join(OUT, 'baseline', `${name}.png`);
		const after = join(OUT, 'current', `${name}.png`);
		if (!existsSync(before) || !existsSync(after)) {
			results.push({
				name,
				share: 1,
				changed: 0,
				note: existsSync(after) ? 'no baseline' : 'not shot now'
			});
			continue;
		}
		const r = await page.evaluate(diffInPage, {
			before: dataUrl(before),
			after: dataUrl(after),
			tolerance: TOLERANCE
		});
		if (r.diff)
			writeFileSync(
				join(diffDir, `${name}.png`),
				Buffer.from(r.diff, 'base64')
			);
		results.push({
			name,
			share: r.changed / r.total,
			changed: r.changed,
			note:
				r.sizes[0] === r.sizes[1] ? r.sizes[0] : `${r.sizes[0]} → ${r.sizes[1]}`
		});
	}
	await page.close();
	return results.sort(
		(x, y) => y.share - x.share || x.name.localeCompare(y.name)
	);
}

const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

const escape = (s: string) =>
	s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function report(results: Result[]) {
	const changed = results.filter((r) => r.share > 0);
	const same = results.filter((r) => r.share === 0);
	const img = (dir: string, name: string) =>
		`<a href="${dir}/${encodeURIComponent(name)}.png"><img loading="lazy" src="${dir}/${encodeURIComponent(name)}.png" alt="${dir}"></a>`;
	const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Visual check</title>
<style>
body { font: 14px system-ui, sans-serif; margin: 16px; background: #fff; color: #222; }
h2 { font-size: 15px; margin: 32px 0 8px; }
.row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.row img { width: 100%; border: 1px solid #ccc; display: block; }
.cap { color: #666; font-size: 12px; }
</style></head><body>
<h1>Visual check</h1>
<p>${changed.length} of ${results.length} shots changed. Columns: baseline, current, changed pixels in red. A pixel counts as changed when a colour channel moved by more than ${TOLERANCE}/255.</p>
${changed
	.map(
		(
			r
		) => `<h2>${percent(r.share)} · ${escape(r.name)} <span class="cap">${r.changed} px · ${escape(r.note)}</span></h2>
<div class="row">${img('baseline', r.name)}${img('current', r.name)}${r.changed ? img('diff', r.name) : ''}</div>`
	)
	.join('\n')}
<h2>Unchanged</h2>
<p class="cap">${same.map((r) => escape(r.name)).join('<br>') || 'none'}</p>
</body></html>`;
	writeFileSync(join(OUT, 'report.html'), html);
}

const [command, filter = ''] = process.argv.slice(2);
if (command !== 'baseline' && command !== 'compare') {
	console.error(
		'Usage: node scripts/check-visual.ts baseline|compare [filter]'
	);
	process.exit(2);
}
const started = performance.now();
const browser = await chromium.launch();
try {
	const shots = shotsFor(listExamples()).filter((s) =>
		s.name.toLowerCase().includes(filter.toLowerCase())
	);
	const dir = join(OUT, command === 'baseline' ? 'baseline' : 'current');
	// A full run starts clean, so an example that is gone leaves no shot behind.
	if (!filter) rmSync(dir, { recursive: true, force: true });
	console.log(`${shots.length} shots into ${dir}`);
	const failed = await shootAll(browser, shots, dir);
	if (command === 'compare') {
		const taken = new Set(shots.map((s) => s.name));
		const baseline = existsSync(join(OUT, 'baseline'))
			? readdirSync(join(OUT, 'baseline')).map((f) => f.replace(/\.png$/, ''))
			: [];
		const names = [
			...new Set([
				...taken,
				...baseline.filter(
					(n) => !filter || n.toLowerCase().includes(filter.toLowerCase())
				)
			])
		];
		const results = await compare(browser, names);
		for (const r of results)
			console.log(`${percent(r.share).padStart(8)}  ${r.name}  ${r.note}`);
		report(results);
		const changed = results.filter((r) => r.share > 0).length;
		console.log(
			`${changed} of ${results.length} shots changed; ${join(OUT, 'report.html')}`
		);
	}
	if (failed.length)
		console.log(`${failed.length} shots failed: ${failed.join(', ')}`);
	console.log(`${((performance.now() - started) / 1000).toFixed(0)} s`);
} finally {
	await browser.close();
}
