// Images on the web in the preview: off until the reader agrees, as in the web app; "Always" is
// the extension's setting. Needs the network: the image comes from img.shields.io.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	explorerMenu,
	explorerRow,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const trialFolder = join(
	repoRoot,
	'..',
	'research',
	'trials',
	'markdown-folder'
);
const shots = join(repoRoot, '..', '.scratch', 'frederik', 'vscode-web-media');

const BADGE = 'https://img.shields.io/badge/Arbitrary_UI-web_media-blue';
const notes = `# Notes\n\n![Badge](${BADGE})\n`;

/** Images in the preview whose address is on the web. */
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

test('web images show once the reader agrees, and Always turns on arbitraryUi.loadWebMedia', () =>
	withVSCode(
		'web-media',
		{ examples: [trialFolder], files: { 'notes.md': notes } },
		async ({ page, step, userDataDir }) => {
			mkdirSync(shots, { recursive: true });
			await step(
				'right-click markdown-folder/README.md → Open Arbitrary UI Preview to the Side'
			);
			await explorerRow(page, 'markdown-folder').click();
			await explorerMenu(
				page,
				'README.md',
				'Open Arbitrary UI Preview to the Side'
			);
			const view = preview(page);

			await step('its badges are not loaded: the preview offers to show them');
			await previewShows(view, "images from the web aren't shown");
			assert.equal(await webImages(view).count(), 0);
			await view
				.getByRole('button', { name: 'Always load from the web' })
				.waitFor();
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
				'notes.md: Show them stayed with the README, so its image is offered; Always load from the web'
			);
			await explorerMenu(
				page,
				'notes.md',
				'Open Arbitrary UI Preview to the Side'
			);
			await previewShows(view, "image from the web isn't shown");
			await view
				.getByRole('button', { name: 'Always load from the web' })
				.click();
			await webImageLoads(view);

			await step('the user settings now hold arbitraryUi.loadWebMedia: true');
			const settings = join(userDataDir, 'User', 'settings.json');
			const on = () =>
				/"arbitraryUi\.loadWebMedia":\s*true/.test(
					readFileSync(settings, 'utf8')
				);
			for (let i = 0; i < 50 && !on(); i++) await page.waitForTimeout(200);
			assert.ok(on(), 'arbitraryUi.loadWebMedia was not written');
		}
	));

test('with arbitraryUi.loadWebMedia on, a fresh preview loads web images without asking', () =>
	withVSCode(
		'web-media-setting',
		{
			files: { 'notes.md': notes },
			settings: { 'arbitraryUi.loadWebMedia': true }
		},
		async ({ page, step }) => {
			await step(
				'right-click notes.md → Open Arbitrary UI Preview to the Side'
			);
			await explorerMenu(
				page,
				'notes.md',
				'Open Arbitrary UI Preview to the Side'
			);
			const view = preview(page);

			await step('the image loads, and nothing offers it');
			await webImageLoads(view);
			assert.equal(await view.locator('.au-web-images').count(), 0);
		}
	));
