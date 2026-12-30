/**
 * Times a sort on the wide export: from the click on a heading until the next painted frame,
 * at full speed and with the CPU slowed down, as a phone would run it. A phone froze 4.6 s here.
 *
 *   node scripts/measure-wide-sort.ts            (dev server; URL=http://localhost:5320 for a build)
 */
import {
	loadExample,
	newAppPage,
	painted,
	throttleCpu,
	withBrowser
} from './lib/app.ts';

await withBrowser(async (browser) => {
	for (const slowdown of [1, 4, 6]) {
		const page = await newAppPage(browser);
		await loadExample(page, 'wide-export');
		const heading = page.locator('th[data-key="metric_002"]').first();
		await heading.waitFor();
		await throttleCpu(page, slowdown);
		const times: number[] = [];
		for (let i = 0; i < 3; i++) {
			const sortButton = heading.getByRole('button').first();
			const start = Date.now();
			await sortButton.click();
			await painted(page);
			times.push(Date.now() - start);
		}
		const cells = await page.locator('.au-table .au-td').count();
		console.log(
			`CPU ÷${slowdown}: ${times.map((t) => `${t} ms`).join(', ')}  (${cells} cells in the table)`
		);
		await page.close();
	}
});
