// Tests several files as one document, as dropping them together on the web app does: picked in the
// Explorer, or a whole folder; and files saved as UTF-16, compared or alone. One VS Code for all.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	clickOpenPreview,
	example,
	explorerMenu,
	explorerRow,
	headings,
	openFile,
	pickContextMenu,
	preview,
	previewShows,
	previewText,
	session,
	utf16
} from './harness.ts';

describe('comparing files, and files saved as UTF-16', () => {
	const vs = session('compare', {
		examples: [
			example('04-comparisons/19-dependency-upgrade'),
			example('04-comparisons/17-appsettings')
		],
		files: {
			'cities/before.json': '{ "city": "Brno" }',
			'cities/after.json': utf16('{ "city": "Plzeň" }'),
			'shop/labels.json': '{ "status": { "en": "State" } }',
			'shop/orders.json': '[{ "status": "paid" }, { "status": "new" }]',
			'shop/orders.labels.json': '{ "status": { "en": "Order state" } }',
			'shop/invoices.json':
				'{ "issued": "2026-10-01", "rows": [{ "status": "due" }, { "status": "paid" }] }',
			'cities.json': utf16('[{ "city": "Plzeň", "people": 168000 }]')
		}
	});

	test('Compare in Arbitrary UI combines the files picked in the Explorer', () =>
		vs.run('compare-files', async ({ page, step }) => {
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
		}));

	test('Compare Folder in Arbitrary UI combines the files of a folder', () =>
		vs.run('compare-folder', async ({ page, step }) => {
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
		}));

	test('a compared file saved as UTF-16 shows its text, its encoding found as every host finds it', () =>
		vs.run('compare-utf16', async ({ page, step }) => {
			await step('right-click cities → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'cities', 'Compare Folder in Arbitrary UI');

			await step('after.json, saved as UTF-16, reads Plzeň beside Brno');
			const view = preview(page);
			await previewShows(view, 'Brno');
			await previewShows(view, 'Plzeň');
		}));

	test("a compared folder's labels.json words all its files, each file's own labels its part", () =>
		vs.run('compare-labels', async ({ page, step }) => {
			await step('right-click shop → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'shop', 'Compare Folder in Arbitrary UI');

			await step(
				"the orders' status as orders.labels.json words it, the invoices' as labels.json does"
			);
			const view = preview(page);
			await previewShows(view, 'Order state');
			await previewShows(view, 'State');
			assert.ok(!(await previewText(view)).includes('Status'));
		}));

	test('a data file saved as UTF-16 shows its text, its encoding found as every host finds it', () =>
		vs.run('preview-utf16', async ({ page, step }) => {
			await step(
				'open cities.json, saved as UTF-16 with a byte-order mark, and its preview'
			);
			await openFile(page, 'cities.json');
			await clickOpenPreview(page);

			await step('the preview reads it: Plzeň, not the bytes as UTF-8');
			await previewShows(preview(page), 'Plzeň');
		}));
});
