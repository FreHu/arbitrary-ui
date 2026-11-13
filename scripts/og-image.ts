// Writes apps/web/static/og.png, the picture a link to the landing page shows in chats and on
// social sites: the page's first screen, light, once the demo's table is up. Laid out 1600 wide
// and scaled to 1200×630, so the headline and a few rows of the table both fit. Run it against
// the dev server after changing what the top of the page looks like.
import { chromium } from 'playwright';
import { statSync } from 'node:fs';

const SITE = process.env.URL ?? 'http://localhost:5317/';
const OUT = 'apps/web/static/og.png';

const browser = await chromium.launch();
const page = await browser.newPage({
	viewport: { width: 1600, height: 840 },
	deviceScaleFactor: 0.75,
	colorScheme: 'light'
});
await page.addInitScript(() => {
	try {
		localStorage.setItem('arbitrary-ui:theme', 'light');
	} catch {
		/* the light default stands */
	}
});
await page.goto(SITE);
await page.locator('#demo-panel tbody tr').first().waitFor();
await page.evaluate(() => document.fonts.ready);
// "Not a screenshot" reads wrong in one.
await page
	.getByText('not a screenshot')
	.evaluate((el) => ((el as HTMLElement).style.display = 'none'));
await page.screenshot({ path: OUT, scale: 'device' });
await browser.close();
console.log(`wrote ${OUT}, ${Math.round(statSync(OUT).size / 1024)} KB`);
