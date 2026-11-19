// Renders static/icon.svg as the PNG sizes an installed app needs (192 and 512 px; the manifest and the
// favicon also take the SVG itself). Run after changing the icon: node scripts/icons.ts
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('static/icon.svg', 'utf8');
const browser = await chromium.launch();
try {
	for (const size of [192, 512]) {
		const page = await browser.newPage({
			viewport: { width: size, height: size }
		});
		await page.setContent(
			`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`
		);
		await page.screenshot({
			path: `static/icon-${size}.png`,
			omitBackground: true
		});
		console.log(`wrote static/icon-${size}.png`);
	}
} finally {
	await browser.close();
}
