// The made-up shop's admin page beside the side panel, which shows the orders the page loaded as a
// table. Playwright can't open Chrome's own side panel, so the panel's page is screenshotted on its
// own and set beside the site's in one 1280×800 picture, the size the Web Store takes.
import { launchExtension, openSidePanel } from '../../lib/extension.ts';
import { serveTestSite, TEST_SITE } from '../../lib/test-site.ts';
import { still, type Scene } from '../scene.ts';

const HEIGHT = 800;
const PANEL = 480;
const SITE = 1280 - PANEL;

export default {
	output: 'apps/chrome/store/chrome-side-panel.png',
	async record() {
		const { ctx, worker } = await launchExtension({ sites: [TEST_SITE] });
		try {
			await serveTestSite(ctx);
			const site = await ctx.newPage();
			await site.setViewportSize({ width: SITE, height: HEIGHT });
			await site.goto(TEST_SITE);
			await site.locator('#orders tr').first().waitFor();

			const panel = await openSidePanel(ctx, worker, {
				width: PANEL,
				height: HEIGHT,
				asInstalled: true
			});
			await panel.emulateMedia({ colorScheme: 'dark' });
			// What loaded before the panel opened is listed as missed, unless the page was quicker
			// to register: either way it ends with the orders read from the first response.
			const reload = panel.getByRole('button', { name: 'Reload to capture' });
			const rows = panel.locator('.au-root tbody tr').first();
			await reload.or(rows).first().waitFor({ timeout: 15_000 });
			if (await reload.isVisible()) await reload.click();
			await rows.waitFor();
			await panel.waitForTimeout(800);
			const shown = await still(panel, [
				{
					target: {
						locator: panel
							.locator('[aria-label="Captured responses"] button', {
								hasText: 'orders'
							})
							.first()
					},
					text: 'what the page loaded',
					below: 420
				},
				{
					target: {
						locator: panel
							.locator('.au-root thead th', { hasText: 'Customer' })
							.first()
					},
					text: 'every field of it, as a table',
					below: 330
				}
			]);

			await site.bringToFront();
			const page = await still(site, [
				{
					target: { locator: site.locator('table thead') },
					text: 'the page shows three fields',
					below: 420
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
