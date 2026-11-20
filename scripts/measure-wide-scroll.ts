/**
 * Scrolls a wide table sideways a step per frame and reports how smooth it was: frame times,
 * frames over budget, cells in the DOM. Each variant switches one suspect off with injected CSS,
 * so the cost can be pinned on cell count, sticky cells or shadows rather than guessed.
 *
 *   node scripts/measure-wide-scroll.ts [example] [rows per page]
 *
 * Baseline, 2026-10-17, headless Chromium at 1400×900, before any virtualization. Sluggish
 * scrolling was reported once but couldn't be reproduced, here or by the reporter:
 *
 *   example, rows/page        cells   width      median   p95      worst   frames > 18.7 ms
 *   25-wide-export, 100       12120   15179 px   16.7 ms  21.5 ms  87 ms   7/120
 *     no sticky cells                            16.6     18.4     36      3/120
 *     no inset shadows                           16.6     17.9     55      2/120
 *   25-wide-export, 25         3120   15173 px   16.6     18.2     40      5/120
 *
 * So the cell count wasn't the bottleneck at 12k cells; sticky cells and inset shadows only
 * cost the occasional spike. A headless browser has no GPU and is scrolled by script, so a
 * real report should come with a DevTools Performance recording before virtualizing.
 */
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

const example = process.argv[2] ?? '25-wide-export';
const pageSize = process.argv[3] ?? '100';
/** Sets the budget to a 60 Hz frame, plus 2 ms for timer jitter: slower frames count as missed. */
const BUDGET = 1000 / 60 + 2;

const variants: Record<string, string> = {
	'as is': '',
	'no sticky cells':
		'.au-table th, .au-table td { position: static !important; }',
	'no inset shadows': '.au-table * { box-shadow: none !important; }'
};

const browser = await chromium.launch();
try {
	for (const [name, css] of Object.entries(variants)) {
		const page = await browser.newPage({
			viewport: { width: 1400, height: 900 }
		});
		await page.goto(URL);
		await loadExample(page, example);
		await page.locator('.au-table').first().waitFor();
		await page
			.locator('select[aria-label="Items per page"]')
			.first()
			.selectOption(pageSize)
			.catch(() => {});
		if (css) await page.addStyleTag({ content: css });
		await page.waitForTimeout(500);

		const r = await page.evaluate(async (budget) => {
			const box = [...document.querySelectorAll('.scroll-box')].sort(
				(a, b) => b.scrollWidth - a.scrollWidth
			)[0] as HTMLElement;
			const cells = box.querySelectorAll('td, th').length;
			const steps = 120;
			const stride = (box.scrollWidth - box.clientWidth) / steps;
			const frames: number[] = [];
			let last = performance.now();
			for (let i = 1; i <= steps; i++) {
				box.scrollLeft = i * stride;
				await new Promise((r) => requestAnimationFrame(() => r(null)));
				const now = performance.now();
				frames.push(now - last);
				last = now;
			}
			frames.sort((a, b) => a - b);
			return {
				cells,
				width: box.scrollWidth,
				median: frames[Math.floor(frames.length / 2)],
				p95: frames[Math.floor(frames.length * 0.95)],
				worst: frames.at(-1)!,
				over: frames.filter((f) => f > budget).length,
				steps
			};
		}, BUDGET);
		console.log(
			`${name.padEnd(18)} ${r.cells} cells, ${r.width} px wide: frame median ${r.median.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms, worst ${r.worst.toFixed(0)} ms, ${r.over}/${r.steps} frames over ${BUDGET.toFixed(1)} ms`
		);
		await page.close();
	}
} finally {
	await browser.close();
}
