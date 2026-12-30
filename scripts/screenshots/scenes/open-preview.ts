// A JSON file's text, then the button in the editor title, then the same orders as a table.
import {
	clickOpenPreview,
	example,
	openFile,
	preview,
	runCommand
} from '../../../apps/vscode/ui-tests/harness.ts';
import { inVSCode, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/vscode/media/open-preview.gif',
	record: () =>
		inVSCode(
			'open-preview',
			{ examples: [example('tables')] },
			async (page) => {
				await runCommand(page, 'View: Close Primary Side Bar');
				await openFile(page, 'orders.json');
				const button = page
					.locator(
						'.editor-actions .action-label[aria-label^="Open Arbitrary UI to the Side"]'
					)
					.first();
				await button.waitFor();
				await page.waitForTimeout(500);
				const text = await still(page, [
					{
						target: { locator: button },
						text: 'Open Arbitrary UI',
						below: 40
					}
				]);

				await clickOpenPreview(page);
				const view = preview(page);
				await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
				await page.waitForTimeout(1200);
				const table = await still(page);
				const heading = view
					.locator('.au-table thead th', { hasText: 'Customer' })
					.first();
				const status = view
					.locator('.au-table tbody .au-td', { hasText: 'cancelled' })
					.first();
				const read = await still(page, [
					{
						target: { locator: heading },
						text: 'each key a column',
						below: 280
					},
					{ target: { locator: status }, text: 'statuses as tags', below: 240 }
				]);
				return [
					{ png: text, holdMs: 2200 },
					{ png: table, holdMs: 1200, fadeMs: 300 },
					{ png: read, holdMs: 3500 }
				];
			}
		)
} satisfies Scene;
