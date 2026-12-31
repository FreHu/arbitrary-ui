// Covers: one schema from several files
// Make JSON Schema from the Data on several files picked in the Explorer: one schema for all of them, and the
// entry that names it in their folder's aui.json, written only when the reader agrees.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Page } from 'playwright';
import {
	activeTab,
	answerSaveDialog,
	clickOpenPreview,
	explorerRow,
	openFile,
	pickContextMenu,
	preview,
	session
} from './harness.ts';

const COMMAND = 'Make JSON Schema from the Data with Arbitrary UI';

const month = (n: string, coupon = '') =>
	`order,status,total${coupon && ',coupon'}\nO-${n}1,paid,48.5${coupon}\nO-${n}2,shipped,22${coupon}\n`;

/** Holds an aui.json with keys, an entry and a layout of its own, which stay as they are. */
const AUI = `{
  "total": { "format":"money", "currency": "EUR" },
  "$": {
    "files": [
      { "$": { "match": "refunds-*.csv" }, "total": {"label": "Refund"} }
    ]
  }
}
`;

/** Holds an aui.json saved as windows-1252, with letters that read otherwise as UTF-8. */
const LATIN_AUI = `{
  "total": { "label": "Umsätze für März" },
  "$": {
    "files": [
      { "$": { "match": "refunds-*.csv" }, "total": {"label": "Gäste"} }
    ]
  }
}
`;

/** Picks the files `names` of the folder `folder` in the Explorer, and the command from the menu of the last. */
async function makeSchemaOf(page: Page, folder: string, names: string[]) {
	// A click on an open folder would close it.
	if (!(await explorerRow(page, names[0]).isVisible()))
		await explorerRow(page, folder).click();
	for (const [i, name] of names.entries())
		await explorerRow(page, name).click(i ? { modifiers: ['Control'] } : {});
	await explorerRow(page, names.at(-1)!).click({ button: 'right' });
	await pickContextMenu(page, COMMAND);
}

