/**
 * Tries exported pages and the web app in Safari on an iPhone simulator, and writes pictures and a
 * summary. The "iPhone" workflow runs it on GitHub's Macs; it needs macOS with Xcode, and
 * `sudo safaridriver --enable` once.
 *
 *   node scripts/iphone.ts <site folder> <out folder>     the site is what scripts/iphone/pages.ts wrote
 */
import {
	appendFileSync,
	mkdirSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';
import { checkPages } from './iphone/checks.ts';
import {
	boot,
	driverMissesIos,
	pickIphone,
	simctl,
	withPhoneSafari,
	type DeviceList
} from './iphone/simulator.ts';
import { serve } from './iphone/site.ts';
import { NOT_TRIED, summary, type Result } from './iphone/summary.ts';
import { fillClipboard, putInFiles, runUiTests } from './iphone/ui-tests.ts';

const [siteDir, outDir] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node scripts/iphone.ts <site> <out>');
const site = resolve(siteDir);
const out = resolve(outDir);
mkdirSync(out, { recursive: true });

const phone = pickIphone(
	JSON.parse(await simctl(['list', 'devices', 'available', '-j'])) as DeviceList
);
const { canPaste } = JSON.parse(
	readFileSync(join(site, 'site.json'), 'utf8')
) as { canPaste: boolean };
const title = `Safari on ${phone.name}, iOS ${phone.ios} (simulator)`;
console.log(title);

const pages = await serve(join(site, 'pages'), 4180);
const app = await serve(join(site, 'app'), 4181);
const results: Result[] = [];

/** Does one step around the checks; one that fails is a failed line in the summary, not the end. */
async function step<T>(name: string, run: () => Promise<T>) {
	try {
		return await run();
	} catch (e) {
		console.error(e);
		results.push({ name, outcome: 'failed', note: String(e) });
		return undefined;
	}
}

try {
	await boot(phone.udid);
	const checked = await step('Safari takes a WebDriver session', () =>
		withPhoneSafari(phone.udid, (safari) =>
			checkPages(
				{
					safari,
					picture: async (name) => {
						const file = join(out, `${name.replace(/[^\w -]+/g, '')}.png`);
						await simctl(['io', phone.udid, 'screenshot', file]);
					},
					appearance: async (mode) => {
						await simctl(['ui', phone.udid, 'appearance', mode]);
					}
				},
				pages.url,
				app.url
			)
		).catch((e: unknown): Result[] => {
			if (!driverMissesIos(phone.ios, e)) throw e;
			return [
				{
					name: 'The checks of exported pages and the app through WebDriver',
					outcome: 'not tried',
					note: `safaridriver finds no simulator with iOS ${phone.ios}; the finger tests are what tells here`
				}
			];
		})
	);
	if (checked) results.push(...checked);
	await step('The Files app takes files', () =>
		putInFiles(
			phone.udid,
			[
				'prices',
				'report',
				'compared',
				'orders',
				'damaged',
				'plain',
				'noscript'
			].map((name) => join(site, 'pages', `${name}.html`))
		)
	);
	const filled = await step('simctl fills the clipboard', () =>
		fillClipboard(phone.udid, '[{"city":"Ostrava"}]')
	);
	if (filled === false)
		results.push({ name: 'simctl fills the clipboard', outcome: 'failed' });
	// After the session has ended: a touch on a Safari under WebDriver would interrupt it.
	const tested = await step('The UI tests run', () =>
		runUiTests({
			udid: phone.udid,
			pages: pages.url,
			app: app.url,
			out,
			canPaste
		})
	);
	if (tested) results.push(...tested);
} catch (e) {
	// The simulator didn't boot: nothing after it was tried.
	console.error(e);
	results.push({
		name: 'The iPhone starts',
		outcome: 'failed',
		note: String(e)
	});
} finally {
	results.push(...NOT_TRIED);
	const text = summary(title, results);
	writeFileSync(join(out, 'summary.md'), text);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
	pages.stop();
	app.stop();
}
if (results.some((r) => r.outcome === 'failed')) process.exitCode = 1;
