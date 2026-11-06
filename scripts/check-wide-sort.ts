/**
 * Times a sort on the wide export: from the click on a heading until the next painted frame,
 * at full speed and with the CPU slowed down, as a phone would run it. A phone froze 4.6 s here.
 *
 *   node scripts/check-wide-sort.ts            (dev server; URL=http://localhost:5320 for a build)
 */
import { chromium } from 'playwright';
import { APP_URL as URL, loadExample } from './lib/app.ts';

const browser = await chromium.launch();
try {
	for (const slowdown of [1, 4, 6]) {
		const page = await browser.newPage({
			viewport: { width: 1400, height: 900 }
		});
		await page.goto(URL);
		await loadExample(page, '25-wide-export');
		const heading = page.locator('th[data-key="metric_002"]').first();
		await heading.waitFor();
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
		const times: number[] = [];
		for (let i = 0; i < 3; i++) {
			const sortButton = heading.getByRole('button').first();
			const start = Date.now();
			await sortButton.click();
			await page.evaluate(
				() =>
					new Promise((r) =>
						requestAnimationFrame(() => requestAnimationFrame(r))
					)
			);
			times.push(Date.now() - start);
		}
		const cells = await page.locator('.au-table td').count();
		console.log(
			`CPU ÷${slowdown}: ${times.map((t) => `${t} ms`).join(', ')}  (${cells} cells in the table)`
		);
		await page.close();
	}
} finally {
	await browser.close();
}
