import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Preview from './Preview.svelte';
import type { WebMedia } from './context';
import './layout.css';

/** Names another site than the page's: the same server by another name, so a request to it is answered. */
const OTHER = location.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
const OTHER_SITE = `${OTHER}:${location.port}`;
const WEB = `${location.protocol}//${OTHER_SITE}`;

/** Names an image the test server answers with: one that fails would turn back into its link. */
const ICON = '/apps/web/static/icon-192.png';
/** Names the page's own site, which answers. The other name may not: it is only ever offered. */
const OWN_SITE = location.host;

/** Lists the images in the page that load from the web. */
const webImgs = () =>
	[...document.querySelectorAll('img')].filter((i) =>
		/^https?:/.test(i.getAttribute('src') ?? '')
	);

const PHOTOS = [
	{ name: 'Ada', photo: `${location.origin}${ICON}?ada` },
	{ name: 'Brno', photo: `${location.origin}${ICON}?brno` },
	{ name: 'Pixel', photo: `${WEB}${ICON}?pixel` }
];

/** Lists the page's images from its own site: those the reader let load. */
const ownImgs = () =>
	webImgs().filter((i) => i.src.startsWith(location.origin));

const media = (more: Partial<WebMedia> = {}): WebMedia => ({
	sites: [],
	allow: () => {},
	...more
});

/** Lists the page offer's buttons, by their text. */
const answers = () =>
	[...document.querySelectorAll('.au-web-images button')].map((b) =>
		b.textContent?.trim()
	);

describe("the page's offer of images from the web", () => {
	it('puts its answers below the text rather than beside more than two lines of it', async () => {
		await page.viewport(1300, 800);
		const { container } = await render(Preview, {
			value: PHOTOS,
			webMedia: media()
		});
		await expect.poll(answers).toHaveLength(3);
		const offer = document.querySelector<HTMLElement>('.au-web-images')!;
		const text = offer.querySelector('p')!;
		const buttons = offer.querySelector('.answers')!;
		const seen = new Set<string>();
		try {
			for (const language of ['en', 'cs', 'sk', 'uk']) {
				await loadLanguage(language);
				useLanguage(language);
				await expect
					.poll(() => text.textContent)
					.toContain(t('webMedia.privacy'));
				// The note's own width counts, not the window's.
				for (let width = 280; width <= 1280; width += 40) {
					container.style.width = `${width}px`;
					const lines = Math.round(
						text.offsetHeight / parseFloat(getComputedStyle(text).lineHeight)
					);
					const beside =
						buttons.getBoundingClientRect().top
						< text.getBoundingClientRect().bottom;
					seen.add(beside ? 'beside' : 'below');
					if (beside) expect(lines, `${language} at ${width}`).toBeLessThan(3);
					expect(offer.scrollWidth).toBeLessThanOrEqual(offer.clientWidth);
				}
			}
		} finally {
			useLanguage('en');
		}
		expect([...seen].sort()).toEqual(['below', 'beside']);
	});

	it('counts the images in table cells and offers their sites', async () => {
		await render(Preview, { value: PHOTOS, webMedia: media() });
		await expect
			.element(
				page.getByText("3 images from the web aren't shown", { exact: false })
			)
			.toBeVisible();
		expect(answers()).toEqual([
			'Show them',
			`From ${OWN_SITE}…`,
			`From ${OTHER_SITE}…`
		]);
		expect(webImgs()).toEqual([]);
	});

	it('is left out where the host’s frame blocks the web, in a table and in markdown', async () => {
		const webMedia = media({ blocked: true });
		const { rerender } = await render(Preview, { value: PHOTOS, webMedia });
		await expect.element(page.getByText('Ada')).toBeVisible();
		expect(answers()).toEqual([]);
		await rerender({
			value: parseMarkdown(`![Hill](${WEB}${ICON})\n`),
			webMedia
		});
		await expect.element(page.getByText('Hill')).toBeVisible();
		expect(answers()).toEqual([]);
	});

	it("shows one site's cell images on this page when answered once", async () => {
		await render(Preview, { value: PHOTOS, webMedia: media() });
		await page.getByRole('button', { name: `From ${OWN_SITE}…` }).click();
		// The question is about the site's images here, both of them, not one.
		await expect
			.element(
				page.getByText(
					t('webMedia.siteBody', { host: OWN_SITE, count: 2, n: '2' }),
					{ exact: false }
				)
			)
			.toBeVisible();
		await page
			.getByRole('button', { name: t('webMedia.onPage', { count: 2 }) })
			.click();
		await expect.poll(() => ownImgs().length).toBe(2);
		await expect
			.element(
				page.getByText("1 image from the web isn't shown", { exact: false })
			)
			.toBeVisible();
	});

	it('shows every cell image on asking', async () => {
		await render(Preview, { value: PHOTOS, webMedia: media() });
		await page.getByRole('button', { name: 'Show them' }).click();
		await expect.poll(() => ownImgs().length).toBe(2);
		expect(document.querySelector('.au-web-images')).toBeNull();
	});

	it("counts what the file's CSS would load, and lets it load on asking", async () => {
		const mark = `offer${Date.now()}`;
		await render(Preview, {
			value: { name: 'Ada' },
			css: `background-image: url(${WEB}/${mark}.png);`,
			webMedia: media()
		});
		const sheet = () =>
			document.querySelector('style[data-arbitrary-ui="custom"]')?.textContent
			?? '';
		// No button for its site: allowing a site doesn't cover the file's own CSS.
		await expect.poll(answers).toEqual(['Show it']);
		expect(sheet()).not.toContain(mark);
		await page.getByRole('button', { name: 'Show it' }).click();
		await expect.poll(sheet).toContain(`${mark}.png`);
	});

	it('offers nothing where the reader allowed every site', async () => {
		await render(Preview, { value: PHOTOS, webMedia: media({ sites: ['*'] }) });
		await expect.poll(() => ownImgs().length).toBe(2);
		expect(document.querySelector('.au-web-images')).toBeNull();
	});
});
