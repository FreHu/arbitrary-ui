// The right-click picker: a webhook's payload, one minified line in an admin page's code block, read
// as data in the side panel. Playwright can't open Chrome's right-click menu, so the scene puts in
// what choosing "Show in Arbitrary UI…" puts in (background.js), then hovers and clicks the block as
// a person would. Page and panel are screenshotted apart and set side by side in one 1280×800.
import {
	activeTabId,
	launchExtension,
	openSidePanel
} from '../../lib/extension.ts';
import { serveTestSite, TEST_SITE } from '../../lib/test-site.ts';
import { still, type Scene } from '../scene.ts';

const HEIGHT = 800;
const PANEL = 480;
const SITE = 1280 - PANEL;

export default {
	output: 'apps/chrome/store/chrome-pick.png',
	async record() {
		const { ctx, worker } = await launchExtension({ sites: [TEST_SITE] });
		try {
			await serveTestSite(ctx);
			const site = await ctx.newPage();
			await site.setViewportSize({ width: SITE, height: HEIGHT });
			await site.goto(`${TEST_SITE}/webhooks.html`);
			await site.locator('pre').waitFor();
			// The shop's tab, taken while it is the active one: the panel's page becomes it next.
			const tabId = await activeTabId(worker);

			const panel = await openSidePanel(ctx, worker, {
				width: PANEL,
				height: HEIGHT,
				asInstalled: true
			});
			await panel.emulateMedia({ colorScheme: 'dark' });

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
			const lines = panel.getByText('Blue mug').first();
			await lines.waitFor({ timeout: 15_000 });
			await panel.waitForTimeout(800);
			const shown = await still(panel, [
				{
					// Level with the date, in the room the short fields leave to their right.
					target: { locator: panel.getByText('Nov 27, 2026').first() },
					text: 'the payload, readable',
					labelX: 300
				}
			]);

			const both = await ctx.newPage();
			await both.setViewportSize({ width: 1280, height: HEIGHT });
			const img = (png: Buffer) =>
				`<img src="data:image/png;base64,${png.toString('base64')}">`;
			await both.setContent(
				`<body style="margin:0;display:flex">${img(page)}${img(shown)}</body>`
			);
			return await both.screenshot();
		} finally {
			await ctx.close();
		}
	}
} satisfies Scene;
