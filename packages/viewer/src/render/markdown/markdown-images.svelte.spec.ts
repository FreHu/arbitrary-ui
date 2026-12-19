import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { folderOf, folderPath } from '@arbitrary-ui/core/input/folder-path';
import Preview from '../Preview.svelte';
import type { WebMedia } from '../context';
import { renderOnce, renderView } from '../table-testing';
import '../layout.css';

const image = () =>
	new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'], {
		type: 'image/svg+xml'
	});

/** Holds a folder like a host: its files by their path from its root. */
const FOLDER = new Set([
	'docs/beside.png',
	'docs/img/flow.png',
	'assets/logo.png',
	'assets/my image.png'
]);

/**
 * Shows `text` as the markdown file at `file` in FOLDER, read as a host reads what it names (folderPath);
 * `asked` gets each path the viewer asks for.
 */
function showFile(
	text: string,
	{
		file = 'docs/links.md',
		asked = [] as string[],
		webMedia
	}: {
		file?: string;
		asked?: string[];
		webMedia?: WebMedia;
	} = {}
) {
	return renderView(Preview, {
		value: parseMarkdown(text),
		webMedia,
		localFile: (path: string) => {
			asked.push(path);
			const at = folderPath(folderOf(file), path);
			return Promise.resolve(at && FOLDER.has(at) ? image() : undefined);
		}
	});
}

/** Returns the page's images, by their alt text, once each has its address. */
async function imagesShown(...names: string[]) {
	for (const name of names)
		await expect
			.element(page.getByRole('img', { name, exact: true }))
			.toHaveAttribute('src', expect.stringMatching(/^blob:/));
}

/** Lists the requests the page made for any of `paths` from its own address. */
const requested = (paths: string[]) =>
	performance
		.getEntriesByType('resource')
		.map((e) => e.name)
		.filter((n) => paths.some((p) => n.includes(p)));

describe('markdown images by a path in the folder', () => {
	it('show from beside the file, below it, up within the folder, from its root, escaped, and in HTML', async () => {
		const asked: string[] = [];
		await showFile(
			'![Beside](beside.png) ![Flow](img/flow.png) ![Up](../assets/logo.png) ![Root](/assets/logo.png) ![Space](../assets/my%20image.png)\n\n<p align="center"><img src="../assets/logo.png" alt="Html" width="40"></p>\n\n<picture><source media="(prefers-color-scheme: dark)" srcset="img/flow.png"><img src="beside.png" alt="Pic"></picture>\n',
			{ asked }
		);
		await imagesShown('Beside', 'Flow', 'Up', 'Root', 'Space', 'Html', 'Pic');
		expect(asked).toContain('../assets/my image.png');
		expect(asked).toContain('/assets/logo.png');
		expect(
			document.querySelector('.au-markdown source')?.getAttribute('srcset')
		).toMatch(/^blob:/);
		expect(page.getByRole('img', { name: 'Html' }).element()).toHaveAttribute(
			'width',
			'40'
		);
	});

	it('read an image’s srcset from the folder too, each candidate with its density', async () => {
		const asked: string[] = [];
		await showFile(
			'<img src="beside.png" srcset="beside.png 1x, img/flow.png 2x" alt="Dense">\n',
			{ asked }
		);
		await imagesShown('Dense');
		expect(asked).toContain('img/flow.png');
		await expect
			.element(page.getByRole('img', { name: 'Dense' }))
			.toHaveAttribute(
				'srcset',
				expect.stringMatching(/^blob:\S+ 1x, blob:\S+ 2x$/)
			);
	});

	it('never asks the page’s own address for them', async () => {
		const paths = ['beside.png', 'flow.png', 'logo.png', 'gone.png'];
		// The browser keeps 250 entries by default and drops the rest, which would pass this vacuously.
		performance.setResourceTimingBufferSize(100_000);
		performance.clearResourceTimings();
		await showFile(
			'![Beside](beside.png) ![Flow](img/flow.png) <img src="/assets/logo.png" alt="Root"> ![Gone](gone.png)\n'
		);
		await imagesShown('Beside', 'Flow', 'Root');
		await expect
			.element(
				page.getByText(t('value.markdownImageMissing', { name: 'Gone' }))
			)
			.toBeVisible();
		for (const img of document.querySelectorAll('.au-markdown img'))
			expect(img.getAttribute('src')).toMatch(/^blob:/);
		expect(requested(paths)).toEqual([]);
	});

	it('say a file that isn’t there is missing, by its alt text, and why on hover', async () => {
		await showFile('Logo: ![Acme logo](assets/none.png)\n', {
			file: 'README.md'
		});
		const missing = page.getByText(
			t('value.markdownImageMissing', { name: 'Acme logo' })
		);
		await expect.element(missing).toBeVisible();
		await expect
			.element(missing)
			.toHaveAttribute(
				'title',
				expect.stringContaining("assets/none.png isn't in the opened folder")
			);
		expect(document.querySelector('.au-markdown img')).toBeNull();
	});

	it('say missing where the host has no folder (pasted text)', async () => {
		await render(Preview, { value: parseMarkdown('![Logo](logo.png)\n') });
		await expect
			.element(
				page.getByText(t('value.markdownImageMissing', { name: 'Logo' }))
			)
			.toBeVisible();
	});
});

