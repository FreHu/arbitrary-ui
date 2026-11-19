// Tests schemas and labels beside the data: a schema's checks and $refs, a folder's labels.json, and
// Make JSON Schema from the Data (the schema `infer-schema` writes, beside the data file, opened,
// and read at once as the data's schema by the preview, which flags the value it leaves out). One
// VS Code for all of them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
	activeTab,
	clickOpenPreview,
	headings,
	openFile,
	pickContextMenu,
	preview,
	previewShows,
	runCommand,
	session
} from './harness.ts';

const COMMAND = 'Make JSON Schema from the Data with Arbitrary UI';

const shipments = Array.from({ length: 1000 }, (_, i) => ({
	id: i + 1,
	status: ['paid', 'shipped'][i % 2]
}));
shipments[7].status = 'shiped';

describe('schemas and labels beside the data', () => {
	const vs = session('schema', {
		files: {
			// schema-flags
			'orders.json': '[{ "id": "two", "total": 3 }, { "id": 3, "total": 500 }]',
			'orders.schema.json':
				'{ "items": { "properties": { "id": { "type": "integer" }, "total": { "$ref": "money.json" } } } }',
			'money.json': '{ "maximum": 100 }',
			// schema-refs
			'invoice.json':
				'{ "$schema": "schemas/orders.json", "rows": [{ "total": 3 }] }',
			'schemas/orders.json':
				'{ "properties": { "rows": { "items": { "properties": { "total": { "$ref": "money.json" } } } } } }',
			'schemas/money.json':
				'{ "title": "Amount due", "description": "In euros" }',
			// folder-labels: in a folder of their own, as labels.json words every file below it
			'labelled/labels.json':
				'{ "id": { "en": "Number" }, "city": { "en": "Town" }, "amount": { "en": "Sum" } }',
			'labelled/2026/labels.json': '{ "id": { "en": "Order" } }',
			'labelled/2026/sales.json':
				'[{ "id": 1, "city": "Brno", "amount": 3 }, { "id": 2, "city": "Ostrava", "amount": 5 }]',
			'labelled/2026/sales.labels.json': '{ "amount": { "en": "Amount due" } }',
			// schema-from-data
			'shipments.json': JSON.stringify(shipments, null, 1)
		}
	});

	test('a value that breaks the schema is flagged, and hovering it says what the schema expects', () =>
		vs.run('schema-flags', async ({ page, step }) => {
			await step('open orders.json beside orders.schema.json, and its preview');
			await openFile(page, 'orders.json');
			await clickOpenPreview(page);

			await step(
				'"two" is no whole number; 500 is over money.json\'s maximum, reached by $ref'
			);
			const flagged = preview(page).locator('td.au-invalid');
			await flagged.nth(1).waitFor();
			assert.deepEqual(
				await flagged.evaluateAll((cells) =>
					cells.map((c) => c.getAttribute('data-tooltip'))
				),
				[
					'The schema expects a whole number here, not text',
					'The schema expects at most 100'
				]
			);
		}));

	test("a schema's $refs into other files in the workspace are followed", () =>
		vs.run('schema-refs', async ({ page, step }) => {
			await step(
				'open invoice.json: its $schema points to schemas/orders.json'
			);
			await openFile(page, 'invoice.json');
			await clickOpenPreview(page);

			await step(
				'whose total takes its title, Amount due, from schemas/money.json'
			);
			await previewShows(preview(page), 'Amount due');
		}));

	test("a folder's labels.json words the files below it, the nearest winning, under the file's own labels", () =>
		vs.run('folder-labels', async ({ page, step, replaceText }) => {
			await step('open labelled/2026/sales.json and its preview');
			await openFile(page, 'sales.json');
			await clickOpenPreview(page);
			const view = preview(page);

			await step(
				"its folder's labels.json over labelled/labels.json, its own sales.labels.json over both"
			);
			assert.deepEqual(await headings(view), ['Order', 'Town', 'Amount due']);

			await step('edit labelled/labels.json: City becomes Place, save');
			await page.locator('.editor-group-container').first().click();
			await openFile(page, 'labels.json');
			await replaceText('{ "city": { "en": "Place" } }');
			await page.keyboard.press('Control+S');
			await view.locator('thead th', { hasText: 'Place' }).waitFor();
			// Order still from 2026/labels.json: the edit went to the outer one.
			assert.deepEqual(await headings(view), ['Order', 'Place', 'Amount due']);
		}));

	test('makes a schema from the data beside it, opens it, and asks before replacing it', () =>
		vs.run('schema-from-data', async ({ page, step, folder }) => {
			await step('open shipments.json and its preview');
			await openFile(page, 'shipments.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await view.locator('.au-table').first().waitFor({ timeout: 20_000 });

			await step(`${COMMAND}, from the Command Palette`);
			await page.locator('.editor-group-container').first().click();
			await runCommand(page, COMMAND);
			await activeTab(page)
				.filter({ hasText: /^shipments\.schema\.json$/ })
				.waitFor();
			const written = JSON.parse(
				readFileSync(join(folder, 'shipments.schema.json'), 'utf8')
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
			await dialog.filter({ hasText: 'shipments.schema.json' }).waitFor();
			await dialog.getByRole('button', { name: 'Replace' }).click();
			await dialog.waitFor({ state: 'hidden' });
		}));
});
