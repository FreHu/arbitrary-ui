/**
 * Opens every level of the ten-levels-deep example (each nested column's menu → Expand), then
 * switches to another example and fails if the switch takes long. It once never finished: an
 * effect's write started Svelte's walk over the deriveds below it, which visits a derived once
 * per path to it (see `inputRows` in TableView).
 *
 * A switch that doesn't finish is paused in the debugger, and the report names the write and
 * where the walk crosses from one component's deriveds into another's.
 *
 *   node scripts/check-deep-switch.ts
 */
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

const LIMIT_MS = 3000;

/**
 * Runs in the paused page, on `update_reaction`'s frame: what the walk from the effect's
 * untracked writes reaches. Svelte's flag for a derived is `1 << 1`.
 */
const WALK = `(() => {
	const DERIVED = 2;
	const paths = new Map();
	const count = (s) => {
		if (paths.has(s)) return paths.get(s);
		paths.set(s, 1);
		let n = 1;
		for (const r of s.reactions ?? []) if (r.f & DERIVED) n += count(r);
		paths.set(s, n);
		return n;
	};
	const writes = untracked_writes ?? [];
	const total = writes.reduce((n, s) => n + count(s), 0);
	const file = (d) => {
		const f = d.ctx?.function;
		const sym = f && Object.getOwnPropertySymbols(f).find((x) => x.description === 'filename');
		return String(sym ? f[sym] : (f?.name ?? '?')).split('/').pop();
	};
	const byComponent = {};
	const crossings = {};
	for (const d of paths.keys()) {
		byComponent[file(d)] = (byComponent[file(d)] ?? 0) + 1;
		for (const r of d.reactions ?? [])
			if (r.f & DERIVED && r.ctx !== d.ctx) {
				const k = file(d) + ' ' + String(d.label).slice(0, 50) + '  →  ' + file(r) + ' ' + String(r.label).slice(0, 60);
				crossings[k] = (crossings[k] ?? 0) + 1;
			}
	}
	return JSON.stringify({
		writes: writes.map((s) => s.label),
		effect: String(reaction.fn).slice(0, 200),
		deriveds: paths.size,
		paths: total,
		byComponent,
		crossings
	}, null, 1);
})()`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
try {
	// `--with-fix`: Svelte's walk remembers what it visited, as proposed upstream
	// (github.com/FreHu/svelte-effect-walk-repro), patched into the served runtime.
	if (process.argv.includes('--with-fix'))
		await page.route(/\/runtime-[\w-]+\.js/, async (route) => {
			const response = await route.fetch();
			const head =
				'function schedule_possible_effect_self_invalidation(signal, effect, root = true) {';
			const call =
				'schedule_possible_effect_self_invalidation(reaction, effect, false);';
			const body = await response.text();
			if (!body.includes(head)) return route.fulfill({ response, body });
			console.log(
				`patched ${new globalThis.URL(route.request().url()).pathname}`
			);
			await route.fulfill({
				response,
				body: body
					.replace(
						head,
						`function schedule_possible_effect_self_invalidation(signal, effect, root = true, visited = new Set()) { if (visited.has(signal)) return; visited.add(signal);`
					)
					.replace(
						call,
						'schedule_possible_effect_self_invalidation(reaction, effect, false, visited);'
					)
			});
		});
	await page.goto(URL);
	await loadExample(page, '49-ten-levels-deep');
	await page.locator('th[data-key="departments"]').first().waitFor();

	// Expand each nested column once, level by level, until no unexpanded column is left.
	const done = new Set<string>();
	for (let round = 0; round < 15; round++) {
		const keys = await page
			.locator('th[data-key]')
			.evaluateAll((ths) => [
				...new Set(ths.map((th) => th.getAttribute('data-key')!))
			]);
		const next = [];
		for (const key of keys) {
			if (done.has(key)) continue;
			const th = page.locator(`th[data-key="${key}"]`).first();
			const box = await th.boundingBox({ timeout: 2000 }).catch(() => null);
			if (!box) continue;
			await th.dispatchEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: box.x + 5,
				clientY: box.y + 5
			});
			const expand = page
				.locator('.au-menu')
				.getByText('Expand', { exact: true });
			if (await expand.count()) {
				await expand.dispatchEvent('click');
				next.push(key);
			} else await page.keyboard.press('Escape');
			done.add(key);
		}
		if (!next.length) break;
		console.log(`expanded ${next.join(', ')}`);
	}
	const nodes = await page.evaluate(
		() => document.querySelectorAll('*').length
	);
	console.log(`elements on the page: ${nodes}`);

	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Debugger.enable');
	const start = Date.now();
	// `--dates`: stay in the document and change a setting every table formats with.
	const shown = await (
		process.argv.includes('--dates')
			? page
					.locator('select[aria-label="Date style"]')
					.selectOption('relative', { timeout: 15_000 })
					.then(() =>
						page.evaluate(
							() => new Promise<void>((r) => requestAnimationFrame(() => r()))
						)
					)
			: loadExample(page, { label: 'Shareholder registry' }).then(() =>
					page
						.locator('th[data-key="Metadata"]')
						.first()
						.waitFor({ timeout: 15_000 })
				)
	)
		.then(() => true)
		.catch(() => false);
	if (!shown) {
		type Frame = {
			callFrameId: string;
			functionName: string;
			url: string;
			location: { lineNumber: number };
		};
		const paused = new Promise<{ callFrames: Frame[] }>((resolve) =>
			cdp.once('Debugger.paused', resolve)
		);
		await cdp.send('Debugger.pause');
		const { callFrames } = await paused;
		console.error('stuck; the stack:');
		for (const f of callFrames.filter(
			(f, i, a) => f.functionName !== a[i - 1]?.functionName
		))
			console.error(
				`  ${f.functionName || '(anonymous)'}  ${f.url.replace(URL, '')}:${f.location.lineNumber + 1}`
			);
		const effect = callFrames.find((f) => f.functionName === 'update_reaction');
		if (effect) {
			const { result } = await cdp.send('Debugger.evaluateOnCallFrame', {
				callFrameId: effect.callFrameId,
				expression: WALK,
				returnByValue: true
			});
			console.error('the walk:', result.value ?? result.description);
		}
		process.exitCode = 1;
		throw new Error('the switch never finished');
	}
	const ms = Date.now() - start;
	console.log(`switch to the registry: ${ms} ms`);
	if (ms > LIMIT_MS) {
		console.error(`slower than ${LIMIT_MS} ms`);
		process.exitCode = 1;
	}
} finally {
	await browser.close();
}
