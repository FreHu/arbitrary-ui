// Several files as one document, as dropping them together on the web app does: picked in the
// Explorer, or a whole folder.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	pickContextMenu,
	example,
	explorerMenu,
	explorerRow,
	headings,
	preview,
	previewShows,
	previewText,
	utf16,
	withVSCode
} from './harness.ts';

test('Compare Folder in Arbitrary UI combines the files of a folder', () =>
	withVSCode(
		'compare-folder',
		{ examples: [example('04-comparisons/17-appsettings')] },
		async ({ page, step }) => {
			await step('right-click 17-appsettings → Compare Folder in Arbitrary UI');
			await explorerMenu(
				page,
				'17-appsettings',
				'Compare Folder in Arbitrary UI'
			);

			await step('one preview, a column per file');
			const view = preview(page);
			await previewShows(view, 'appsettings.Production');
			await previewShows(view, 'appsettings.Development');
		}
	));

test('a compared file saved as UTF-16 shows its text, its encoding found as every host finds it', () =>
	withVSCode(
		'compare-utf16',
		{
			files: {
				'cities/before.json': '{ "city": "Brno" }',
				'cities/after.json': utf16('{ "city": "Plzeň" }')
			}
		},
		async ({ page, step }) => {
			await step('right-click cities → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'cities', 'Compare Folder in Arbitrary UI');

			await step('after.json, saved as UTF-16, reads Plzeň beside Brno');
			const view = preview(page);
			await previewShows(view, 'Brno');
			await previewShows(view, 'Plzeň');
		}
	));

test('Compare in Arbitrary UI combines the files picked in the Explorer', () =>
	withVSCode(
		'compare-files',
		{ examples: [example('04-comparisons/19-dependency-upgrade')] },
		async ({ page, step }) => {
			await step('expand the folder, pick both package files');
			await explorerRow(page, '19-dependency-upgrade').click();
			await explorerRow(page, 'package.before.json').click();
			await explorerRow(page, 'package.after.json').click({
				modifiers: ['Control']
			});

			await step('right-click → Compare in Arbitrary UI');
			await explorerRow(page, 'package.after.json').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');

			await step(
				'the two versions side by side, named by what tells them apart'
			);
			const view = preview(page);
			assert.deepEqual(await headings(view), ['Key', 'before', 'after']);
			await page
				.locator('.tab', { hasText: 'Compare package.before + package.after' })
				.waitFor();
		}
	));

test("a compared folder's labels.json words all its files, each file's own labels its part", () =>
	withVSCode(
		'compare-labels',
		{
			files: {
				'shop/labels.json': '{ "status": { "en": "State" } }',
				'shop/orders.json': '[{ "status": "paid" }, { "status": "new" }]',
				'shop/orders.labels.json': '{ "status": { "en": "Order state" } }',
				'shop/invoices.json':
					'{ "issued": "2026-10-01", "rows": [{ "status": "due" }, { "status": "paid" }] }'
			}
		},
		async ({ page, step }) => {
			await step('right-click shop → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'shop', 'Compare Folder in Arbitrary UI');

			await step(
				"the orders' status as orders.labels.json words it, the invoices' as labels.json does"
			);
			const view = preview(page);
			await previewShows(view, 'Order state');
			await previewShows(view, 'State');
			assert.ok(!(await previewText(view)).includes('Status'));
		}
	));