describe('one schema from several files', () => {
	const vs = session('shared-schema', {
		files: {
			// shared-schema-added
			'monthly/aui.json': AUI,
			'monthly/orders-2026-05.csv': month('5'),
			'monthly/orders-2026-06.csv': month('6', ',SPRING'),
			// shared-schema-declined
			'weekly/aui.json': AUI,
			'weekly/sales-w01.csv': month('1'),
			'weekly/sales-w02.csv': month('2'),
			'weekly/sales-w03.csv': month('3'),
			// shared-schema-code-page. VS Code itself opens it as UTF-8, by its settings.
			'daily/aui.json': new Uint8Array(Buffer.from(LATIN_AUI, 'latin1')),
			'daily/day-01.csv': month('1'),
			'daily/day-02.csv': month('2')
		}
	});
	const question = (page: Page) => page.locator('.monaco-dialog-box');

	test('from the Explorer, with the entry written into the aui.json there', () =>
		vs.run('shared-schema-added', async ({ page, step, folder }) => {
			const at = (name: string) => join(folder, 'monthly', name);
			await step(
				'pick both months and aui.json, right-click → Make JSON Schema'
			);
			await makeSchemaOf(page, 'monthly', [
				'aui.json',
				'orders-2026-05.csv',
				'orders-2026-06.csv'
			]);

			await step('the save dialog proposes a name from what the files share');
			const input = page.locator('.quick-input-widget input');
			await input.waitFor();
			assert.match(await input.inputValue(), /monthly.orders\.schema\.json$/);
			await input.press('Enter');
			await activeTab(page)
				.filter({ hasText: /^orders\.schema\.json$/ })
				.waitFor();
			const schema = JSON.parse(
				readFileSync(at('orders.schema.json'), 'utf8')
			) as { $comment: string; items: { required: string[] } };
			assert.match(schema.$comment, /from the data of 2 files/);
			assert.deepEqual(schema.items.required, ['order', 'status', 'total']);

			await step('aui.json is named as no data');
			await page
				.locator('.notification-toast', { hasText: 'aui.json: not data' })
				.waitFor();

			await step('it shows the entry and the files, then writes it');
			const detail = question(page).filter({ hasText: 'from now on?' });
			await detail.waitFor();
			const text = await detail.innerText();
			assert.match(text, /"match": "orders-2026-\*\.csv"/);
			assert.match(text, /orders-2026-05\.csv, orders-2026-06\.csv/);
			assert.equal(readFileSync(at('aui.json'), 'utf8'), AUI);
			await detail.getByRole('button', { name: 'Add to aui.json' }).click();
			await page
				.locator('.notification-toast', { hasText: 'orders-2026-*.csv' })
				.waitFor();
			const entry =
				'{ "$": { "match": "orders-2026-*.csv", "schema": "orders.schema.json" } }';
			assert.equal(
				readFileSync(at('aui.json'), 'utf8'),
				AUI.replace('"Refund"} }', () => `"Refund"} },\n      ${entry}`)
			);

			await step('the next month is checked as it arrives');
			writeFileSync(
				at('orders-2026-07.csv'),
				'order,status,total\nO-71,paid,48.5\nO-72,shipped,\n'
			);
			await openFile(page, 'monthly/orders-2026-07.csv');
			await clickOpenPreview(page);
			const flagged = preview(page).locator('.au-td.au-invalid');
			await flagged.first().waitFor({ timeout: 20_000 });
			assert.deepEqual(
				await flagged.evaluateAll((cells) =>
					cells.map((c) => c.getAttribute('data-tooltip'))
				),
				['Missing: the schema requires it.']
			);
		}));

	test('leaves aui.json alone when the reader declines, and says what else the pattern matches', () =>
		vs.run('shared-schema-declined', async ({ page, step, folder }) => {
			const at = (name: string) => join(folder, 'weekly', name);
			await step('pick two of three weeks');
			await makeSchemaOf(page, 'weekly', ['sales-w01.csv', 'sales-w02.csv']);
			await answerSaveDialog(page, at('sales.schema.json'));

			await step('the third week is named, and may stay out');
			const detail = question(page).filter({ hasText: 'from now on?' });
			await detail.waitFor();
			assert.match(
				await detail.innerText(),
				/files you didn't select: sales-w03\.csv/
			);
			await detail
				.getByRole('button', { name: 'Add for the Selected Files Only' })
				.waitFor();

			await step('Cancel: the schema is there, aui.json as it was');
			await detail.getByRole('button', { name: 'Cancel' }).click();
			await detail.waitFor({ state: 'hidden' });
			assert.ok(existsSync(at('sales.schema.json')));
			assert.equal(readFileSync(at('aui.json'), 'utf8'), AUI);
		}));

	test('of files from two folders is saved, and no entry is offered', () =>
		vs.run('shared-schema-folders', async ({ page, step, folder }) => {
			await step('pick a file in each of two folders');
			await explorerRow(page, 'weekly').click();
			await makeSchemaOf(page, 'monthly', [
				'orders-2026-05.csv',
				'sales-w01.csv'
			]);
			await answerSaveDialog(page, join(folder, 'both.schema.json'));
			await step('a message says why aui.json can name it for neither');
			await page
				.locator('.notification-toast', { hasText: 'in several folders' })
				.waitFor();
			assert.equal(await question(page).count(), 0);
			assert.ok(existsSync(join(folder, 'both.schema.json')));
		}));

	test('writes the entry among the unsaved changes of an aui.json, and saves it', () =>
		vs.run(
			'shared-schema-unsaved',
			async ({ page, step, folder, replaceText }) => {
				const at = (name: string) => join(folder, 'weekly', name);
				await step('type into weekly/aui.json without saving');
				await openFile(page, 'weekly/aui.json');
				await replaceText('{ "status": { "label": "State" } }');
				await page.locator('.tab.active.dirty').waitFor();

				await step('make the schema of all three weeks, and agree');
				await makeSchemaOf(page, 'weekly', [
					'sales-w01.csv',
					'sales-w02.csv',
					'sales-w03.csv'
				]);
				await answerSaveDialog(page, at('weeks.schema.json'));
				await question(page)
					.getByRole('button', { name: 'Add to aui.json' })
					.click();
				await page
					.locator('.notification-toast', { hasText: 'sales-w*.csv' })
					.waitFor();

				await step('the file is saved: what was typed, and the entry');
				await page
					.locator('.tab.dirty', { hasText: 'aui.json' })
					.waitFor({ state: 'detached' });
				assert.deepEqual(JSON.parse(readFileSync(at('aui.json'), 'utf8')), {
					status: { label: 'State' },
					$: {
						files: [
							{ $: { match: 'sales-w*.csv', schema: 'weeks.schema.json' } }
						]
					}
				});
			}
		));

	test('keeps the letters of an aui.json in a Windows code page', () =>
		vs.run('shared-schema-code-page', async ({ page, step, folder }) => {
			const at = (name: string) => join(folder, 'daily', name);
			await step('pick both days, and agree');
			await makeSchemaOf(page, 'daily', ['day-01.csv', 'day-02.csv']);
			await answerSaveDialog(page, at('days.schema.json'));
			await question(page)
				.getByRole('button', { name: 'Add to aui.json' })
				.click();
			await page
				.locator('.notification-toast', { hasText: 'day-*.csv' })
				.waitFor();

			await step('the entry is in, the letters are as they were');
			const entry =
				'{ "$": { "match": "day-*.csv", "schema": "days.schema.json" } }';
			assert.equal(
				readFileSync(at('aui.json'), 'latin1'),
				LATIN_AUI.replace('"Gäste"} }', () => `"Gäste"} },\n      ${entry}`)
			);
		}));
});
