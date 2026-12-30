// A click in the editor brings its value into view in the preview, which flashes it; an
// Alt+click in the preview selects the value in the editor.
import {
	clickOpenPreview,
	example,
	openFile,
	preview,
	runCommand
} from '../../../apps/vscode/ui-tests/harness.ts';
import { inVSCode, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/vscode/media/follow-cursor.gif',
	record: () =>
		inVSCode(
			'follow-cursor',
			{ examples: [example('tables')] },
			async (page) => {
				await runCommand(page, 'View: Close Primary Side Bar');
				await openFile(page, '2000-orders.json');
				await clickOpenPreview(page);
				const view = preview(page);
				await view.locator('.au-table').first().waitFor({ timeout: 20_000 });
				await page.waitForTimeout(1000);
				const before = await still(page);

				// Go to Line only scrolls there; the click puts the cursor on the value.
				await page.locator('.tab', { hasText: '2000-orders.json' }).click();
				await page.keyboard.press('Control+G');
				await page.keyboard.type('1996');
				await page.keyboard.press('Enter');
				const word = page
					.locator('.editor-group-container.active .view-line', {
						hasText: '"ORD-202600167"'
					})
					.getByText('ORD-202600167');
				await word.click();
				const flashed = view.locator('.au-flash').first();
				await flashed.waitFor({ timeout: 10_000 });
				const follows = await still(page, [
					{ target: { locator: word }, text: 'the cursor here…', below: 60 },
					{
						target: { locator: flashed },
						text: '…shows the row here',
						below: 60
					}
				]);

				const back = view
					.locator('.au-table tbody .au-td', { hasText: 'ORD-202600170' })
					.first();
				await back.click({ modifiers: ['Alt'] });
				const selected = page
					.locator('.editor-group-container .view-line', {
						hasText: '"ORD-202600170"'
					})
					.first();
				await selected.waitFor();
				await page.waitForTimeout(400);
				const alt = await still(page, [
					{ target: { locator: back }, text: 'Alt+click a value…', below: 60 },
					{
						target: { locator: selected },
						text: '…and the editor selects it',
						below: 60
					}
				]);
				return [
					{ png: before, holdMs: 1200 },
					{ png: follows, holdMs: 3200 },
					{ png: alt, holdMs: 3200 }
				];
			}
		)
} satisfies Scene;
