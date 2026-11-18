// Make JSON Schema from the Data: the schema `infer-schema` writes, beside the data file, opened,
// and read at once as the data's schema by the preview, which flags the value it leaves out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
	activeTab,
	clickOpenPreview,
	openFile,
	pickContextMenu,
	preview,
	runCommand,
	withVSCode
} from './harness.ts';

const COMMAND = 'Make JSON Schema from the Data with Arbitrary UI';

const rows = Array.from({ length: 1000 }, (_, i) => ({
	id: i + 1,
	status: ['paid', 'shipped'][i % 2]
}));
rows[7].status = 'shiped';

test('makes a schema from the data beside it, opens it, and asks before replacing it', () =>
	withVSCode(
		'schema-from-data',
		{
			files: { 'orders.json': JSON.stringify(rows, null, 1) },
			// The question in VS Code's own dialog, not Windows': the page can reach it.
			settings: { 'window.dialogStyle': 'custom' }
		},
		async ({ page, step, folder }) => {
			await step('open orders.json and its preview');
			await openFile(page, 'orders.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });

			await step(`${COMMAND}, from the Command Palette`);
			await page.locator('.editor-group-container').first().click();
			await runCommand(page, COMMAND);
			await activeTab(page)
				.filter({ hasText: /^orders\.schema\.json$/ })
				.waitFor();
			const written = JSON.parse(
				readFileSync(join(folder, 'orders.schema.json'), 'utf8')
			) as {
				$comment: string;
				items: { properties: { status: { enum: string[] } } };
			};
			assert.deepEqual(written.items.properties.status.enum, [
				'paid',
				'shipped'
			]);
			assert.match(written.$comment, /^Written by Arbitrary UI/);

			await step('the message names the value it leaves out');
			await page
				.locator('.notifications-toasts .notification-toast', {
					hasText: '$[7].status'
				})
				.waitFor();

			await step('the preview flags it');
			await view.locator('.au-invalid').first().waitFor({ timeout: 20_000 });

			await step(`${COMMAND} again, from the preview's menu: it asks first`);
			await view.locator('body').click();
			await page
				.locator('.editor-actions .action-label[aria-label="More Actions..."]')
				.last()
				.click();
			await pickContextMenu(page, COMMAND);
			const dialog = page.locator('.monaco-dialog-box');
			await dialog.filter({ hasText: 'orders.schema.json' }).waitFor();
			await dialog.getByRole('button', { name: 'Replace' }).click();
			await dialog.waitFor({ state: 'hidden' });
		}
	));
