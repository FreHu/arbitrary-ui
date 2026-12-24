/**
 * Drives Chrome on an Android phone plugged in over USB: the real browser on the real CPU, not
 * desktop emulation. adb (Android's debugging bridge) tunnels the phone's localhost ports to this
 * machine's servers and this machine's port 9222 to Chrome's DevTools; Playwright attaches there.
 *
 *   node scripts/phone.ts connect [port…]              tunnels the ports (default 5317), checks Chrome answers
 *   node scripts/phone.ts probe <url>                  console errors, overflow, small tap targets, a screenshot
 *   node scripts/phone.ts load <url> [runs] [--cold]   times loads: first text, largest paint, load event, bytes
 *   node scripts/phone.ts shot [name]                  screenshot of the phone's screen
 *
 * `--cold` turns the tab's HTTP cache and service worker off for its loads, so every file comes
 * over the wire; without it, loads are repeat visits. Each `load` first runs once uncounted, which
 * warms the cache and lets Vite's dev server finish optimizing dependencies (it reloads the page
 * when it does). Screenshots go to `screenshots/phone/`.
 *
 * On a localhost address, `probe` and `load` dismiss the notice about a missing license key for good,
 * so it is in none of their pictures, nor in a `shot` of a page loaded after them.
 *
 * The dev server must listen on 127.0.0.1: adb's tunnel connects over IPv4, and Vite on Windows
 * listens on `[::1]` only by default. `npm run dev:phone` starts it that way.
 *
 * Android Chrome doesn't paint background tabs, so a screenshot or timing of one hangs or comes
 * out blank. Every command opens its URL through an Android intent, which brings the tab to front.
 *
 * Baseline, 2026-12-24, Motorola Edge 50 Fusion, Android 16, Chrome 159. Median time to first text of
 * 5 loads. The dev server and the build (`vite preview`), both of e9654ad5, ran over USB. The live site
 * was 0.19.0, over the phone's weak Wi-Fi (-74 dBm). The phone was at 100 % on the charger, 28–30 °C, with
 * no thermal throttling.
 *
 *                       landing warm  landing cold  app warm   app cold
 *   dev server (USB)     183 ms        149 ms       3160 ms    3619 ms   29 MB, 1143 requests
 *   build (USB)          156           219           268        854      1.3 MB, 138 requests
 *   live (Wi-Fi)         272           379           529       1076      1.3 MB, 137 requests
 *
 * The bytes and requests are the app's cold load. The dev server's app costs about 3 s over the build:
 * it serves every module as its own file. A cold load here reuses open connections, so a reader's first
 * visit pays DNS and TLS on top.
 *
 * `load` repeats its loads in one tab, where Chrome still holds the compiled code. A new tab, as a reader
 * opens one, takes about twice as long: the build's app shows its first text after 610 ms, live after
 * 690 ms. The attached DevTools also slow a page whose script is one large inline file, as an exported
 * page is, by about 250 ms.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { screenshotDir } from './lib/screenshot-dir.ts';
import { summary } from './lib/stats.ts';

const DEVTOOLS_PORT = 9222;
const DEVTOOLS = `http://127.0.0.1:${DEVTOOLS_PORT}`;
const SHOTS = screenshotDir('phone');

/** Finds adb: `ADB`, then the PATH, then where Android Studio and winget install it. */
function findAdb(): string {
	if (process.env.ADB) return process.env.ADB;
	if (spawnSync('adb', ['version']).status === 0) return 'adb';
	const local = process.env.LOCALAPPDATA ?? '';
	const studio = join(local, 'Android', 'Sdk', 'platform-tools', 'adb.exe');
	if (existsSync(studio)) return studio;
	const winget = join(local, 'Microsoft', 'WinGet', 'Packages');
	const pkg = existsSync(winget)
		? readdirSync(winget).find((d) => d.startsWith('Google.PlatformTools'))
		: undefined;
	const found = pkg && join(winget, pkg, 'platform-tools', 'adb.exe');
	if (found && existsSync(found)) return found;
	fail(
		'adb not found. Install it (winget install Google.PlatformTools), or set ADB to its path.'
	);
}

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

const ADB = findAdb();
const adb = (...args: string[]) =>
	execFileSync(ADB, args, {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe']
	});

/** Checks one phone is attached and has allowed this computer to debug it. */
function checkDevice() {
	const lines = adb('devices', '-l')
		.split('\n')
		.slice(1)
		.filter((l) => l.trim());
	if (lines.some((l) => /\bunauthorized\b/.test(l)))
		fail('The phone has not allowed USB debugging: unlock it and tap Allow.');
	const ready = lines.filter((l) => /\sdevice\s/.test(l));
	if (ready.length === 0)
		fail(
			'No phone found. Turn on Developer options (tap Build number 7 times), then USB debugging, and replug.'
		);
	if (ready.length > 1)
		fail('More than one device attached: set ANDROID_SERIAL to pick one.');
	return ready[0].match(/model:(\S+)/)?.[1] ?? 'phone';
}

