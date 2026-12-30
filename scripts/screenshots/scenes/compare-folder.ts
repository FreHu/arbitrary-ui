// A folder of three appsettings files compared side by side, from the Explorer's menu.
import {
	example,
	explorerMenu,
	preview,
	runCommand
} from '../../../apps/vscode/ui-tests/harness.ts';
import { inVSCode, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/vscode/media/compare-folder.png',
	record: () =>
		inVSCode(
			'compare-folder',
			{ examples: [example('comparisons/config-per-environment')] },
			async (page) => {
				await explorerMenu(
					page,
					'config-per-environment',
					'Open Folder in Arbitrary UI'
				);
				const view = preview(page);
				await view.locator('.au-root').first().waitFor({ timeout: 20_000 });
				await runCommand(page, 'View: Close Primary Side Bar');
				await page.waitForTimeout(1500);
				const row = (key: string) =>
					view.locator('tr', { hasText: key }).first().locator('.au-td');
				return still(page, [
					{
						target: { locator: row('Dsn').nth(1).locator('.au-missing') },
						text: 'not set in this file',
						below: 50
					},
					{
						target: {
							locator: view
								.locator('thead th', { hasText: 'appsettings.Development' })
								.first()
						},
						text: 'one column per file',
						below: 440
					},
					{
						target: {
							locator: view.getByRole('button', { name: /Differences only/ })
						},
						text: 'hide what is the same',
						below: 540
					}
				]);
			}
		)
} satisfies Scene;