const web = (on = false) => ({ sites: on ? ['*'] : [] });
const README =
	'# Acme\n\n[![Build](https://img.example.invalid/build.svg)](https://code.example.invalid/acme)\n\n![Screenshot](https://img.example.invalid/shot.png)\n\n| Badge |\n| --- |\n| ![Coverage](https://img.example.invalid/cov.svg) |\n';
const webImgs = () =>
	[...document.querySelectorAll('img')].filter((i) =>
		/^https:/.test(i.getAttribute('src') ?? '')
	);

describe('markdown images from the web, with web media off', () => {
	describe('in a readme', () => {
		const media = web();
		renderOnce(() => showFile(README, { webMedia: media }));

		it('keep the link an image was inside: its alt text goes where the author meant', async () => {
			const build = page.getByRole('link', { name: 'Build', exact: true });
			await expect
				.element(build)
				.toHaveAttribute('href', 'https://code.example.invalid/acme');
			expect(build.element().querySelector('a')).toBeNull();
			// One not in a link is a link to the image, as before.
			await expect
				.element(page.getByRole('link', { name: 'Screenshot' }))
				.toHaveAttribute('href', 'https://img.example.invalid/shot.png');
		});

		// Every site at once is a choice made in the settings only: nothing in a page can make it.
		it('offer to show them on this page, or to ask about their site', () => {
			const offer = document.querySelector('.au-web-images');
			expect(
				[...(offer?.querySelectorAll('button') ?? [])].map((b) =>
					b.textContent?.trim()
				)
			).toEqual(['Show them', 'From img.example.invalid…']);
		});

		it('say how many the page holds, load none, and show them on asking', async () => {
			await expect
				.element(
					page.getByText("3 images from the web aren't shown", {
						exact: false
					})
				)
				.toBeVisible();
			expect(webImgs()).toEqual([]);
			await page.getByRole('button', { name: 'Show them' }).click();
			await expect.poll(() => webImgs().length).toBe(3);
			for (const img of webImgs())
				expect(img.referrerPolicy).toBe('no-referrer');
			expect(
				page.getByRole('button', { name: 'Show them' }).query()
			).toBeNull();
		});
	});

	it('show unasked once the reader turned web media on', async () => {
		await showFile(README, { webMedia: web(true) });
		await expect.poll(() => webImgs().length).toBe(3);
		expect(document.querySelector('.au-web-images')).toBeNull();
	});

	it('show those from an allowed site, and count only the rest', async () => {
		const md =
			'![Logo](https://img.example.invalid/logo.png)\n\n![Pixel](https://track.example.test/p.gif)\n';
		await showFile(md, { webMedia: { sites: ['img.example.invalid'] } });
		await expect.poll(() => webImgs().length).toBe(1);
		expect(webImgs()[0].getAttribute('src')).toBe(
			'https://img.example.invalid/logo.png'
		);
		await expect
			.element(
				page.getByText("1 image from the web isn't shown", { exact: false })
			)
			.toBeVisible();
	});

	describe('asked about one site', () => {
		const TWO_SITES =
			'![Logo](https://img.example.invalid/logo.png)\n\n![Chart](https://img.example.invalid/chart.png)\n\n![Pixel](https://track.example.test/p.gif)\n';
		const fromImg = () =>
			page.getByRole('button', { name: 'From img.example.invalid…' });

		it('show that site’s images on this page when answered once, and not the other site’s', async () => {
			await showFile(TWO_SITES, { webMedia: { sites: [], allow: () => {} } });
			await fromImg().click();
			await page
				.getByRole('button', { name: t('webMedia.once', { kind: 'image' }) })
				.click();
			await expect.poll(() => webImgs().length).toBe(2);
			expect(
				webImgs().every((i) => i.src.startsWith('https://img.example.invalid/'))
			).toBe(true);
			await expect.element(fromImg()).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'From track.example.test…' }))
				.toBeVisible();
		});

		it('add the site to the reader’s list when answered always', async () => {
			const allowed: string[][] = [];
			await showFile(TWO_SITES, {
				webMedia: { sites: [], allow: (e) => allowed.push(e) }
			});
			await fromImg().click();
			await page
				.getByRole('button', {
					name: t('webMedia.alwaysSite', { site: 'img.example.invalid' })
				})
				.click();
			expect(allowed).toEqual([['img.example.invalid']]);
		});

		it('ask the host where it asks in its own window, and show them when it says yes', async () => {
			const asked: string[] = [];
			await showFile(TWO_SITES, {
				webMedia: {
					sites: [],
					ask: (url) => {
						asked.push(url);
						return Promise.resolve(true);
					}
				}
			});
			await fromImg().click();
			await expect.poll(() => webImgs().length).toBe(2);
			expect(asked).toEqual(['https://img.example.invalid/logo.png']);
		});
	});
});
