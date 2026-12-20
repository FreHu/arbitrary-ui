/**
 * Writes the home page's hero frames into apps/web/static/hero/: the example "Price list changes"
 * shown by the <arbitrary-ui> tag as it opens, sorted, grouped with a chart, and compared with
 * last month's. Each frame is taken light and dark, at 1x and 2x, as WebP. The phone's one frame
 * is taken again in a narrower window. Which frames there are, and their words, is
 * apps/web/src/routes/hero-frames.ts.
 *
 * Needs the dev server (URL= for another), whose /embed/ serves the tag. Run it again after the
 * viewer's look changes, before a release.
 *
 *   npm run hero-frames
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import {
	FRAME,
	FRAME_FILE,
	HERO_FRAMES,
	PHONE_FRAME,
	STILL
} from '../apps/web/src/routes/hero-frames.ts';

const SITE = process.env.URL ?? 'http://localhost:5317/';
const root = join(import.meta.dirname, '..');
const OUT = join(root, 'apps/web/static/hero');
const EXAMPLE = join(
	root,
	'packages/examples/src/comparisons/price-list-changes'
);
const read = (name: string) => readFileSync(join(EXAMPLE, name), 'utf8');
const BEFORE = {
	name: 'price-list.2026-09.csv',
	text: read('price-list.2026-09.csv')
};
const AFTER = { name: FRAME_FILE, text: read(FRAME_FILE) };
/** Sets WebP's quality: lower blurs the table's small text. */
const QUALITY = 0.8;
/** Sets how long the tag gets to draw a frame, its chart's fonts included. */
const SETTLE_MS = 1500;

/** Holds what the tag is handed for each frame: one file and its options, or the two compared. */
const SHOWN: Record<string, { files?: (typeof AFTER)[]; options: object }> = {
	text: { options: { $: { view: 'code' } } },
	sorted: { options: { $: { sort: [{ by: 'price', dir: 'desc' }] } } },
	grouped: {
		options: { $: { groupBy: 'category', chart: 'bar', measure: 'stock' } }
	},
	// Without the category, the price, where the change shows, fits the window.
	compared: { files: [BEFORE, AFTER], options: { category: { hidden: true } } }
};
/** Holds the phone's options for its frame: the columns that fit its width. */
const PHONE_OPTIONS = {
	$: {
		sort: [{ by: 'price', dir: 'desc' }],
		columns: ['name', 'price', 'category']
	}
};

// The tag's own page, served beside the dev server's /embed/ so the script's relative paths hold.
// The tag is taller than the window: its line under the document stays out of the picture.
const PAGE = `<!doctype html><html><head><script type="module" src="/embed/arbitrary-ui.js"></script></head>
<body style="margin:0;overflow:hidden"><arbitrary-ui lang="en" style="display:block;height:calc(100vh + 4rem)"></arbitrary-ui></body></html>`;

/** Shows `files` (or one file) with `options` in a window `size` big, and gives back its WebP. */
async function take(
	browser: Browser,
	size: { width: number; height: number },
	scale: 1 | 2,
	scheme: 'light' | 'dark',
	shown: { files?: (typeof AFTER)[]; options: object }
): Promise<Buffer> {
	const page = await browser.newPage({
		viewport: size,
		deviceScaleFactor: scale,
		colorScheme: scheme
	});
	try {
		await page.route('**/__hero-frame', (r) =>
			r.fulfill({ contentType: 'text/html', body: PAGE })
		);
		await page.goto(new URL('__hero-frame', SITE).href);
		await page.waitForFunction(() => customElements.get('arbitrary-ui'));
		await page.evaluate(
			({ shown, after, scheme }) => {
				const tag = document.querySelector('arbitrary-ui') as HTMLElement & {
					name?: string;
					options: object;
					text: string;
					files?: { name: string; text: string }[];
				};
				tag.setAttribute(scheme, '');
				tag.options = shown.options;
				if (shown.files) tag.files = shown.files;
				else {
					tag.name = after.name;
					tag.text = after.text;
				}
			},
			{ shown, after: AFTER, scheme }
		);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(SETTLE_MS);
		const png = await page.screenshot({
			animations: 'disabled',
			caret: 'hide'
		});
		// Chromium encodes WebP itself: no image library needed.
		const webp = await page.evaluate(
			async ({ png, quality }) => {
				const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
				const bitmap = await createImageBitmap(
					new Blob([bytes], { type: 'image/png' })
				);
				const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
				canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
				const blob = await canvas.convertToBlob({
					type: 'image/webp',
					quality
				});
				const out = new Uint8Array(await blob.arrayBuffer());
				let s = '';
				for (const b of out) s += String.fromCharCode(b);
				return btoa(s);
			},
			{ png: png.toString('base64'), quality: QUALITY }
		);
		return Buffer.from(webp, 'base64');
	} finally {
		await page.close();
	}
}

/** Names a frame's file: `sorted-dark@2x.webp`. */
const fileName = (name: string, scheme: string, scale: 1 | 2) =>
	`${name}-${scheme}${scale === 2 ? '@2x' : ''}.webp`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
	const jobs = [
		...HERO_FRAMES.map((f) => ({
			name: f.name,
			size: FRAME,
			shown: SHOWN[f.name]!
		})),
		{
			name: `${STILL}-phone`,
			size: PHONE_FRAME,
			shown: { options: PHONE_OPTIONS }
		}
	];
	for (const job of jobs)
		for (const scheme of ['light', 'dark'] as const)
			for (const scale of [1, 2] as const) {
				const file = join(OUT, fileName(job.name, scheme, scale));
				writeFileSync(
					file,
					await take(browser, job.size, scale, scheme, job.shown)
				);
				console.log(`${file} (${Math.round(statSync(file).size / 1024)} KB)`);
			}
} finally {
	await browser.close();
}
