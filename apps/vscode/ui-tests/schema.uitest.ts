// Schemas and labels beside the data: a schema's checks and $refs, a folder's aui.json, and Make
// JSON Schema from the Data (the schema `infer-schema` writes, beside the data file, opened, and
// read at once as the data's schema by the preview, which flags the value it leaves out).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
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
			// folder-aui: labeled/aui.json is one folder above the data, so it doesn't apply
			'labeled/aui.json': '{ "city": { "label": "Town" } }',
			'labeled/2026/aui.json':
				'{ "id": { "label": { "en": "Order" } }, "amount": { "label": { "en": "Sum" } } }',
			'labeled/2026/sales.json':
				'[{ "id": 1, "city": "Brno", "amount": 3 }, { "id": 2, "city": "Ostrava", "amount": 5 }]',
			'labeled/2026/sales.aui.json':
				'{ "amount": { "label": { "en": "Amount due" } } }',
			// folder-schema
			'exports/aui.json':
				'{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "shop.schema.json" } }] } }',
			'exports/shop.schema.json':
				'{ "items": { "properties": { "status": { "enum": ["paid", "shipped"] } } } }',
			'exports/orders-06.csv':
				'order,status,total\nO-1,paid,48.5\nO-2,shiped,22.4\nO-3,shipped,88.1\n',
			// schema-unsaved
			'parcels.json': '[{ "id": 1 }, { "id": 2 }]',
			// schema-from-data
			'shipments.json': JSON.stringify(shipments, null, 1)
		}
	});

	test('a value that breaks the schema is flagged, and hovering it says what the schema expects', () =>
		vs.run('schema-flags', async ({ page, step, folder }) => {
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
					'The schema expects a whole number here, not text.',
					'The schema expects at most 100.'
				]
			);

			await step('another program raises the maximum in money.json: 500 fits');
			writeFileSync(join(folder, 'money.json'), '{ "maximum": 1000 }');
			await flagged.nth(1).waitFor({ state: 'detached' });
			assert.equal(await flagged.count(), 1);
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

	test("a folder's aui.json labels the files in it, under the file's own aui file; the folder above's doesn't", () =>
		vs.run('folder-aui', async ({ page, step, replaceText }) => {
			await step('open labeled/2026/sales.json and its preview');
			await openFile(page, 'sales.json');
			await clickOpenPreview(page);
			const view = preview(page);

			await step(
				"its folder's aui.json, its own sales.aui.json over it; labeled/aui.json's Town doesn't reach it"
			);
			assert.deepEqual(await headings(view), ['Order', 'City', 'Amount due']);

			await step('edit labeled/2026/aui.json: City becomes Place, save');
			await page.locator('.editor-group-container').first().click();
			await openFile(page, 'labeled/2026/aui.json');
			await replaceText(
				'{ "id": { "label": { "en": "Order" } }, "city": { "label": { "en": "Place" } } }'
			);
			await page.keyboard.press('Control+S');
			await view.locator('thead th', { hasText: 'Place' }).waitFor();
			assert.deepEqual(await headings(view), ['Order', 'Place', 'Amount due']);
		}));

	test("a CSV is checked against the schema its folder's aui.json names, both followed as they change", () =>
		vs.run('folder-schema', async ({ page, step, folder }) => {
			const at = (name: string) => join(folder, 'exports', name);
			await step(
				'open exports/orders-06.csv and its preview: shiped is flagged'
			);
			await openFile(page, 'exports/orders-06.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			const flagged = view.locator('td.au-invalid');
			await flagged.first().waitFor({ timeout: 20_000 });
			assert.deepEqual(
				(await flagged.allInnerTexts()).map((s) => s.trim()),
				['shiped']
			);

			await step('another program allows it in shop.schema.json');
			const schema = readFileSync(at('shop.schema.json'), 'utf8');
			writeFileSync(
				at('shop.schema.json'),
				schema.replace('"paid"', '"paid", "shiped"')
			);
			await flagged.first().waitFor({ state: 'detached' });

			await step('aui.json names a schema that is not there: a note says so');
			writeFileSync(
				at('aui.json'),
				'{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "gone.json" } }] } }'
			);
			await previewShows(view, "couldn't read the schema gone.json");

			await step('that file appears, and is used at once');
			writeFileSync(at('gone.json'), schema);
			await flagged.first().waitFor();
		}));

	test('makes the schema of what is typed and not saved, as the preview shows it', () =>
		vs.run('schema-unsaved', async ({ page, step, folder, replaceText }) => {
			await step('open parcels.json and type a new field, without saving');
			await openFile(page, 'parcels.json');
			await replaceText('[{ "id": 1, "weight": 2.5 }]');
			await page.locator('.tab.active.dirty').waitFor();

			await step(COMMAND);
			await runCommand(page, COMMAND);
			await activeTab(page)
				.filter({ hasText: /^parcels\.schema\.json$/ })
				.waitFor();
			assert.match(
				readFileSync(join(folder, 'parcels.schema.json'), 'utf8'),
				/"weight"/
			);
			assert.doesNotMatch(
				readFileSync(join(folder, 'parcels.json'), 'utf8'),
				/weight/
			);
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
