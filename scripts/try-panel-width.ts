/**
 * Opens one JSON file in the extension's side panel and checks the panel page doesn't scroll
 * sideways: a wide table should scroll inside its own box. Lists what sticks out past the
 * panel's right edge when it does.
 *
 *   npm run build:extension
 *   node scripts/try-panel-width.ts [file.json] [panel width]
 *
 * With CHAIN=1 it also prints the positioned elements past the edge and the widest table's
 * ancestors with their overflow, which is how the culprit was found the first time: hidden
 * screen-reader text (`sr-only`, absolutely positioned) in a table's far columns.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { activeTabId, launchExtension } from './lib/extension.ts';

const root = join(import.meta.dirname, '..');
const file =
	process.argv[2]
	?? join(
		root,
		'packages',
		'examples',
		'src',
		'01-tables',
		'25-wide-export.json'
	);
const panelWidth = Number(process.argv[3] ?? 900);
const SITE = 'https://site.test';
const body = readFileSync(file, 'utf8');

const { ctx, worker, extId } = await launchExtension();
try {
	await ctx.route(`${SITE}/**`, (route) =>
		new URL(route.request().url()).pathname === '/data'
			? route.fulfill({ contentType: 'application/json', body })
			: route.fulfill({
					contentType: 'text/html',
					body: `<!doctype html><pre id="out">loading</pre><script>
						fetch('/data').then((r) => r.text()).then(() => (out.textContent = 'loaded'));
					</script>`
				})
	);
	const site = await ctx.newPage();
	await site.goto(`${SITE}/`);
	await site.waitForFunction(
		() => document.getElementById('out')?.textContent === 'loaded'
	);
	const tabId = await activeTabId(worker);

	const panel = await ctx.newPage();
	await panel.setViewportSize({ width: panelWidth, height: 900 });
	await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);
	// Opened after the page loaded: it missed the response until a reload.
	await panel.getByRole('button', { name: 'Reload to capture' }).click();
	await panel.waitForSelector('.au-root *');
	await panel.waitForTimeout(1000);

	const r = await panel.evaluate(() => {
		const limit = document.documentElement.clientWidth;
		const out: string[] = [];
		for (const el of document.querySelectorAll('.au-root *')) {
			const b = el.getBoundingClientRect();
			const parent = el.parentElement?.getBoundingClientRect();
			// Outermost elements past the edge whose parent still fits: where the width comes from.
			if (
				b.width > 0
				&& b.right > limit + 1
				&& parent
				&& parent.right <= limit + 1
			)
				out.push(
					`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 4).join('.')} ${Math.round(b.width)} px`
				);
		}
		return {
			page: document.documentElement.scrollWidth,
			limit,
			out: out.slice(0, 10)
		};
	});
	console.log(`panel: page ${r.page} px in a ${r.limit} px panel`);
	if (process.env.CHAIN)
		console.log(
			await panel.evaluate(() => {
				const limit = document.documentElement.clientWidth;
				const hits: Record<string, number> = {};
				for (const e of document.querySelectorAll('body *')) {
					const pos = getComputedStyle(e).position;
					if (pos === 'static' || pos === 'relative') continue;
					if (e.getBoundingClientRect().right <= limit + 1) continue;
					const k = `${pos} ${e.tagName.toLowerCase()}.${String(e.className).slice(0, 60)}`;
					hits[k] = (hits[k] ?? 0) + 1;
				}
				return `positioned past the edge:\n${Object.entries(hits)
					.map(([k, n]) => `  ${n}× ${k}`)
					.join('\n')}`;
			})
		);
	if (process.env.CHAIN)
		console.log(
			await panel.evaluate(() => {
				const limit = document.documentElement.clientWidth;
				const t = [...document.querySelectorAll('.au-root table')].find(
					(e) => e.getBoundingClientRect().right > limit + 1
				);
				const lines: string[] = [];
				for (
					let e = t as Element | null;
					e && e !== document.body;
					e = e.parentElement
				) {
					const cs = getComputedStyle(e);
					const b = e.getBoundingClientRect();
					lines.push(
						`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)} w=${Math.round(b.width)} sw=${e.scrollWidth} overflow=${cs.overflowX} pos=${cs.position} display=${cs.display}`
					);
				}
				return lines.join('\n');
			})
		);
	if (r.page > r.limit + 1) {
		console.error('the panel page scrolls sideways; past the edge:');
		for (const o of r.out) console.error(`  ${o}`);
		process.exitCode = 1;
	}
} finally {
	await ctx.close();
}
