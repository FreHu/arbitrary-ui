// Several files as one document: picked in the Explorer, or a whole folder; and files saved as
// UTF-16, compared or alone.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
	answerSaveDialog,
	clickOpenPreview,
	example,
	explorerMenu,
	explorerRow,
	headings,
	jsonOnceHolding,
	openFile,
	pickContextMenu,
	preview,
	previewShows,
	previewText,
	session,
	utf16
} from './harness.ts';

/** Holds the example workbook, compared with a copy of itself. */
const workbook = new Uint8Array(
	readFileSync(
		join(
			import.meta.dirname,
			'../../../packages/spreadsheets/src/examples/tables/excel-workbook.xlsx'
		)
	)
);

describe('comparing files, and files saved as UTF-16', () => {
	const vs = session('compare', {
		examples: [
			example('comparisons/dependency-upgrade'),
			example('comparisons/appsettings')
		],
		files: {
			'cities/before.json': '{ "city": "Brno" }',
			'cities/after.json': utf16('{ "city": "Plzeň" }'),
			'shop/aui.json': '{ "status": { "label": { "en": "State" } } }',
			'shop/orders.json': '[{ "status": "paid" }, { "status": "new" }]',
			'shop/orders.aui.json':
				'{ "status": { "label": { "en": "Order state" } } }',
			'shop/invoices.json':
				'{ "issued": "2026-10-01", "rows": [{ "status": "due" }, { "status": "paid" }] }',
			'cities.json': utf16('[{ "city": "Plzeň", "people": 168000 }]'),
			'calls/first.json': '{ "requestId": "a1", "status": "Shipped" }',
			'calls/second.json': '{ "requestId": "b2", "status": "SHIPPED" }',
			'calls/api-rules.aui.json': '{ "requestId": { "compare": false } }',
			'deliveries/monday.json': '{ "parcel": "p1", "status": "Late" }',
			'deliveries/tuesday.json': '{ "parcel": "p2", "status": "LATE" }',
			'workbooks/may.xlsx': workbook,
			'workbooks/june.xlsx': workbook
		}
	});

	test('Compare in Arbitrary UI combines the files picked in the Explorer', () =>
		vs.run('compare-files', async ({ page, step }) => {
			await step('expand the folder, pick both package files');
			await explorerRow(page, 'dependency-upgrade').click();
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
			await step('right-click appsettings → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'appsettings', 'Compare Folder in Arbitrary UI');

			await step('one preview, a column per file');
			const view = preview(page);
			await previewShows(view, 'appsettings.Production');
			await previewShows(view, 'appsettings.Development');
		}));

	test('a compared file saved as UTF-16 shows its text, its encoding found the same way in every host', () =>
		vs.run('compare-utf16', async ({ page, step }) => {
			await step('right-click cities → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'cities', 'Compare Folder in Arbitrary UI');

			await step('after.json, saved as UTF-16, reads Plzeň beside Brno');
			const view = preview(page);
			await previewShows(view, 'Brno');
			await previewShows(view, 'Plzeň');
		}));

	test('Save view in a comparison asks which aui file keeps its rules, and writes them there', () =>
		vs.run('compare-save-rules', async ({ page, folder, step }) => {
			await step('pick first.json and second.json, Compare in Arbitrary UI');
			await explorerRow(page, 'calls').click();
			await explorerRow(page, 'first.json').click();
			await explorerRow(page, 'second.json').click({
				modifiers: ['Control']
			});
			await explorerRow(page, 'second.json').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			const view = preview(page);
			await previewShows(view, 'SHIPPED');

			await step('Ignore… → Letter case: the strip offers to save it');
			await view.getByRole('button', { name: /^Ignore…/ }).click();
			await view.getByLabel('Letter case').check();
			await view.locator('.au-save-view').waitFor();

			await step(
				'Save view: the files in the folder holding rules are offered'
			);
			await view.getByRole('button', { name: 'Save view' }).click();
			const offered = page.locator('.quick-input-widget .monaco-list-row');
			await offered.filter({ hasText: 'api-rules.aui.json' }).click();

			await step('the rule is written into api-rules.aui.json, beside its own');
			const rules = join(folder, 'calls', 'api-rules.aui.json');
			assert.deepEqual(await jsonOnceHolding(rules, 'ignoreCase'), {
				requestId: { compare: false },
				$: { compare: { ignoreCase: true } }
			});
			await step('the comparison now says where its rules come from');
			await view
				.locator('.au-rules-from', { hasText: 'api-rules.aui.json' })
				.waitFor();
		}));

	test('a new rules file named without .aui.json gets it added', () =>
		vs.run('compare-rules-name', async ({ page, folder, step }) => {
			await step('pick monday.json and tuesday.json, Compare in Arbitrary UI');
			await explorerRow(page, 'deliveries').click();
			await explorerRow(page, 'monday.json').click();
			await explorerRow(page, 'tuesday.json').click({
				modifiers: ['Control']
			});
			await explorerRow(page, 'tuesday.json').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			const view = preview(page);
			await previewShows(view, 'LATE');

			await step('Ignore… → Letter case, Save view → New file…');
			await view.getByRole('button', { name: /^Ignore…/ }).click();
			await view.getByLabel('Letter case').check();
			await view.locator('.au-save-view').waitFor();
			await view.getByRole('button', { name: 'Save view' }).click();
			await page
				.locator('.quick-input-widget .monaco-list-row', {
					hasText: 'New file…'
				})
				.click();

			await step(
				'name it delivery-rules.json: delivery-rules.aui.json is written'
			);
			const dir = join(folder, 'deliveries');
			await answerSaveDialog(page, join(dir, 'delivery-rules.json'));
			assert.deepEqual(
				await jsonOnceHolding(
					join(dir, 'delivery-rules.aui.json'),
					'ignoreCase'
				),
				{ $: { compare: { ignoreCase: true } } }
			);
			assert.equal(existsSync(join(dir, 'delivery-rules.json')), false);
		}));

	test('two workbooks compare as the documents they open as, none left out', () =>
		vs.run('compare-workbooks', async ({ page, step }) => {
			await step('right-click workbooks → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'workbooks', 'Compare Folder in Arbitrary UI');

			await step(
				'both read through the spreadsheets plugin: their sheets show'
			);
			const view = preview(page);
			await previewShows(view, 'Monthly totals');
			assert.equal(
				await page
					.locator('.notifications-toasts', {
						hasText: 'left out of the comparison'
					})
					.count(),
				0
			);
		}));

	test("a compared folder's aui.json labels all its files, each file's own aui file its part", () =>
		vs.run('compare-aui', async ({ page, step }) => {
			await step('right-click shop → Compare Folder in Arbitrary UI');
			await explorerMenu(page, 'shop', 'Compare Folder in Arbitrary UI');

			await step(
				"the orders' status as orders.aui.json labels it, the invoices' as aui.json does"
			);
			const view = preview(page);
			await previewShows(view, 'Order state');
			await previewShows(view, 'State');
			assert.ok(!(await previewText(view)).includes('Status'));
		}));

	test('a data file saved as UTF-16 shows its text, its encoding found the same way in every host', () =>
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
