// The Chrome Web Store's small promo tile, 440×280: no text, saturated colors, filled to the edges, as
// the store asks (developer.chrome.com/docs/webstore/images). The AUI mark beside an abstract table
// whose rows turn into bars: data read as a table and a chart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import type { Scene } from '../scene.ts';
import { repoRoot } from '../../lib/run.ts';

const WIDTH = 440;
const HEIGHT = 280;

/** Draws the table: a heading line, then rows whose last cell is a bar, longest first. */
function table(): string {
	const bars = [122, 96, 78, 56, 36];
	const rows = bars
		.map((bar, i) => {
			const y = 54 + i * 34;
			return [
				`<rect x="0" y="${y}" width="42" height="14" rx="7" fill="#e0f2fe" opacity="0.9"/>`,
				`<rect x="52" y="${y}" width="58" height="14" rx="7" fill="#e0f2fe" opacity="0.55"/>`,
				`<rect x="120" y="${y - 2}" width="${bar}" height="18" rx="5" fill="#fb7185"/>`
			].join('');
		})
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" width="248" height="230" viewBox="0 0 248 230">
		<rect x="0" y="16" width="42" height="16" rx="8" fill="#ffffff"/>
		<rect x="52" y="16" width="58" height="16" rx="8" fill="#ffffff"/>
		<rect x="120" y="16" width="84" height="16" rx="8" fill="#ffffff"/>
		<rect x="0" y="40" width="248" height="2" fill="#ffffff" opacity="0.35"/>
		${rows}
	</svg>`;
}

export default {
	output: 'apps/chrome/store/promo-tile-440x280.png',
	async record() {
		// The icon's artwork without its dark square: the tile's gradient is the background.
		const icon = readFileSync(
			join(repoRoot, 'apps/web/static/icon.svg'),
			'utf8'
		)
			.replace('viewBox="0 0 512 512"', 'viewBox="64 64 384 384"')
			.replace(/<rect width="512" height="512"[^>]*\/>/, '');
		const browser = await chromium.launch();
		try {
			const page = await browser.newPage({
				viewport: { width: WIDTH, height: HEIGHT }
			});
			await page.setContent(`<style>
				* { margin: 0; box-sizing: border-box }
				body {
					width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
					display: flex; align-items: center; justify-content: space-between;
					padding: 0 20px 0 16px; gap: 12px;
					background: linear-gradient(135deg, #09090b 0%, #0f172a 60%, #134e4a 100%);
				}
				.icon svg { display: block; width: 144px; height: 144px }
			</style>
			<div class="icon">${icon}</div>
			<div>${table()}</div>`);
			return await page.screenshot();
		} finally {
			await browser.close();
		}
	}
} satisfies Scene;
