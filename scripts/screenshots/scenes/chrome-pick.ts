// The right-click picker: a webhook's payload, one minified line in an admin page's code block, read
// as data in the side panel. Playwright can't open Chrome's right-click menu, so the scene puts in
// what choosing "Show in Arbitrary UI…" puts in (background.js), then hovers and clicks the block as
// a person would.
import { siteBesidePanel, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/chrome/store/chrome-pick.png',
	record: () =>
		siteBesidePanel(
			'/webhooks.html',
			(site) => site.locator('pre').waitFor(),
			async ({ worker, site, panel, tabId }) => {
				// What the menu item runs once chosen, on the tab it was chosen on.
				await worker.evaluate(async (tabId) => {
					const target = { tabId };
					await chrome.scripting.executeScript({ target, files: ['relay.js'] });
					await chrome.scripting.executeScript({
						target,
						files: ['hook.js'],
						world: 'MAIN'
					});
					await chrome.scripting.executeScript({ target, files: ['pick.js'] });
				}, tabId);

				await site.bringToFront();
				const block = site.locator('pre');
				await block.hover();
				await site.waitForTimeout(300);
				const page = await still(site, [
					{
						target: { locator: block },
						text: 'right-click, Show in Arbitrary UI…, and pick a block',
						below: 220
					}
				]);

				await block.click();
				await panel.getByText('Blue mug').first().waitFor({ timeout: 15_000 });
				await panel.waitForTimeout(800);
				const shown = await still(panel, [
					{
						// Level with the date, in the room the short fields leave to their right.
						target: { locator: panel.getByText('Nov 27, 2026').first() },
						text: 'the payload, readable',
						labelX: 300
					}
				]);
				return { site: page, panel: shown };
			}
		)
} satisfies Scene;