/** Says whether something answers HTTP at `url` within a few seconds. */
async function answers(url: string) {
	try {
		await fetch(url, { signal: AbortSignal.timeout(3000) });
		return true;
	} catch {
		return false;
	}
}

async function connect(ports: number[]) {
	const model = checkDevice();
	for (const port of ports) {
		adb('reverse', `tcp:${port}`, `tcp:${port}`);
		if (!(await answers(`http://127.0.0.1:${port}/`)))
			console.warn(
				(await answers(`http://[::1]:${port}/`))
					? `:${port} listens on [::1] only, which the tunnel can't reach. Restart it with npm run dev:phone.`
					: `Nothing answers on :${port} yet; the phone's localhost:${port} reaches it once it does.`
			);
	}
	adb(
		'forward',
		`tcp:${DEVTOOLS_PORT}`,
		'localabstract:chrome_devtools_remote'
	);
	if (!(await answers(`${DEVTOOLS}/json/version`))) {
		// Chrome answers DevTools only while it runs in front; bring it there.
		adb(
			'shell',
			'am',
			'start',
			'-n',
			'com.android.chrome/com.google.android.apps.chrome.Main'
		);
		if (!(await answers(`${DEVTOOLS}/json/version`)))
			fail(
				'Chrome on the phone does not answer: open it and run connect again.'
			);
	}
	console.log(
		`${model}: localhost:${ports.join(', ')} tunnelled, Chrome on ${DEVTOOLS}`
	);
}

/** Opens `url` in the phone's Chrome through an intent, which puts its tab in front, and attaches to that tab. */
async function openInFront(
	context: BrowserContext,
	url: string
): Promise<Page> {
	const opened = context
		.waitForEvent('page', { timeout: 10_000 })
		.catch(() => undefined);
	adb(
		'shell',
		'am',
		'start',
		'-a',
		'android.intent.action.VIEW',
		'-d',
		`'${url}'`,
		'com.android.chrome'
	);
	// Chrome opens a new tab, or brings back one already showing the URL.
	const page =
		(await opened) ?? context.pages().findLast((p) => p.url() === url);
	if (!page) fail(`Opened ${url}, but no tab shows it.`);
	await page.waitForLoadState('load');
	return page;
}

/** Dismisses the app's notice about a missing license key, as its Dismiss button does; run before the page's own code. */
const NO_LICENSE_NOTICE = `localStorage.setItem('arbitrary-ui:license-notice', 'no-key')`;

/** Has a localhost page load without the notice about a missing license key from its next load on; tells whether it is one. */
async function withoutLicenseNotice(page: Page, url: string) {
	const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
	if (local) await page.addInitScript(NO_LICENSE_NOTICE);
	return local;
}

/**
 * Records, from inside the page, when text first reaches a painted frame and the latest
 * largest-contentful-paint. A frame callback only runs for a tab that paints.
 */
const MARKS = `(() => {
	// The default buffer holds 250 entries; the dev server alone serves more files than that.
	performance.setResourceTimingBufferSize(100000);
	const tick = () => {
		if (document.body?.innerText.trim()) window.__phoneFirstText = performance.now();
		else requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
	new PerformanceObserver((list) => {
		for (const e of list.getEntries()) window.__phoneLcp = e.startTime;
	}).observe({ type: 'largest-contentful-paint', buffered: true });
})()`;

type Load = {
	firstText: number;
	lcp: number;
	load: number;
	kb: number;
	requests: number;
};

/** Loads `url` in `page` once and reads the marks; retries once when a dev-server reload interrupts it. */
async function timeLoad(page: Page, url: string, retry = true): Promise<Load> {
	try {
		await page.goto(url, { waitUntil: 'load' });
		await page.waitForFunction(() => '__phoneFirstText' in window, null, {
			timeout: 60_000
		});
		await page.waitForTimeout(1000);
		return await page.evaluate(() => {
			const w = window as unknown as {
				__phoneFirstText: number;
				__phoneLcp?: number;
			};
			const nav = performance.getEntriesByType(
				'navigation'
			)[0] as PerformanceNavigationTiming;
			const files = performance.getEntriesByType(
				'resource'
			) as PerformanceResourceTiming[];
			const bytes = files.reduce(
				(sum, f) => sum + f.transferSize,
				nav.transferSize
			);
			return {
				firstText: Math.round(w.__phoneFirstText),
				lcp: Math.round(w.__phoneLcp ?? NaN),
				load: Math.round(nav.loadEventEnd),
				kb: Math.round(bytes / 1024),
				requests: files.length + 1
			};
		});
	} catch (e) {
		if (retry && /context was destroyed|navigation/i.test(String(e)))
			return timeLoad(page, url, false);
		throw e;
	}
}

