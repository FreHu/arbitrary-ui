// A formula adds a column to a table in Arbitrary UI's preview: the formula row suggests the fields
// as you type, works the column out at once, and Save view keeps it in the aui file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FrameLocator, Page } from 'playwright';
import {
	clickOpenPreview,
	openFile,
	runCommand
} from '../../../apps/vscode/ui-tests/harness.ts';
import { inVSCode, still, type Scene } from '../scene.ts';

/** Reads a table example as written in the repo. */
const tables = (name: string) =>
	readFileSync(
		join(import.meta.dirname, '../../../packages/examples/src/tables', name),
		'utf8'
	);

/** Finds the viewer in the one webview the window shows: the file opened with Arbitrary UI. */
const viewer = (page: Page): FrameLocator =>
	page
		.locator('iframe.webview.ready')
		.filter({ visible: true })
		.first()
		.contentFrame()
		.locator('iframe#active-frame')
		.contentFrame();

/** Types `text` a key at a time, as a person would: the suggestions follow each key. */
async function typeSlowly(page: Page, text: string) {
	for (const key of text) {
		await page.keyboard.type(key);
		await page.waitForTimeout(60);
	}
}

export default {
	output: 'apps/vscode/media/formulas.gif',
	record: () =>
		inVSCode(
			'formulas',
			{
				files: {
					'orders.json': tables('2000-orders.json'),
					// Fewer columns, so the new one shows beside them.
					'orders.aui.json': JSON.stringify(
						{
							id: { hidden: true },
							city: { hidden: true },
							express: { hidden: true },
							createdAt: { hidden: true }
						},
						null,
						'\t'
					)
				}
			},
			async (page) => {
				await runCommand(page, 'View: Close Primary Side Bar');
				await openFile(page, 'orders.json');
				// The preview, then the text closed: the table has the window.
				await clickOpenPreview(page);
				const view = viewer(page);
				await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
				await runCommand(page, 'View: Focus First Editor Group');
				await runCommand(page, 'View: Close Editor');
				await page.waitForTimeout(1000);
				const button = view.getByRole('button', { name: 'Formulas' });
				const before = await still(page, [
					{ target: { locator: button }, text: 'Formulas', below: 50 }
				]);

				// A new column: its name, then its formula, the fields suggested as it's typed.
				await button.click();
				await typeSlowly(page, 'Per item');
				await page.keyboard.press('Tab');
				await typeSlowly(page, 'am');
				const suggestions = view.getByRole('listbox').first();
				await suggestions.waitFor();
				await page.waitForTimeout(400);
				const suggesting = await still(page, [
					{
						target: { locator: suggestions },
						text: 'the table’s fields and functions, as you type',
						box: true
					}
				]);

				await page.keyboard.press('Enter');
				await typeSlowly(page, ' / items');
				// Esc closes the suggestions; Enter then keeps the formula.
				await page.keyboard.press('Escape');
				await page.keyboard.press('Enter');
				const column = view.locator('th', { hasText: 'Per item' }).first();
				await page.waitForTimeout(800);
				// Labels to the right of the table, where they cover no values.
				const worked = await still(page, [
					{
						target: { locator: view.locator('td', { hasText: 'CZK 305.06' }) },
						text: 'worked out at once, in each order’s currency',
						labelX: 880
					}
				]);

				const save = view.getByRole('button', { name: /^Save view/ }).first();
				const saved = await still(page, [
					{
						target: { locator: column },
						text: 'a column like any other: sort, filter, chart',
						labelX: 880
					},
					{
						target: { locator: save },
						text: 'Save view keeps the formula in the aui file',
						below: 110
					}
				]);
				return [
					{ png: before, holdMs: 1500 },
					{ png: suggesting, holdMs: 2500 },
					{ png: worked, holdMs: 2500 },
					{ png: saved, holdMs: 3500 }
				];
			}
		)
} satisfies Scene;
