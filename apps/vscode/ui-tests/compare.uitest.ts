// Covers: comparing files or folders, VS Code's own diffs, workbooks and UTF-16 in a comparison
// Several files as one document: picked in the Explorer, or a whole folder; and files saved as
// UTF-16, compared or alone.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator } from 'playwright';
import {
	answerSaveDialog,
	clickOpenPreview,
	example,
	explorerMenu,
	explorerRow,
	headings,
	jsonOnceHolding,
	openWithArbitraryUi,
	openFile,
	pickContextMenu,
	preview,
	previewShows,
	previewText,
	session,
	unsavedViewButton,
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

/** Reads an image of the extension's own (its icon, a Marketplace screenshot) by its path from here. */
const image = (path: string) =>
	new Uint8Array(readFileSync(join(import.meta.dirname, path)));

/**
 * Waits until `count` images at `selector` are drawn: read from their files, not shown as missing.
 * An img is decoded; a canvas (a gallery's thumbnail) has its image's pixels.
 */
async function drawn(view: FrameLocator, selector: string, count: number) {
	const images = view.locator(selector);
	await images.nth(count - 1).waitFor();
	await images.evaluateAll((all) =>
		Promise.all(
			all.map((p) =>
				p instanceof HTMLImageElement
					? p.decode()
					: (p as HTMLCanvasElement).width > 0 || Promise.reject(p)
			)
		)
	);
	assert.equal(await images.count(), count);
}

/** Ignores letter case in the comparison and waits until Save view offers to save it. */
async function ignoreLetterCase(view: FrameLocator) {
	await view.getByRole('button', { name: /^Ignore…/ }).click();
	await view.getByLabel('Letter case').check();
	await unsavedViewButton(view).waitFor();
}

describe('comparing files, and files saved as UTF-16', () => {
	const vs = session('compare', {
		examples: [
			example('fixtures/dependency-upgrade'),
			example('comparisons/config-per-environment')
		],
		files: {
			'notes/plan-before.md': '# Plan\n\nPack on Friday.\n',
			'notes/plan-after.md': '# Plan\n\nPack on Thursday.\n',
			'deals/contract.md': '# Contract\n\nPay in May.\n',
			'deals/contract-v2.md': '# Contract\n\nPay in June.\n',
			'drafts/before/terms.md': '# Terms\n\nOne year.\n',
			'drafts/after/terms.md': '# Terms\n\nTwo years.\n',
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
			'people/may.csv': 'id,email\n1,ann@example.com\n2,bob@example.com\n',
			'people/june.csv': 'id,email\n1,ann@example.com\n2,eva@example.com\n',
			'people/people-rules.aui.json': '{ "ean": { "compare": false } }',
			'labels-old/aui.json': '{ "status": { "label": "State" } }',
			'labels-old/labels.zip': 'PK',
			'labels-new/aui.json': '{ "status": { "label": "Status" } }',
			'workbooks/may.xlsx': workbook,
			'workbooks/june.xlsx': workbook,
			'shots/icon.png': image('../icon.png'),
			'shots/compare-folder.png': image('../media/compare-folder.png'),
			'brand/old/logo.png': image('../icon.png'),
			'brand/new/logo.png': image('../media/compare-folder.png'),
			'album/icon.png': image('../icon.png'),
			'album/compare-folder.png': image('../media/compare-folder.png'),
			'album/follow-cursor.gif': image('../media/follow-cursor.gif')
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

	test("Compare in Arbitrary UI on two markdown files opens VS Code's own diff of their text", () =>
		vs.run('compare-markdown', async ({ page, step }) => {
			await step('pick both notes, right-click → Compare in Arbitrary UI');
			await explorerRow(page, 'notes').click();
			await explorerRow(page, 'plan-after.md').click();
			await explorerRow(page, 'plan-before.md').click({
				modifiers: ['Control']
			});
			await explorerRow(page, 'plan-before.md').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');

			await step('a text diff, the before on the left, though picked second');
			await page
				.locator('.tab', { hasText: 'plan-before.md ↔ plan-after.md' })
				.waitFor();
			await page.locator('.monaco-diff-editor').first().waitFor();

			await step('two names with no version word stay as picked');
			await explorerRow(page, 'deals').click();
			await explorerRow(page, 'contract.md').click();
			await explorerRow(page, 'contract-v2.md').click({
				modifiers: ['Control']
			});
			await explorerRow(page, 'contract-v2.md').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			await page
				.locator('.tab', { hasText: 'contract.md ↔ contract-v2.md' })
				.waitFor();

			await step('two files of one name go by their folders, and are named so');
			await explorerRow(page, 'drafts').click();
			await explorerRow(page, 'after').click();
			await explorerRow(page, 'before').click();
			const terms = explorerRow(page, 'terms.md');
			await terms.nth(1).waitFor();
			await terms.first().click();
			await terms.nth(1).click({ modifiers: ['Control'] });
			await terms.nth(1).click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			await page
				.locator('.tab', { hasText: 'before/terms.md ↔ after/terms.md' })
				.waitFor();
		}));

	test("VS Code's Compare Selected on two images shows one over the other, their details compared", () =>
		vs.run('compare-images', async ({ page, step }) => {
			await step('pick both images, right-click → Compare Selected');
			await explorerRow(page, 'shots').click();
			await explorerRow(page, 'compare-folder.png').click();
			await explorerRow(page, 'icon.png').click({ modifiers: ['Control'] });
			await explorerRow(page, 'icon.png').click({ button: 'right' });
			await pickContextMenu(page, 'Compare Selected');

			await step(
				'one panel in place of the diff: the slider, and the details side by side'
			);
			await page
				.locator('.tab', { hasText: 'Compare compare-folder.png ↔ icon.png' })
				.waitFor();
			const view = preview(page);
			await view.getByRole('slider').waitFor();
			await drawn(view, '.au-image-compare img', 2);
			await previewShows(view, 'Differences only');

			await step('Highlight counts the pixels that differ');
			await view
				.getByRole('combobox', { name: 'Show the two images' })
				.selectOption({ label: 'Highlight' });
			await previewShows(view, 'pixels differ');
			assert.deepEqual(await headings(view), [
				'Key',
				'compare-folder.png',
				'icon.png'
			]);
		}));

	test('two pictures of one name are named by their folders, each its own picture', () =>
		vs.run('compare-one-name', async ({ page, step }) => {
			await step('pick both logos, right-click → Compare in Arbitrary UI');
			await explorerRow(page, 'brand').click();
			await explorerRow(page, 'new').click();
			await explorerRow(page, 'old').click();
			const logos = explorerRow(page, 'logo.png');
			await logos.nth(1).waitFor();
			await logos.first().click();
			await logos.nth(1).click({ modifiers: ['Control'] });
			await logos.nth(1).click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');

			await step('the folders name them, and two different pictures show');
			const view = preview(page);
			await drawn(view, '.au-image-compare img', 2);
			assert.deepEqual(await headings(view), [
				'Key',
				'new/logo.png',
				'old/logo.png'
			]);
			const widths = await view
				.locator('.au-image-compare img')
				.evaluateAll((all) =>
					all.map((p) => (p as HTMLImageElement).naturalWidth)
				);
			assert.equal(new Set(widths).size, 2);
		}));

	test("Alt+click on an animated GIF's frame row focuses the frame; nothing tries to open the GIF as text", () =>
		vs.run('gif-frame-alt-click', async ({ page, step }) => {
			await step('album → follow-cursor.gif, Open With… Arbitrary UI');
			await explorerRow(page, 'album').click();
			await openWithArbitraryUi(page, 'follow-cursor.gif');
			const view = preview(page);
			await view.locator('.au-frames-thumb').nth(2).waitFor();

			await step("Alt+click the third frame's row in the table");
			await view
				.locator('tr', { has: view.getByText('Disposal') })
				.locator('xpath=ancestor::table//tbody/tr')
				.nth(2)
				.locator('.au-td')
				.first()
				.click({ modifiers: ['Alt'] });

			await step('the third frame is picked in the strip, and no warning');
			await view.locator('.au-frames-thumb.picked').waitFor();
			assert.match(
				(await view
					.locator('.au-frames-thumb.picked')
					.getAttribute('aria-label')) ?? '',
				/^Frame 3,/
			);
			await page.waitForTimeout(1000);
			assert.equal(
				await page
					.locator('.notifications-toasts', { hasText: 'failed' })
					.count(),
				0
			);
		}));

	test('a diff of two images keeps its sides: the one selected for compare first, whatever the names', () =>
		vs.run('compare-images-order', async ({ page, step }) => {
			await step(
				'icon.png → Select for Compare, compare-folder.png → Compare with Selected'
			);
			await explorerRow(page, 'shots').click();
			await explorerMenu(page, 'icon.png', 'Select for Compare');
			await explorerMenu(page, 'compare-folder.png', 'Compare with Selected');

			await step('icon.png stays the first side, though its name sorts after');
			await page
				.locator('.tab', { hasText: 'Compare icon.png ↔ compare-folder.png' })
				.waitFor();
			const view = preview(page);
			await view.getByRole('slider').waitFor();
			assert.deepEqual(await headings(view), [
				'Key',
				'icon.png',
				'compare-folder.png'
			]);
		}));

	test('Open Folder in Arbitrary UI on a folder of images shows each in the gallery', () =>
		vs.run('compare-folder-images', async ({ page, step }) => {
			await step('right-click album → Open Folder in Arbitrary UI');
			await explorerMenu(page, 'album', 'Open Folder in Arbitrary UI');

			await step('the three thumbnails drawn from the files');
			await drawn(preview(page), '.au-gallery-thumb canvas', 3);

			await step('the table under them says when each file last changed');
			await previewShows(preview(page), 'Modified');
		}));

	test('Open Folder in Arbitrary UI combines the files of a folder', () =>
		vs.run('compare-folder', async ({ page, step }) => {
			await step('right-click appsettings → Open Folder in Arbitrary UI');
			await explorerMenu(
				page,
				'config-per-environment',
				'Open Folder in Arbitrary UI'
			);

			await step('one preview, a column per file');
			const view = preview(page);
			await previewShows(view, 'appsettings.Production');
			await previewShows(view, 'appsettings.Development');
		}));

	test('a file saved as UTF-16 shows its text, compared or alone, its encoding found the same way in every host', () =>
		vs.run('compare-utf16', async ({ page, step }) => {
			await step('right-click cities → Open Folder in Arbitrary UI');
			await explorerMenu(page, 'cities', 'Open Folder in Arbitrary UI');

			await step('after.json, saved as UTF-16, reads Plzeň beside Brno');
			const view = preview(page);
			await previewShows(view, 'Brno');
			await previewShows(view, 'Plzeň');

			await step('cities.json alone, saved as UTF-16, reads Plzeň too');
			await openFile(page, 'cities.json');
			await clickOpenPreview(page);
			await previewShows(preview(page), '168,000');
		}));

	test('the aui.json of two folders is compared as data, no warning about options', () =>
		vs.run('compare-aui-files', async ({ page, step }) => {
			await step('pick both aui.json, Compare in Arbitrary UI');
			await explorerRow(page, 'labels-old').click();
			await explorerRow(page, 'labels-new').click();
			const files = explorerRow(page, 'aui.json');
			await files.nth(1).waitFor();
			await files.nth(0).click();
			await files.nth(1).click({ modifiers: ['Control'] });
			await files.nth(1).click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			const view = preview(page);
			assert.deepEqual(await headings(view), ['Key', 'old', 'new']);
			assert.equal(await page.locator('.notification-toast').count(), 0);
		}));

	test('aui.json picked beside a file the preview can’t open shows as its data', () =>
		vs.run('compare-aui-alone', async ({ page, step }) => {
			await step('pick aui.json and labels.zip, Compare in Arbitrary UI');
			await explorerRow(page, 'labels-old').click();
			await explorerRow(page, 'aui.json').click();
			await explorerRow(page, 'labels.zip').click({ modifiers: ['Control'] });
			await explorerRow(page, 'labels.zip').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			await previewShows(preview(page), 'State');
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
			await ignoreLetterCase(view);

			await step(
				'Save view: the files in the folder holding rules are offered'
			);
			await unsavedViewButton(view).click();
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

	test('Save view in a comparison keeps a mask too, beside what the rules file holds', () =>
		vs.run('compare-save-mask', async ({ page, folder, step }) => {
			await step('pick may.csv and june.csv, Compare in Arbitrary UI');
			await explorerRow(page, 'people').click();
			await explorerRow(page, 'may.csv').click();
			await explorerRow(page, 'june.csv').click({ modifiers: ['Control'] });
			await explorerRow(page, 'june.csv').click({ button: 'right' });
			await pickContextMenu(page, 'Compare in Arbitrary UI');
			const view = preview(page);
			await previewShows(view, 'eva@example.com');

			await step('Email → Settings → Mask → Hide all: both sides are hidden');
			await view
				.locator('.au-td[data-key="email"]')
				.first()
				.click({ button: 'right' });
			await view.getByRole('menuitemradio', { name: 'Settings' }).click();
			const panel = view.locator('.au-column-settings');
			await panel.getByRole('button', { name: /^Mask/ }).click();
			await panel.getByRole('button', { name: /^Hide all/ }).click();
			await view
				.getByText('@example.com')
				.first()
				.waitFor({ state: 'detached' });

			await step('Save view → people-rules.aui.json: the mask is in it');
			await page.keyboard.press('Escape');
			await unsavedViewButton(view).click();
			await page
				.locator('.quick-input-widget .monaco-list-row', {
					hasText: 'people-rules.aui.json'
				})
				.click();
			assert.deepEqual(
				await jsonOnceHolding(
					join(folder, 'people', 'people-rules.aui.json'),
					'mask'
				),
				{ ean: { compare: false }, email: { mask: 'redact' } }
			);
			await unsavedViewButton(view).waitFor({ state: 'detached' });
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
			await ignoreLetterCase(view);
			await unsavedViewButton(view).click();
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
			await step('right-click workbooks → Open Folder in Arbitrary UI');
			await explorerMenu(page, 'workbooks', 'Open Folder in Arbitrary UI');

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
			await step('right-click shop → Open Folder in Arbitrary UI');
			await explorerMenu(page, 'shop', 'Open Folder in Arbitrary UI');

			await step(
				"the orders' status as orders.aui.json labels it, the invoices' as aui.json does"
			);
			const view = preview(page);
			await previewShows(view, 'Order state');
			await previewShows(view, 'State');
			assert.ok(!(await previewText(view)).includes('Status'));
		}));
});
