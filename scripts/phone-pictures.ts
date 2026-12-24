/**
 * Writes the site's phone pictures from PNGs taken on a phone by hand, named as the sources below
 * are: `table-light.png`, `table-dark.png` and so on. The home page's go into apps/web/static/phone/
 * as WebP, light and dark, at 1x and 2x. Which they are, and their words, is
 * apps/web/src/routes/phone-pictures.ts.
 *
 *   npm run phone-pictures -- <the folder with the PNGs>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';
import {
	PHONE_PICTURE,
	PHONE_PICTURES
} from '../apps/web/src/routes/phone-pictures.ts';
import { encodeImage } from './lib/encode-image.ts';

const root = join(import.meta.dirname, '..');
const OUT = join(root, 'apps/web/static/phone');
/** Sets WebP's quality, as the hero frames take it: lower blurs the small text. */
const QUALITY = 0.8;

const from = process.argv[2];
if (!from) throw new Error('Name the folder with the pictures.');

const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	/** Writes `source`.png at `to.width` into `file`, and gives its size. */
	const write = async (
		source: string,
		file: string,
		to: Parameters<typeof encodeImage>[2]
	) => {
		const png = readFileSync(resolve(from, `${source}.png`));
		const { data, width, height } = await encodeImage(page, png, to);
		writeFileSync(file, data);
		console.log(
			`${relative(root, file)} ${width}x${height} (${Math.round(data.length / 1024)} KB)`
		);
		return { width, height };
	};

	mkdirSync(OUT, { recursive: true });
	for (const { name } of PHONE_PICTURES)
		for (const scheme of ['light', 'dark'])
			for (const scale of [1, 2]) {
				const size = await write(
					`${name}-${scheme}`,
					join(OUT, `${name}-${scheme}${scale === 2 ? '@2x' : ''}.webp`),
					{
						type: 'image/webp',
						quality: QUALITY,
						width: PHONE_PICTURE.width * scale
					}
				);
				// The page holds each picture's room by this size before it loads.
				if (scale === 1 && size.height !== PHONE_PICTURE.height)
					throw new Error(
						`${name}-${scheme} is ${size.width}x${size.height}: set PHONE_PICTURE to match.`
					);
			}
} finally {
	await browser.close();
}
