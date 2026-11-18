// The preview's top line: the ways it shows the document, as the web app's panes and the browser
// extension's panel do, picked under Show as.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Page } from 'playwright';
import {
	clickOpenPreview,
	example,
	openFile,
	preview,
	previewShows,
	selectsLineWith,
	withVSCode
} from './harness.ts';

const shots = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'..',
	'.scratch',
	'frederik',
	'vscode-views-settings'
);
mkdirSync(shots, { recursive: true });
const shoot = (page: Page, name: string) =>
	page.screenshot({ path: join(shots, `${name}.png`) });

test('Show as switches the preview to the outline and the structure, and back', () =>
	withVSCode(
		'views',
		{ examples: [example('01-tables')] },
		async ({ page, step, folder }) => {
			await step('open 01-orders.json and its preview');
			await openFile(page, '01-orders.json');
			await clickOpenPreview(page);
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
			await page.locator('.tab', { hasText: '01-orders.json' }).click();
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
				join(folder, '01-tables', '01-orders.json'),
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
		}
	));

test('the display settings: rows per page holds when the preview closes and opens again', () =>
	withVSCode(
		'display-settings',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step('open 06-large-table.json and its preview');
			await openFile(page, '06-large-table.json');
			await clickOpenPreview(page);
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

			await step('Rows per page → 10, and close the menu');
			const pageSize = menu.getByRole('combobox', { name: 'Rows per page' });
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
			await page.locator('.tab', { hasText: '06-large-table.json' }).click();
			await clickOpenPreview(page);
			view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
			assert.equal(await rows(), 10);
			await view.getByRole('button', { name: 'Display settings' }).click();
			assert.equal(
				await view
					.getByRole('dialog', { name: 'Display settings' })
					.getByRole('combobox', { name: 'Rows per page' })
					.inputValue(),
				'10'
			);
			await shoot(page, 'settings-3-reopened');
		}
	));
