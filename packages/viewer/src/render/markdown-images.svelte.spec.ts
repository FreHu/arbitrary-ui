import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { folderOf, folderPath } from '@arbitrary-ui/core/input/folder-path';
import Preview from './Preview.svelte';
import './layout.css';

const picture = () =>
	new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'], {
		type: 'image/svg+xml'
	});

/** A folder as a host holds it: its files by their path from its root. */
const FOLDER = new Set([
	'docs/beside.png',
	'docs/img/flow.png',
	'assets/logo.png',
	'assets/my image.png'
]);

/**
 * `text` as the markdown file at `file` in FOLDER, read as a host reads what it names (folderPath);
 * `asked` gets each path the viewer asks for.
 */
function showFile(
	text: string,
	{
		file = 'docs/links.md',
		asked = [] as string[],
		webMedia,
		blocksWebMedia
	}: {
		file?: string;
		asked?: string[];
		webMedia?: { on: boolean; turnOn(): void };
		blocksWebMedia?: boolean;
	} = {}
) {
	return render(Preview, {
		value: parseMarkdown(text),
		webMedia,
		blocksWebMedia,
		localFile: (path: string) => {
			asked.push(path);
			const at = folderPath(folderOf(file), path);
			return Promise.resolve(at && FOLDER.has(at) ? picture() : undefined);
		}
	});
}

/** The page's images, by their alt text, once each has its address. */
async function imagesShown(...names: string[]) {
	for (const name of names)
		await expect
			.element(page.getByRole('img', { name, exact: true }))
			.toHaveAttribute('src', expect.stringMatching(/^blob:/));
}

/** Requests the page made for any of `paths` from its own address. */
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

	it('never asks the page’s own address for them', async () => {
		const paths = ['beside.png', 'flow.png', 'logo.png', 'gone.png'];
		performance.clearResourceTimings();
		await showFile(
			'![Beside](beside.png) ![Flow](img/flow.png) <img src="/assets/logo.png" alt="Root"> ![Gone](gone.png)\n'
		);
		await imagesShown('Beside', 'Flow', 'Root');
		await expect.element(page.getByText('Missing image: Gone')).toBeVisible();
		for (const img of document.querySelectorAll('.au-markdown img'))
			expect(img.getAttribute('src')).toMatch(/^blob:/);
		expect(requested(paths)).toEqual([]);
	});

	it('say a file that isn’t there is missing, by its alt text, and why on hover', async () => {
		await showFile('Logo: ![Acme logo](assets/none.png)\n', {
			file: 'README.md'
		});
		const missing = page.getByText('Missing image: Acme logo');
		await expect.element(missing).toBeVisible();
		await expect
			.element(missing)
			.toHaveAttribute(
				'title',
				expect.stringContaining("assets/none.png isn't in the opened folder")
			);
		expect(document.querySelector('.au-markdown img')).toBeNull();
	});

	it('refuse a path above the opened folder', async () => {
		await showFile('![Above](../../outside.png) ![Root up](/../outside.png)\n');
		await expect.element(page.getByText('Missing image: Above')).toBeVisible();
		await expect
			.element(page.getByText('Missing image: Root up'))
			.toBeVisible();
	});

	it('say missing where the host has no folder (pasted text)', async () => {
		await render(Preview, { value: parseMarkdown('![Logo](logo.png)\n') });
		await expect.element(page.getByText('Missing image: Logo')).toBeVisible();
	});
});
