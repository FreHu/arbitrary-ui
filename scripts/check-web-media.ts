/**
 * Opens a file that links to an image on the web in the running dev server and fails unless
 * the page asks that site for nothing until "Load images and sounds from the web" is on, then
 * shows the image (so the page's security policy lets it through). One request to a public
 * W3C icon.
 *
 *   node scripts/check-web-media.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { APP_URL } from './lib/app.ts';

const image = 'https://www.w3.org/Icons/w3c_home.png';
const dir = join(import.meta.dirname, '..', '.scratch/claude/web-media');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'with-image.json');
writeFileSync(file, JSON.stringify({ name: 'W3C', logo: image }));

const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	const asked: string[] = [];
	page.on('request', (r) => {
		if (r.url().startsWith('https://www.w3.org/')) asked.push(r.url());
	});
	await page.goto(APP_URL);
	await page.evaluate(() => localStorage.removeItem('arbitrary-ui:web-media'));
	await page.reload();
	await page.locator('input[type=file]').first().setInputFiles(file);
	await page.locator('a.au-image').waitFor();
	await page.waitForTimeout(500);
	if (asked.length) throw new Error(`asked the web before allowed: ${asked}`);
	console.log('setting off: a link, nothing asked of www.w3.org');

	await page.getByRole('button', { name: 'Display settings' }).click();
	await page.getByLabel('Load images and sounds from the web').check();
	const img = page.locator(`img[src="${image}"]`);
	await img.waitFor();
	await page.waitForFunction(
		(src) => {
			const i = document.querySelector<HTMLImageElement>(`img[src="${src}"]`);
			return !!i && i.complete && i.naturalWidth > 0;
		},
		image,
		{ timeout: 15_000 }
	);
	console.log(
		`setting on: the image shows (requests to www.w3.org: ${asked.length})`
	);
} finally {
	await browser.close();
}
