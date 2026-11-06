/**
 * Where a sort on the wide export spends its time: a CPU profile around one click, summed by
 * function (self time), top entries printed. Pairs with check-wide-sort.ts, which only times it.
 *
 *   node scripts/profile-wide-sort.ts          (URL=http://localhost:5320 for a build)
 */
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

interface ProfileNode {
	id: number;
	callFrame: { functionName: string; url: string; lineNumber: number };
}

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1400, height: 900 }
	});
	await page.goto(URL);
	await loadExample(page, '25-wide-export');
	const button = page
		.locator('th[data-key="metric_002"]')
		.first()
		.getByRole('button')
		.first();
	await button.waitFor();
	// The browser's own work (style, layout, paint) shows in a profile only as "(program)":
	// a trace names it.
	await browser.startTracing(page, { categories: ['devtools.timeline'] });
	await button.click();
	await page.evaluate(
		() =>
			new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
	);
	const trace = JSON.parse((await browser.stopTracing()).toString()) as {
		traceEvents: { name: string; dur?: number; ph: string }[];
	};
	const phases = new Map<string, number>();
	for (const e of trace.traceEvents)
		if (e.ph === 'X' && e.dur)
			phases.set(e.name, (phases.get(e.name) ?? 0) + e.dur / 1000);
	console.log('browser work in one sort:');
	for (const name of [
		'UpdateLayoutTree',
		'Layout',
		'PrePaint',
		'Paint',
		'Layerize',
		'FunctionCall',
		'EventDispatch'
	])
		console.log(
			`${(phases.get(name) ?? 0).toFixed(1).padStart(7)} ms  ${name}`
		);

	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Profiler.enable');
	await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
	await cdp.send('Profiler.start');
	await button.click();
	await page.evaluate(
		() =>
			new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
	);
	const { profile } = (await cdp.send('Profiler.stop')) as {
		profile: {
			nodes: ProfileNode[];
			samples: number[];
			timeDeltas: number[];
		};
	};
	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const self = new Map<string, number>();
	profile.samples.forEach((id, i) => {
		const f = byId.get(id)!.callFrame;
		const file = f.url.split('/').pop()?.split('?')[0] ?? '';
		const name = `${f.functionName || '(anonymous)'}  ${file}:${f.lineNumber + 1}`;
		self.set(name, (self.get(name) ?? 0) + profile.timeDeltas[i] / 1000);
	});
	const total = [...self.values()].reduce((a, b) => a + b, 0);
	console.log(`sampled ${total.toFixed(0)} ms`);
	for (const [name, ms] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25))
		console.log(`${ms.toFixed(1).padStart(7)} ms  ${name}`);
} finally {
	await browser.close();
}