async function load(url: string, runs: number, cold: boolean) {
	const browser = await chromium.connectOverCDP(DEVTOOLS);
	try {
		const page = await openInFront(browser.contexts()[0], url);
		await withoutLicenseNotice(page, url);
		await page.addInitScript(MARKS);
		const cdp = await page.context().newCDPSession(page);
		await timeLoad(page, url);
		if (cold) {
			await cdp.send('Network.enable');
			await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
			await cdp.send('Network.setBypassServiceWorker', { bypass: true });
		}
		const results: Load[] = [];
		for (let i = 0; i < runs; i++) {
			const r = await timeLoad(page, url);
			results.push(r);
			console.log(
				`run ${i + 1}: first text ${r.firstText} ms, LCP ${r.lcp} ms, load ${r.load} ms, ${r.kb} KB over ${r.requests} requests`
			);
		}
		if (cold) {
			await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
			await cdp.send('Network.setBypassServiceWorker', { bypass: false });
		}
		const col = (k: keyof Load) => results.map((r) => r[k]);
		console.log(
			`${url} ${cold ? 'cold' : 'warm'}, median (min–max) of ${runs}:\n`
				+ `  first text ${summary(col('firstText'), ' ms')}\n`
				+ `  LCP        ${summary(col('lcp'), ' ms')}\n`
				+ `  load       ${summary(col('load'), ' ms')}\n`
				+ `  transfer   ${summary(col('kb'), ' KB')}, ${summary(col('requests'))} requests`
		);
	} finally {
		await browser.close();
	}
}

function shot(name: string) {
	mkdirSync(SHOTS, { recursive: true });
	const file = join(SHOTS, `${name}.png`);
	writeFileSync(
		file,
		execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })
	);
	return file;
}

async function probe(url: string) {
	const browser = await chromium.connectOverCDP(DEVTOOLS);
	try {
		const context = browser.contexts()[0];
		const logs: string[] = [];
		context.on('console', (m) => {
			if (m.type() === 'error' || m.type() === 'warning')
				logs.push(`${m.type()}: ${m.text()}`);
		});
		context.on('weberror', (e) => logs.push(`uncaught: ${e.error().message}`));
		const page = await openInFront(context, url);
		if (await withoutLicenseNotice(page, url)) {
			logs.length = 0;
			await page.reload();
		}
		await page.waitForFunction(() => document.body?.innerText.trim(), null, {
			timeout: 60_000
		});
		await page.waitForTimeout(1000);
		const report = await page.evaluate(() => {
			const width = document.documentElement.clientWidth;
			const label = (el: Element) =>
				`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`;
			const boxes = [...document.querySelectorAll('body *')].map((el) => ({
				el,
				r: el.getBoundingClientRect()
			}));
			return {
				url: location.href,
				viewport: `${innerWidth}×${innerHeight} CSS px at ${devicePixelRatio}×`,
				overflow: boxes
					.filter(({ r }) => r.right > width + 1)
					.slice(0, 10)
					.map(({ el, r }) => `${label(el)} ends at ${Math.round(r.right)} px`),
				// 40 px rather than the 48 px Android's guideline asks for, to list only the clear misses.
				smallTargets: boxes
					.filter(({ el }) =>
						el.matches('a, button, input, select, [role=button], [role=tab]')
					)
					.filter(
						({ r }) =>
							r.width > 0 && r.height > 0 && (r.width < 40 || r.height < 40)
					)
					.slice(0, 20)
					.map(
						({ el, r }) =>
							`${label(el)} ${Math.round(r.width)}×${Math.round(r.height)}`
					)
			};
		});
		console.log(JSON.stringify({ ...report, logs }, null, 2));
		console.log(
			`screenshot: ${shot(new URL(url).pathname.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home')}`
		);
	} finally {
		await browser.close();
	}
}

const [command, ...args] = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith('--'));
if (command === 'connect')
	await connect(positional.length ? positional.map(Number) : [5317]);
else if (command === 'probe' && positional[0]) await probe(positional[0]);
else if (command === 'load' && positional[0])
	await load(
		positional[0],
		Number(positional[1] ?? 5),
		args.includes('--cold')
	);
else if (command === 'shot') console.log(shot(positional[0] ?? 'screen'));
else
	fail(
		'Usage: node scripts/phone.ts connect [port…] | probe <url> | load <url> [runs] [--cold] | shot [name]'
	);
