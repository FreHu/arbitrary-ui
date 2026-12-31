// Writes apps/web/static/og.png, the image a link to the landing page shows in chats and on
// social sites: the page's first screen, light, with the hero's still frame, the grouped table
// and its chart (motion turned down, so the frames don't step). Laid out 1600 wide, scaled to
// 1200×630. Run it against the dev server after changing what the top of the page looks like,
// and after `npm run hero-frames`.
import { statSync } from 'node:fs';
import { newAppPage, withBrowser } from './lib/app.ts';

const SITE = process.env.URL ?? 'http://localhost:5317/';
const OUT = 'apps/web/static/og.png';

await withBrowser(async (browser) => {
	const page = await newAppPage(browser, {
		url: SITE,
		viewport: { width: 1600, height: 840 },
		deviceScaleFactor: 0.75,
		colorScheme: 'light',
		reducedMotion: 'reduce',
		beforeLoad: (page) =>
			page.addInitScript(() => {
				try {
					localStorage.setItem('arbitrary-ui:color-scheme', 'light');
				} catch {
					/* the light default stands */
				}
			})
	});
	await page.waitForLoadState('load');
	await page.evaluate(() => document.fonts.ready);
	// Hides the dots under the frame: nobody can click them in a picture.
	await page.addStyleTag({
		content: '.frames .progress { display: none !important; }'
	});
	await page.screenshot({ path: OUT, scale: 'device' });
});
console.log(`wrote ${OUT}, ${Math.round(statSync(OUT).size / 1024)} KB`);
