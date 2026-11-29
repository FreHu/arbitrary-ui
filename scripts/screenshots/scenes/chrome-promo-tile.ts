// The Chrome Web Store's small promo tile, 440×280: no text, saturated colors, filled to the edges, as
// the store asks (developer.chrome.com/docs/webstore/images). The icon's braces and rows, large, beside
// an abstract table whose rows turn into bars: data read as a table and a chart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import type { Scene } from '../scene.ts';

const WIDTH = 440;
const HEIGHT = 280;
const root = join(import.meta.dirname, '..', '..', '..');

/** Draws the table: a heading line, then rows whose last cell is a bar, longest first. */
function table(): string {
	const bars = [136, 108, 88, 64, 40];
	const rows = bars
		.map((bar, i) => {
			const y = 54 + i * 34;
			return [
				`<rect x="0" y="${y}" width="44" height="14" rx="7" fill="#e0f2fe" opacity="0.9"/>`,
				`<rect x="56" y="${y}" width="62" height="14" rx="7" fill="#e0f2fe" opacity="0.55"/>`,
				`<rect x="130" y="${y - 2}" width="${bar}" height="18" rx="5" fill="#fde047"/>`
			].join('');
		})
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" width="290" height="230" viewBox="0 0 290 230">
		<rect x="0" y="16" width="44" height="16" rx="8" fill="#ffffff"/>
		<rect x="56" y="16" width="62" height="16" rx="8" fill="#ffffff"/>
		<rect x="130" y="16" width="90" height="16" rx="8" fill="#ffffff"/>
		<rect x="0" y="40" width="290" height="2" fill="#ffffff" opacity="0.35"/>
		${rows}
	</svg>`;
}

export default {
	output: 'apps/chrome/store/promo-tile-440x280.png',
	async record() {
		// The icon's artwork without its dark square: the tile's color is the background.
		const icon = readFileSync(join(root, 'apps/web/static/icon.svg'), 'utf8')
			.replace(/<rect width="512" height="512"[^>]*\/>/, '')
			.replace('#38bdf8', '#ffffff')
			.replace('#e4e4e7', '#ffffff');
		const browser = await chromium.launch();
		try {
			const page = await browser.newPage({
				viewport: { width: WIDTH, height: HEIGHT }
			});
			await page.setContent(`<style>
				* { margin: 0 }
				body {
					width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
					display: flex; align-items: center; gap: 4px; padding-left: 6px;
					background: linear-gradient(135deg, #0284c7 0%, #2563eb 55%, #4f46e5 100%);
				}
				.icon svg { display: block; width: 150px; height: 150px }
			</style>
			<div class="icon">${icon}</div>
			<div>${table()}</div>`);
			return await page.screenshot();
		} finally {
			await browser.close();
		}
	}
} satisfies Scene;
