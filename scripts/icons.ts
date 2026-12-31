// Renders apps/web/static/icon.svg as every PNG the hosts need, then. Run after changing the icon:
// node scripts/icons.ts
//
// - the installed web app: 192 and 512 px (the manifest and the favicon also take the SVG itself)
// - the VS Code extension: 192 px
// - the browser extension: 16, 32 and 48 px edge to edge for the toolbar and the extensions page,
//   and 128 px with the artwork at 96 px inside 16 px of transparent space, as the Chrome Web Store
//   asks of its store icon (developer.chrome.com/docs/webstore/images)
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { repoRoot } from './lib/run.ts';

const svg = readFileSync(join(repoRoot, 'apps/web/static/icon.svg'), 'utf8');
const extensionIcons = join(repoRoot, 'apps/chrome/public/icons');
mkdirSync(extensionIcons, { recursive: true });

/** Lists each PNG: where it goes, its size, and the space around the artwork in it. */
const PNGS = [
	...[192, 512].map((size) => ({
		path: join(repoRoot, `apps/web/static/icon-${size}.png`),
		size,
		padding: 0
	})),
	{ path: join(repoRoot, 'apps/vscode/icon.png'), size: 192, padding: 0 },
	...[16, 32, 48].map((size) => ({
		path: join(extensionIcons, `icon-${size}.png`),
		size,
		padding: 0
	})),
	{ path: join(extensionIcons, 'icon-128.png'), size: 128, padding: 16 }
];

const browser = await chromium.launch();
try {
	for (const { path, size, padding } of PNGS) {
		const page = await browser.newPage({
			viewport: { width: size, height: size }
		});
		const art = size - 2 * padding;
		await page.setContent(
			`<style>*{margin:0}svg{display:block;width:${art}px;height:${art}px;margin:${padding}px}</style>${svg}`
		);
		await page.screenshot({ path, omitBackground: true });
		console.log(`wrote ${path}`);
	}
} finally {
	await browser.close();
}
