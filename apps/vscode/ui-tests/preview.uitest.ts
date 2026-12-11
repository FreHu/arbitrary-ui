// The preview of a data file, on the examples: opening it, what it follows, the editor and the
// preview pointing at each other, its top line (Show as, the search, the display settings), the
// options, CSS and schema beside the data, and the theme setting. Read-only checks first: what the
// reader picks in a preview (the view, rows per page) is kept for every later one.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	clickOpenPreview,
	closeAllEditors,
	example,
	explorerMenu,
	explorerRow,
	headings,
	openFile,
	preview,
	previewShows,
	previewText,
	runCommand,
	selectsLineWith,
	session
} from './harness.ts';
import { screenshotDir } from '../../../scripts/lib/screenshot-dir.ts';

const viewShots = screenshotDir('vscode-views-settings');
const topLineShots = screenshotDir('vscode-top-line');
mkdirSync(viewShots, { recursive: true });
mkdirSync(topLineShots, { recursive: true });
const shoot = (page: Page, name: string) =>
	page.screenshot({ path: join(viewShots, `${name}.png`) });

/** Screenshots the top of the preview, the pointer over it (a corner shows on hover). */
async function shootTop(page: Page, name: string) {
	const frame = page
		.locator('iframe.webview.ready')
		.filter({ visible: true })
		.first();
	const box = (await frame.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + 200);
	await page.waitForTimeout(300);
	await page.screenshot({
		path: join(topLineShots, `${name}.png`),
		clip: {
			x: box.x,
			y: box.y,
			width: box.width,
			height: 160
		}
	});
}

/** Lists each of the top line's controls: its height and its middle. */
const controls = (view: FrameLocator) =>
	view.locator('.top-line > :is(button, select)').evaluateAll((els) =>
		els.map((e) => {
			const r = e.getBoundingClientRect();
			return {
				name: e.getAttribute('aria-label') ?? e.textContent?.trim(),
				height: r.height,
				middle: r.top + r.height / 2
			};
		})
	);

const openWithPreview = async (page: Page, name: string) => {
	await openFile(page, name);
	await clickOpenPreview(page);
};

