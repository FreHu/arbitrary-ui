/**
 * Writes the site's phone pictures from PNGs taken on a phone by hand, named as the sources below
 * are: `table-light.png`, `table-dark.png` and so on. The home page's go into apps/web/static/phone/
 * as WebP, light and dark, at 1x and 2x. Which they are, and their words, is
 * apps/web/src/routes/phone-pictures.ts.
 *
 * The install dialog's are the `screenshots` of apps/web/static/manifest.webmanifest, taken from the
 * light PNGs: `/phone/install-table.jpg` from `table-light.png`. They are JPEG, as Chrome documents
 * only JPEG and PNG there.
 *
 * The README's is docs/media/phone-compare.webp, from `compare-light.png`.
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
import { repoRoot } from './lib/run.ts';

const STATIC = join(repoRoot, 'apps/web/static');
const OUT = join(STATIC, 'phone');
const INSTALL = JSON.parse(
	readFileSync(join(STATIC, 'manifest.webmanifest'), 'utf8')
) as { screenshots: { src: string; sizes: string }[] };
/** Sets the width of the install dialog's pictures: a phone shows one at about half its screen's height. */
const INSTALL_WIDTH = 720;
/** Sets the install dialog's JPEG quality: JPEG needs more than WebP to keep small text sharp. */
const INSTALL_QUALITY = 0.9;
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
			`${relative(repoRoot, file)} ${width}x${height} (${Math.round(data.length / 1024)} KB)`
		);
		return { width, height };
	};

	mkdirSync(OUT, { recursive: true });
	for (const { name } of PHONE_PICTURES)
		for (const scheme of ['light', 'dark']) {
			const source = `${name}-${scheme}`;
			const webp = (suffix: string, scale: number) =>
				write(source, join(OUT, `${source}${suffix}.webp`), {
					type: 'image/webp',
					quality: QUALITY,
					width: PHONE_PICTURE.width * scale
				});
			const size = await webp('', 1);
			// The page holds each picture's room by this size before it loads.
			if (size.height !== PHONE_PICTURE.height)
				throw new Error(
					`${source} is ${size.width}x${size.height}: set PHONE_PICTURE to match.`
				);
			await webp('@2x', 2);
		}

	for (const { src, sizes } of INSTALL.screenshots) {
		const name = src.match(/install-(\w+)\.jpg$/)?.[1];
		if (!name) throw new Error(`No source is named by ${src}.`);
		const size = await write(`${name}-light`, join(STATIC, src), {
			type: 'image/jpeg',
			quality: INSTALL_QUALITY,
			width: INSTALL_WIDTH
		});
		// Chrome leaves out a picture whose shape differs from the first one's.
		if (`${size.width}x${size.height}` !== sizes)
			throw new Error(
				`${src} is ${size.width}x${size.height}, not ${sizes}: update manifest.webmanifest.`
			);
	}

	// The README shows it 360 pixels wide: twice that stays sharp on a dense screen.
	await write(
		'compare-light',
		join(repoRoot, 'docs/media/phone-compare.webp'),
		{
			type: 'image/webp',
			quality: QUALITY,
			width: 720
		}
	);
} finally {
	await browser.close();
}
