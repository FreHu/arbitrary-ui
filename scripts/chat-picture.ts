/**
 * Writes the site's picture of a file open in an agent's chat, from two screenshots taken by hand,
 * `orders-light.png` and `orders-dark.png`: into apps/web/static/chat/ as WebP at 1x and 2x. The
 * docs' one is docs/media/agent-chat.webp, from the light. Its words are
 * apps/web/src/routes/chat-picture.ts.
 *
 *   npm run chat-picture -- <the folder with the PNGs>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CHAT_PICTURE } from '../apps/web/src/routes/chat-picture.ts';
import { withBrowser } from './lib/app.ts';
import { encodeImage } from './lib/encode-image.ts';
import { repoRoot } from './lib/run.ts';

const from = process.argv[2];
if (!from) throw new Error('Name the folder with the pictures.');

await withBrowser(async (browser) => {
	const page = await browser.newPage();
	for (const scheme of ['light', 'dark']) {
		const png = readFileSync(resolve(from, `orders-${scheme}.png`));
		const write = async (file: string, scale: number) => {
			const { data, width, height } = await encodeImage(page, png, {
				type: 'image/webp',
				quality: 0.8,
				width: CHAT_PICTURE.width * scale
			});
			// The page holds the picture's room by this size before it loads.
			if (scale === 1 && height !== CHAT_PICTURE.height)
				throw new Error(
					`${scheme} is ${width}x${height}: set CHAT_PICTURE to match.`
				);
			mkdirSync(dirname(join(repoRoot, file)), { recursive: true });
			writeFileSync(join(repoRoot, file), data);
			console.log(
				`${file} ${width}x${height} (${Math.round(data.length / 1024)} KB)`
			);
		};
		const site = `apps/web/static${CHAT_PICTURE.path}-${scheme}`;
		await write(`${site}.webp`, 1);
		await write(`${site}@2x.webp`, 2);
		if (scheme === 'light') await write('docs/media/agent-chat.webp', 2);
	}
});
