// Covers: VS Code's display language
// VS Code's display language: the extension's menus, its panel titles and the preview follow it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explorerMenu, preview, previewShows, withVSCode } from './harness.ts';

const orders = JSON.stringify(
	[
		{
			id: 'ORD-1',
			customer: 'Alena',
			total: 120.5
		},
		{
			id: 'ORD-2',
			customer: 'Boris',
			total: 80
		}
	],
	null,
	2
);

test('in a Czech VS Code, the menus and the preview read in Czech', () =>
	withVSCode(
		'language-czech',
		{ files: { 'orders.json': orders }, locale: 'cs' },
		async ({ page, step }) => {
			await step('right-click orders.json → Otevřít Arbitrary UI vedle');
			await explorerMenu(page, 'orders.json', 'Otevřít Arbitrary UI vedle');

			await step('the panel is “Náhled orders”, its words and numbers Czech');
			await page.locator('.tab', { hasText: 'Náhled orders' }).waitFor();
			const view = preview(page);
			await previewShows(view, '120,5');
			assert.equal(
				await view.getByRole('button', { name: 'Filtrovat: Customer' }).count(),
				1
			);
		}
	));
