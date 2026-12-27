// Covers: images and sound from the web
// Images on the web in the preview: off until the reader agrees to a page's, or turns on the
// extension's setting. Needs the network: the image comes from img.shields.io.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	explorerMenu,
	explorerRow,
	preview,
	previewShows,
	fixture,
	session
} from './harness.ts';
import { screenshotDir } from '../../../scripts/lib/screenshot-dir.ts';

const trialFolder = fixture('markdown-folder');
const shots = screenshotDir('vscode-web-media');

const BADGE = 'https://img.shields.io/badge/Arbitrary_UI-web_media-blue';
const notes = `# Notes\n\n![Badge](${BADGE})\n`;

/** Finds the images in the preview whose address is on the web. */
const webImages = (view: FrameLocator) => view.locator('img[src^="https:"]');

/** Waits until the first web image has loaded: the policy let it in and the site answered. */
async function webImageLoads(view: FrameLocator) {
	const img = webImages(view).first();
	await img.waitFor({ timeout: 20_000 });
	for (let i = 0; i < 100; i++) {
		if (
			await img.evaluate(
				(el: HTMLImageElement) => el.complete && el.naturalWidth > 0
			)
		)
			return;
		await new Promise((r) => setTimeout(r, 200));
	}
	assert.fail('the image from the web never loaded');
}

const previewFrame = (page: Page) =>
	page.locator('iframe.webview.ready').filter({ visible: true }).first();

describe('images from the web', () => {
	const vs = session('web-media', {
		examples: [trialFolder],
		files: {
			'notes.md': notes,
			'later.md': notes,
			'songs.json': '{ "intro": "https://cdn.example.invalid/intro.mp3" }'
		}
	});

	// The question is VS Code's, not the preview's: nothing in the preview can add a site.
	test('a sound from the web asks in a VS Code dialog, whose Always adds its site to the user settings', () =>
		vs.run('web-media-site', async ({ page, step, userDataDir }) => {
			await step('right-click songs.json → Open Arbitrary UI to the Side');
			await explorerMenu(page, 'songs.json', 'Open Arbitrary UI to the Side');
			const view = preview(page);

			await step('Play: VS Code asks, offering the site and its domain');
			// Exact: "Display settings" holds "play" too.
			await view.getByRole('button', { name: 'Play', exact: true }).click();
			const dialog = page.locator('.monaco-dialog-box');
			await dialog.filter({ hasText: 'cdn.example.invalid' }).waitFor();
			assert.equal(await view.locator('dialog[open]').count(), 0);
			await dialog
				.getByRole('button', { name: 'Always from cdn.example.invalid' })
				.waitFor();
			await dialog
				.getByRole('button', {
					name: 'Always from example.invalid and its subdomains'
				})
				.waitFor();
			mkdirSync(shots, { recursive: true });
			await page.screenshot({ path: join(shots, 'vscode-question.png') });

			await step('Always from cdn.example.invalid: the user settings keep it');
			await dialog
				.getByRole('button', { name: 'Always from cdn.example.invalid' })
				.click();
			const file = join(userDataDir, 'User', 'settings.json');
			const kept = () =>
				/"arbitraryUi\.webMediaSites":\s*\[\s*"cdn\.example\.invalid"\s*\]/.test(
					readFileSync(file, 'utf8')
				);
			for (let i = 0; i < 50 && !kept(); i++) await page.waitForTimeout(200);
			assert.ok(kept(), 'arbitraryUi.webMediaSites was not written');
		}));

	test('web images show once the reader agrees, and only on that page', () =>
		vs.run('web-media', async ({ page, step, userDataDir }) => {
			mkdirSync(shots, { recursive: true });
			await step(
				'right-click markdown-folder/README.md → Open Arbitrary UI to the Side'
			);
			await explorerRow(page, 'markdown-folder').click();
			await explorerMenu(page, 'README.md', 'Open Arbitrary UI to the Side');
			const view = preview(page);

			await step(
				'its badges are not loaded: the preview offers to show them on this page, or from one site'
			);
			await previewShows(view, "images from the web aren't shown");
			assert.equal(await webImages(view).count(), 0);
			const offer = view.locator('.au-web-images');
			assert.deepEqual(
				(await offer.getByRole('button').allTextContents()).map((s) =>
					s.trim()
				),
				['Show them', 'From img.shields.io…', 'From codecov.io…']
			);
			await previewFrame(page).screenshot({
				path: join(shots, 'readme-before.png')
			});

			await step('Show them: the badges load');
			await view.getByRole('button', { name: 'Show them' }).click();
			await webImageLoads(view);
			await page.waitForTimeout(1500);
			await previewFrame(page).screenshot({
				path: join(shots, 'readme-after-show-them.png')
			});

			await step(
				'notes.md: Show them stayed with the README, so its image is offered again'
			);
			await explorerMenu(page, 'notes.md', 'Open Arbitrary UI to the Side');
			await previewShows(view, "image from the web isn't shown");
			assert.equal(await webImages(view).count(), 0);

			await step(
				'the user settings still leave arbitraryUi.loadWebMedia unset'
			);
			const settings = readFileSync(
				join(userDataDir, 'User', 'settings.json'),
				'utf8'
			);
			assert.doesNotMatch(settings, /arbitraryUi\.loadWebMedia/);
		}));

	// later.md is a file no preview has shown yet; the setting is read each time a preview opens.
	test('with arbitraryUi.loadWebMedia on, a fresh preview loads web images without asking', () =>
		vs.run('web-media-setting', async ({ page, step, userDataDir }) => {
			await step('turn on arbitraryUi.loadWebMedia in the user settings');
			const file = join(userDataDir, 'User', 'settings.json');
			const settings = JSON.parse(readFileSync(file, 'utf8')) as Record<
				string,
				unknown
			>;
			writeFileSync(
				file,
				JSON.stringify(
					{ ...settings, 'arbitraryUi.loadWebMedia': true },
					null,
					2
				)
			);
			await page.waitForTimeout(1000);

			await step('right-click later.md → Open Arbitrary UI to the Side');
			await explorerMenu(page, 'later.md', 'Open Arbitrary UI to the Side');
			const view = preview(page);

			await step('the image loads, and nothing offers it');
			await webImageLoads(view);
			assert.equal(await view.locator('.au-web-images').count(), 0);
		}));
});
