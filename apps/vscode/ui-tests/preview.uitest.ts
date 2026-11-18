// Opening a preview, and what it follows. In the web app the reader picks a file in the sidebar
// and edits it in Monaco; here VS Code's Explorer and editor do both.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	clickOpenPreview,
	example,
	explorerMenu,
	headings,
	openFile,
	preview,
	previewShows,
	previewText,
	utf16,
	withVSCode
} from './harness.ts';

test('the editor title button opens a preview beside the file', () =>
	withVSCode(
		'open-from-editor-title',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step('open 01-orders.json');
			await openFile(page, '01-orders.json');

			await step(
				'click Open Arbitrary UI Preview to the Side in the editor title'
			);
			await clickOpenPreview(page);

			await step('the preview shows the orders as a table');
			const view = preview(page);
			const columns = await headings(view);
			assert.ok(
				columns.some((c) => /^customer$/i.test(c)),
				columns.join(' | ')
			);
			await previewShows(view, 'ORD-202600001');

			await step('beside the editor, which keeps its file');
			assert.equal(await page.locator('.editor-group-container').count(), 2);
			await page.locator('.tab', { hasText: '01-orders.json' }).waitFor();
		}
	));

test('the Explorer opens a preview of a YAML file', () =>
	withVSCode(
		'open-from-explorer',
		{ examples: [example('02-objects')] },
		async ({ page, step }) => {
			await step('expand 02-objects in the Explorer');
			await page
				.locator('.explorer-folders-view .monaco-list-row', {
					hasText: '02-objects'
				})
				.click();

			await step(
				'right-click 57-kubernetes-manifests.yaml → Open Arbitrary UI Preview to the Side'
			);
			await explorerMenu(
				page,
				'57-kubernetes-manifests.yaml',
				'Open Arbitrary UI Preview to the Side'
			);

			await step('the preview shows the manifests');
			await previewShows(preview(page), 'Deployment');
		}
	));

test('the preview follows the active file, as picking one in the sidebar does', () =>
	withVSCode(
		'follows-active-file',
		{ examples: [example('01-tables'), example('02-objects')] },
		async ({ page, step }) => {
			await step('open 01-orders.json and its preview');
			await openFile(page, '01-orders.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');

			await step('open 05-user-profile.json: the preview switches to it');
			await page.locator('.editor-group-container').first().click();
			await openFile(page, '05-user-profile.json');
			await page.waitForTimeout(1000);
			const text = await previewText(view);
			assert.ok(!text.includes('ORD-202600001'), 'still shows the orders');

			await step('back to 01-orders.json: the orders again');
			await openFile(page, '01-orders.json');
			await previewShows(view, 'ORD-202600001');

			await step('only one preview, however many files were shown');
			assert.equal(
				await page
					.locator('.tab', { hasText: /^Preview|Arbitrary UI/ })
					.count(),
				1
			);
		}
	));

test('the preview shows what is saved: an edit shows on save, not before', () =>
	withVSCode(
		'updates-on-save',
		{
			files: {
				'people.json': JSON.stringify(
					[
						{ name: 'Ann Berg', city: 'Vienna' },
						{ name: 'Jan Svoboda', city: 'Brno' }
					],
					null,
					2
				)
			}
		},
		async ({ page, step, replaceText }) => {
			await step('open people.json and its preview');
			await openFile(page, 'people.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Ann Berg');

			await step('rename Ann to Anna in the editor, unsaved');
			await page.locator('.tab', { hasText: 'people.json' }).click();
			await replaceText(
				JSON.stringify(
					[
						{ name: 'Anna Berg', city: 'Vienna' },
						{ name: 'Jan Svoboda', city: 'Brno' }
					],
					null,
					2
				)
			);
			await page.waitForTimeout(1000);
			assert.ok(
				(await previewText(view)).includes('Ann Berg'),
				'the preview shows unsaved text'
			);

			await step('save: the preview shows Anna');
			await page.keyboard.press('Control+S');
			await previewShows(view, 'Anna Berg');
		}
	));

test('a data file saved as UTF-16 shows its text, its encoding found as every host finds it', () =>
	withVSCode(
		'preview-utf16',
		{
			files: { 'cities.json': utf16('[{ "city": "Plzeň", "people": 168000 }]') }
		},
		async ({ page, step }) => {
			await step(
				'open cities.json, saved as UTF-16 with a byte-order mark, and its preview'
			);
			await openFile(page, 'cities.json');
			await clickOpenPreview(page);

			await step('the preview reads it: Plzeň, not the bytes as UTF-8');
			await previewShows(preview(page), 'Plzeň');
		}
	));
