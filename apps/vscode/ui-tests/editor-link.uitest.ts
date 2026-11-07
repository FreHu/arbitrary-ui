// The editor and the preview point at each other, as Monaco and the web app's preview do: the
// cursor brings its value into view, Alt+click selects a value's text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
	clickOpenPreview,
	cursorStatus,
	example,
	openFile,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

const openWithPreview = async (
	page: import('playwright').Page,
	name: string
) => {
	await openFile(page, name);
	await clickOpenPreview(page);
};

void test('the value under the cursor comes into view in the preview', () =>
	withVSCode(
		'cursor-follow',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step('open 06-large-table.json and its preview');
			await openWithPreview(page, '06-large-table.json');
			const view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });

			// Go to Line only scrolls there: a cursor a command moved doesn't move the preview.
			await step('scroll the editor to order 167, on page 7 of the table');
			await page.locator('.tab', { hasText: '06-large-table.json' }).click();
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
		}
	));

void test('Alt+click in the preview selects the value in the editor', () =>
	withVSCode(
		'alt-click',
		{ examples: [example('01-tables')] },
		async ({ page, step, folder }) => {
			await step('open 01-orders.json and its preview');
			await openWithPreview(page, '01-orders.json');
			const view = preview(page);
			await previewShows(view, 'ORD-202600003');

			await step('Alt+click ORD-202600003');
			await view
				.getByText('ORD-202600003', { exact: true })
				.first()
				.click({ modifiers: ['Alt'] });

			await step('the editor selects it, on its line');
			const lines = readFileSync(
				join(folder, '01-tables', '01-orders.json'),
				'utf8'
			).split('\n');
			const line = lines.findIndex((l) => l.includes('ORD-202600003')) + 1;
			await page
				.locator('[id="status.editor.selection"]', {
					hasText: `Ln ${line},`
				})
				.waitFor({ timeout: 10_000 });
			assert.match(await cursorStatus(page), /selected/);
		}
	));
