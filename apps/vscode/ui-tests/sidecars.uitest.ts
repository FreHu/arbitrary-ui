// Hints and CSS beside the data, as the web app's Hints and CSS tabs: here they are files in the
// Explorer, edited in VS Code, and the preview takes their saved text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	clickOpenPreview,
	example,
	headings,
	openFile,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

void test("a file's hints and CSS apply to its preview, and an edit to them shows on save", () =>
	withVSCode(
		'hints-and-css',
		{ examples: [example('01-tables')] },
		async ({ page, step, replaceText }) => {
			await step('open 04-orders-with-hints-and-css.json and its preview');
			await openFile(page, '04-orders-with-hints-and-css.json');
			await clickOpenPreview(page);
			const view = preview(page);

			await step("the hints' columns and labels, upper-cased by the CSS");
			assert.deepEqual(await headings(view), [
				'ORDER',
				'CUSTOMER',
				'STATUS',
				'QTY',
				'AMOUNT',
				'PLACED'
			]);

			await step('edit the hints: rename Qty to Pieces, save');
			await page.locator('.editor-group-container').first().click();
			await openFile(page, '04-orders-with-hints-and-css.hints.json');
			await replaceText(
				JSON.stringify({
					$: { columns: ['orderNumber', 'customer', 'items'] },
					items: { label: 'Pieces' }
				})
			);
			await page.keyboard.press('Control+S');

			await step('the preview, still on the data, takes the new hints');
			await view.locator('thead th', { hasText: 'PIECES' }).waitFor();
			assert.deepEqual(await headings(view), [
				'ORDER NUMBER',
				'CUSTOMER',
				'PIECES'
			]);
		}
	));

void test('*.hints.json files get completion and checking', () =>
	withVSCode(
		'hints-schema',
		{ files: { 'people.json': '[{"name":"Ann"}]', 'people.hints.json': '{}' } },
		async ({ page, step, replaceText }) => {
			await step('open people.hints.json, write an option that does not exist');
			await openFile(page, 'people.hints.json');
			await replaceText('{ "name": { "colour": "red" } }');

			await step('VS Code marks it');
			await page
				.locator(
					'.monaco-editor .squiggly-warning, .monaco-editor .squiggly-error'
				)
				.first()
				.waitFor({ timeout: 15_000 });
		}
	));

void test("a JSON Schema beside the data names its columns, as the schema's titles say", () =>
	withVSCode(
		'schema-beside',
		{ examples: [example('01-tables')] },
		async ({ page, step }) => {
			await step('open 41-orders-with-schema.json and its preview');
			await openFile(page, '41-orders-with-schema.json');
			await clickOpenPreview(page);

			await step('terse keys (ord_no, ts) read as the schema titles them');
			const columns = await headings(preview(page));
			assert.ok(columns.includes('Order number'), columns.join(' | '));
			assert.ok(columns.includes('Placed'), columns.join(' | '));
		}
	));

void test("a schema's $refs into other files in the workspace are followed", () =>
	withVSCode(
		'schema-refs',
		{
			files: {
				'orders.json':
					'{ "$schema": "schemas/orders.json", "rows": [{ "total": 3 }] }',
				'schemas/orders.json':
					'{ "properties": { "rows": { "items": { "properties": { "total": { "$ref": "money.json" } } } } } }',
				'schemas/money.json':
					'{ "title": "Amount due", "description": "In euros" }'
			}
		},
		async ({ page, step }) => {
			await step('open orders.json: its $schema points to schemas/orders.json');
			await openFile(page, 'orders.json');
			await clickOpenPreview(page);

			await step(
				'whose total takes its title, Amount due, from schemas/money.json'
			);
			await previewShows(preview(page), 'Amount due');
		}
	));
