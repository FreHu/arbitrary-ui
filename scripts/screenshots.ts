/**
 * Records the pictures and GIFs the Marketplace page, the Web Store listing and the docs show, one
 * scene per file in ./screenshots/scenes/. VS Code scenes run in the pinned, dark VS Code the UI
 * tests use (apps/vscode/ui-tests/harness.ts); Chrome scenes load build/extension on the made-up
 * shop in apps/chrome/test-site/. The annotation library is vendored in ./screenshots/lib (from
 * FreHu/annotated-screenshots, MIT).
 *
 * Build what a scene shows first (npm run build:vscode, npm run build:extension).
 *
 *   npm run screenshots                     # every scene, into screenshots/media/
 *   npm run screenshots -- open-preview     # one scene
 *   npm run screenshots -- --publish        # each where its scene says: the VSIX's media/, the store's folder
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { openCanvasPage } from './screenshots/lib/annotate.mjs';
import { encodeGif } from './screenshots/lib/gif.mjs';
import type { Scene } from './screenshots/scene.ts';
import { screenshotDir } from './lib/screenshot-dir.ts';

const root = join(import.meta.dirname, '..');
const sceneDir = join(import.meta.dirname, 'screenshots', 'scenes');
const args = process.argv.slice(2);
const publish = args.includes('--publish');
const lookDir = screenshotDir('media');
const asked = args.filter((a) => !a.startsWith('--'));
const names = asked.length
	? asked
	: readdirSync(sceneDir)
			.filter((f) => f.endsWith('.ts'))
			.map((f) => basename(f, '.ts'));
mkdirSync(lookDir, { recursive: true });

// A GIF's stills are decoded on a canvas: one plain Chromium page does it for every scene.
const browser = await chromium.launch();
const canvas = await openCanvasPage(
	await browser.newContext({ deviceScaleFactor: 1 })
);
let failed = 0;
for (const name of names) {
	const scene = (
		(await import(pathToFileURL(join(sceneDir, `${name}.ts`)).href)) as {
			default: Scene;
		}
	).default;
	const started = performance.now();
	try {
		const result = await scene.record();
		let bytes: Uint8Array;
		if (Array.isArray(result)) {
			// The frames as stills too: image viewers often show only a GIF's first frame.
			const framesDir = join(screenshotDir('media-frames'), name);
			rmSync(framesDir, { recursive: true, force: true });
			mkdirSync(framesDir, { recursive: true });
			result.forEach((f, i) =>
				writeFileSync(join(framesDir, `${i + 1}.png`), f.png)
			);
			bytes = await encodeGif(canvas, result);
		} else bytes = result;
		const out = publish
			? join(root, scene.output)
			: join(lookDir, basename(scene.output));
		mkdirSync(dirname(out), { recursive: true });
		writeFileSync(out, bytes);
		const kb = Math.round(bytes.length / 1024);
		const s = ((performance.now() - started) / 1000).toFixed(1);
		console.log(`${name}: ${out} (${kb} KB, ${s} s)`);
	} catch (e) {
		failed++;
		console.error(`${name} failed:`, e);
	}
}
await browser.close();
process.exitCode = failed ? 1 : 0;