describe('the preview of a data file', () => {
	const vs = session('preview', {
		examples: [
			example('tables'),
			example('options-and-schemas'),
			example('api-responses'),
			example('logs-and-formats'),
			example('markdown')
		]
	});

	test('Ctrl+K A opens the preview, and focus stays in the editor', () =>
		vs.run('open-by-key', async ({ page, step }) => {
			await step('open orders.json');
			await openFile(page, 'orders.json');

			await step('Ctrl+K A');
			await page.keyboard.press('Control+K');
			await page.keyboard.press('KeyA');
			await previewShows(preview(page), 'ORD-202600001');

			await step('the editor keeps the keyboard');
			assert.ok(
				await page.evaluate(
					() => !!document.activeElement?.closest('.monaco-editor')
				)
			);
		}));

	test('the editor title button opens a preview beside the file', () =>
		vs.run('open-from-editor-title', async ({ page, step }) => {
			await step('open orders.json');
			await openFile(page, 'orders.json');

			await step('click Open Arbitrary UI to the Side in the editor title');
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
			await page.locator('.tab', { hasText: 'orders.json' }).waitFor();

			// package.json defaults workbench.editor.autoLockGroups on for the preview's view type.
			await step(
				"with the preview's group active, open another file: it opens beside, not over the preview"
			);
			await page.locator('.tab', { hasText: /^Preview|Arbitrary UI/ }).click();
			await openFile(page, 'codes-named-by-a-schema.json');
			const groups = page.locator('.editor-group-container');
			const previewGroup = groups.filter({
				has: page.locator('.tab', { hasText: /^Preview|Arbitrary UI/ })
			});
			assert.equal(await groups.count(), 2);
			assert.equal(
				await previewGroup
					.locator('.tab', { hasText: 'codes-named-by-a-schema.json' })
					.count(),
				0
			);
			await groups
				.filter({
					hasNot: page.locator('.tab', { hasText: /^Preview|Arbitrary UI/ })
				})
				.locator('.tab.active', { hasText: 'codes-named-by-a-schema.json' })
				.waitFor();
		}));

	test('the status bar names the license while a preview is open: Free without a key', () =>
		vs.run('license-badge', async ({ page, step }) => {
			const badge = page.locator('.statusbar-item', {
				hasText: 'Arbitrary UI · Free'
			});
			await step('open a preview of orders.json');
			await openWithPreview(page, 'orders.json');
			await badge.waitFor({ timeout: 10_000 });

			await step('close every editor: the badge goes with the last preview');
			await closeAllEditors(page);
			await badge.waitFor({ state: 'hidden', timeout: 10_000 });
		}));

	test('Alt+click in the preview selects the value in the editor', () =>
		vs.run('alt-click', async ({ page, step, folder }) => {
			await step('open orders.json and its preview');
			await openWithPreview(page, 'orders.json');
			const view = preview(page);
			await previewShows(view, 'ORD-202600003');

			await step('Alt+click ORD-202600003');
			await view
				.getByText('ORD-202600003', { exact: true })
				.first()
				.click({ modifiers: ['Alt'] });

			await step('the editor selects it, on its line');
			await selectsLineWith(
				page,
				join(folder, 'tables', 'orders.json'),
				'ORD-202600003'
			);
		}));

	test('Alt+Enter on the table’s cursor cell selects the value in the editor', () =>
		vs.run('alt-enter', async ({ page, step, folder }) => {
			await step('open orders.json and its preview');
			await openWithPreview(page, 'orders.json');
			const view = preview(page);
			await previewShows(view, 'ORD-202600002');

			await step('the arrows put the table’s cursor on ORD-202600002');
			await view.locator('table.au-table').first().focus();
			for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight'])
				await page.keyboard.press(key);

			await step('Alt+Enter: the editor selects it, on its line');
			await page.keyboard.press('Alt+Enter');
			await selectsLineWith(
				page,
				join(folder, 'tables', 'orders.json'),
				'ORD-202600002'
			);
		}));

	test('Show as switches the preview to the outline and the structure, and back', () =>
		vs.run('views', async ({ page, step, folder }) => {
			await step('open orders.json and its preview');
			await openWithPreview(page, 'orders.json');
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');
			const showAs = view.getByRole('combobox', { name: 'Show as' });
			await shoot(page, 'views-1-preview');

			await step('Show as → Outline');
			await showAs.selectOption('outline');
			const outline = view.getByRole('tree', { name: 'Outline' });
			await outline.waitFor();
			await shoot(page, 'views-2-outline');

			await step(
				'click Jan Horvat in the editor: the outline flashes its line'
			);
			await page.locator('.tab', { hasText: 'orders.json' }).click();
			await page
				.locator('.editor-group-container.active .view-line', {
					hasText: '"Jan Horvat"'
				})
				.getByText('Jan Horvat')
				.click();
			const flashed = view.locator('.au-outline-flash');
			await flashed.first().waitFor({ timeout: 10_000 });
			assert.match(await flashed.first().innerText(), /Jan Horvat/);
			await shoot(page, 'views-3-outline-follows-cursor');

			await step('Alt+click a line of the outline: the editor selects it');
			await outline
				.getByText('ORD-202600003')
				.first()
				.click({ modifiers: ['Alt'] });
			await selectsLineWith(
				page,
				join(folder, 'tables', 'orders.json'),
				'ORD-202600003'
			);

			await step('Show as → Structure');
			await showAs.selectOption('structure');
			await view.locator('.au-structure').waitFor();
			assert.equal(await outline.count(), 0);
			await shoot(page, 'views-4-structure');

			await step('Show as → Preview: the table again');
			await showAs.selectOption('preview');
			await view.locator('.au-table').first().waitFor();
			await previewShows(view, 'ORD-202600001');
			await shoot(page, 'views-5-preview-again');
		}));

	test("the top line holds Edit values and the document's search, level with Show as and the display settings", () =>
		vs.run('top-line', async ({ page, step }) => {
			await step('a markdown file and its preview');
			await openFile(page, 'markdown-basics.md');
			// Markdown's editor title has VS Code's own preview button, not this one.
			await runCommand(page, 'Open Arbitrary UI to the Side');
			let view = preview(page);
			await previewShows(view, 'Receiving');
			await shootTop(page, 'markdown');

			await step('a JSON file and its preview');
			await page
				.locator('.tab[data-resource-name="markdown-basics.md"]')
				.click();
			await openFile(page, 'orders.json');
			view = preview(page);
			await previewShows(view, 'ORD-202600001');
			await shootTop(page, 'json');

			await step('the search is on the top line, the preview has no corner');
			const search = view
				.locator('.top-line')
				.getByRole('button', { name: 'Search the document' });
			await search.waitFor();
			assert.equal(await view.locator('.au-root .corner-tools').count(), 0);
			const row = await controls(view);
			assert.deepEqual(
				row.map((c) => c.name),
				['Edit values', 'Search the document', 'Show as', 'Display settings'],
				JSON.stringify(row)
			);
			for (const c of row) {
				assert.equal(c.height, row[0].height, JSON.stringify(row));
				assert.ok(
					Math.abs(c.middle - row[0].middle) <= 0.5,
					JSON.stringify(row)
				);
			}

			await step('click it: the search opens, the box focused');
			await search.click();
			const box = view.getByRole('searchbox', {
				name: /Search fields and values/
			});
			await box.waitFor();
			assert.equal(
				await box.evaluate((e) => e === document.activeElement),
				true
			);
			await box.fill('Jan Horvat');
			await view
				.getByRole('search')
				.getByText('Jan Horvat')
				.first()
				.waitFor({ timeout: 10_000 });
			await shootTop(page, 'json-search-open');

			await step('Escape closes it, the keyboard back on the button');
			await page.keyboard.press('Escape');
			await view.getByRole('search').waitFor({ state: 'hidden' });
			assert.equal(
				await search.evaluate((e) => e === document.activeElement),
				true
			);

			await step('Ctrl+F in the preview opens it too');
			await view.locator('.au-table').first().click();
			await page.keyboard.press('Control+F');
			await box.waitFor();

			await step(
				'Show as → Outline: no search button, the outline has its own'
			);
			await page.keyboard.press('Escape');
			const showAs = view.getByRole('combobox', { name: 'Show as' });
			await showAs.selectOption('outline');
			await view.getByRole('tree', { name: 'Outline' }).waitFor();
			assert.equal(await search.count(), 0);

			// The view is kept for every later preview: the tests after this one expect the table.
			await step('Show as → Preview again');
			await showAs.selectOption('preview');
			await view.locator('.au-table').first().waitFor();
		}));

	test('the preview follows the active file, as picking one in the sidebar does', () =>
		vs.run('follows-active-file', async ({ page, step }) => {
			await step('open orders.json and its preview');
			await openWithPreview(page, 'orders.json');
			const view = preview(page);
			await previewShows(view, 'ORD-202600001');

			await step(
				'open showing-one-part-of-a-response.json: the preview switches to it'
			);
			await page.locator('.editor-group-container').first().click();
			await openFile(page, 'showing-one-part-of-a-response.json');
			await page.waitForTimeout(1000);
			const text = await previewText(view);
			assert.ok(!text.includes('ORD-202600001'), 'still shows the orders');

			await step('back to orders.json: the orders again');
			await openFile(page, 'orders.json');
			await previewShows(view, 'ORD-202600001');

			await step('only one preview, however many files were shown');
			assert.equal(
				await page
					.locator('.tab', { hasText: /^Preview|Arbitrary UI/ })
					.count(),
				1
			);
		}));

	test('the Explorer opens a preview of a YAML file', () =>
		vs.run('open-from-explorer', async ({ page, step }) => {
			await step('expand logs-and-formats in the Explorer');
			await page
				.locator('.explorer-folders-view .monaco-list-row', {
					hasText: 'logs-and-formats'
				})
				.click();

			await step(
				'right-click kubernetes-manifests.yaml → Open Arbitrary UI to the Side'
			);
			await explorerMenu(
				page,
				'kubernetes-manifests.yaml',
				'Open Arbitrary UI to the Side'
			);

			await step('the preview shows the manifests');
			await previewShows(preview(page), 'Deployment');
		}));

	test('the preview follows its file when the Explorer renames it', () =>
		vs.run('follows-rename', async ({ page, step, folder }) => {
			await step('write rename-before.json, preview it from the Explorer');
			writeFileSync(
				join(folder, 'rename-before.json'),
				JSON.stringify([{ city: 'Before the rename' }])
			);
			await explorerMenu(
				page,
				'rename-before.json',
				'Open Arbitrary UI to the Side'
			);
			const view = preview(page);
			await previewShows(view, 'Before the rename');

			await step('rename it to rename-after.json in the Explorer');
			// From the menu: a click on the row would open the file over the preview.
			await explorerMenu(page, 'rename-before.json', 'Rename...');
			const input = page.locator(
				'.explorer-folders-view .monaco-inputbox input'
			);
			await input.waitFor();
			await input.fill('rename-after.json');
			await page.keyboard.press('Enter');
			await explorerRow(page, 'rename-after.json').waitFor();

			await step('a change to rename-after.json shows, under its name');
			writeFileSync(
				join(folder, 'rename-after.json'),
				JSON.stringify([{ city: 'After the rename' }])
			);
			await previewShows(view, 'After the rename');
			await page.locator('.tab', { hasText: 'Preview rename-after' }).waitFor();
			assert.equal(
				await page
					.locator('.notifications-toasts', { hasText: "couldn't read" })
					.count(),
				0
			);
		}));

	test("a JSON Schema beside the data names its columns, as the schema's titles say", () =>
		vs.run('schema-beside', async ({ page, step }) => {
			await step('open codes-named-by-a-schema.json and its preview');
			await openWithPreview(page, 'codes-named-by-a-schema.json');

			await step('terse keys (ord_no, ts) read as the schema titles them');
			const columns = await headings(preview(page));
			assert.ok(columns.includes('Order number'), columns.join(' | '));
			assert.ok(columns.includes('Placed'), columns.join(' | '));
		}));

	// Before display-settings: page 7 of the table is page 7 at the rows per page it starts with.
	test('the value under the cursor comes into view in the preview', () =>
		vs.run('cursor-follow', async ({ page, step }) => {
			await step('open 2000-orders.json and its preview');
			await openWithPreview(page, '2000-orders.json');
			const view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });

			// Go to Line only scrolls there: a cursor a command moved doesn't move the preview.
			await step('scroll the editor to order 167, on page 7 of the table');
			await page.locator('.tab', { hasText: '2000-orders.json' }).click();
			await page.keyboard.press('Control+G');
			await page.keyboard.type('1996');
			await page.keyboard.press('Enter');

			await step('click its order number');
			await page
				.locator('.editor-group-container.active .view-line', {
					hasText: '"ORD-202600167"'
				})
				.getByText('ORD-202600167')
				.click();

			await step('the preview turns to its page and flashes it');
			const flashed = view.locator('.au-flash');
			await flashed.first().waitFor({ timeout: 10_000 });
			assert.match(await flashed.first().innerText(), /ORD-202600167/);
			assert.ok(await flashed.first().isVisible());
		}));

	test('the display settings: rows per page holds when the preview closes and opens again', () =>
		vs.run('display-settings', async ({ page, step }) => {
			await step('open 2000-orders.json and its preview');
			await openWithPreview(page, '2000-orders.json');
			let view = preview(page);
			const rows = () =>
				view
					.locator('.au-table')
					.first()
					.locator(':scope > tbody > tr')
					.count();
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
			const before = await rows();

			await step('open the display settings: what VS Code sets is left out');
			await view.getByRole('button', { name: 'Display settings' }).click();
			const menu = view.getByRole('dialog', { name: 'Display settings' });
			await menu.waitFor();
			for (const name of ['Light or dark', 'Language'])
				assert.equal(
					await menu.getByRole('combobox', { name, exact: true }).count(),
					0,
					name
				);
			await shoot(page, 'settings-1-menu');

			await step('Items per page → 10, and close the menu');
			const pageSize = menu.getByRole('combobox', { name: 'Items per page' });
			await pageSize.selectOption('10');
			await page.keyboard.press('Escape');
			await menu.waitFor({ state: 'hidden' });
			for (let i = 0; i < 50 && (await rows()) !== 10; i++)
				await page.waitForTimeout(100);
			assert.equal(await rows(), 10, `${before} rows before`);
			await shoot(page, 'settings-2-ten-rows');

			await step('close the preview');
			const previewTab = page.locator('.tab', { hasText: 'Preview' });
			await previewTab.click();
			await page.keyboard.press('Control+W');
			await previewTab.waitFor({ state: 'detached' });

			await step('open it again: 10 rows a page, and 10 in the menu');
			await page.locator('.tab', { hasText: '2000-orders.json' }).click();
			await clickOpenPreview(page);
			view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
			assert.equal(await rows(), 10);
			await view.getByRole('button', { name: 'Display settings' }).click();
			assert.equal(
				await view
					.getByRole('dialog', { name: 'Display settings' })
					.getByRole('combobox', { name: 'Items per page' })
					.inputValue(),
				'10'
			);
			await shoot(page, 'settings-3-reopened');
		}));

	test("a file's options and CSS apply to its preview, and an edit to them shows on save", () =>
		vs.run('options-and-css', async ({ page, step, replaceText }) => {
			await step('open orders-with-options-and-css.json and its preview');
			await openWithPreview(page, 'orders-with-options-and-css.json');
			const view = preview(page);

			await step("the aui file's columns and labels, upper-cased by the CSS");
			assert.deepEqual(await headings(view), [
				'ORDER',
				'CUSTOMER',
				'STATUS',
				'QTY',
				'AMOUNT',
				'PLACED'
			]);

			await step('edit the aui file: rename Qty to Pieces, save');
			await page.locator('.editor-group-container').first().click();
			await openFile(page, 'orders-with-options-and-css.aui.json');
			await replaceText(
				JSON.stringify({
					$: { columns: ['orderNumber', 'customer', 'items'] },
					items: { label: 'Pieces' }
				})
			);
			await page.keyboard.press('Control+S');

			await step('the preview, still on the data, takes the new options');
			await view.locator('thead th', { hasText: 'PIECES' }).waitFor();
			assert.deepEqual(await headings(view), [
				'ORDER NUMBER',
				'CUSTOMER',
				'PIECES'
			]);
		}));

	// Last: the setting restyles every preview after it.
	test('arbitraryUi.theme restyles an open preview', () =>
		vs.run('theme', async ({ page, step, userDataDir }) => {
			await step('open orders.json and its preview, plain');
			await openWithPreview(page, 'orders.json');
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
		}));
});
