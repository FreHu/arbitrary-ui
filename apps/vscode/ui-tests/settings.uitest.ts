// The extension's settings: the theme picker that sits in the web app's header is a setting here.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
	example,
	clickOpenPreview,
	openFile,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

void test('arbitraryUi.theme restyles an open preview', () =>
	withVSCode(
		'theme',
		{ examples: [example('01-tables')] },
		async ({ page, step, userDataDir }) => {
			await step('open 01-orders.json and its preview, plain');
			await openFile(page, '01-orders.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');
			const root = view.locator('.au-root').first();
			const font = () => root.evaluate((el) => getComputedStyle(el).fontFamily);
			assert.doesNotMatch(await font(), /mono/i);

			await step('set arbitraryUi.theme to "terminal" in the settings');
			const settings = join(userDataDir, 'User', 'settings.json');
			writeFileSync(
				settings,
				JSON.stringify({
					...JSON.parse(readFileSync(settings, 'utf8')),
					'arbitraryUi.theme': 'terminal'
				})
			);

			await step('the preview turns monospace, green on black');
			for (let i = 0; i < 50 && !/mono/i.test(await font()); i++)
				await page.waitForTimeout(200);
			assert.match(await font(), /mono/i);
		}
	));
