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
