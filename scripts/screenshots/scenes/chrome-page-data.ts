// A public product page beside the side panel, which shows the JSON-LD the page carries for search
// engines: its offer, shipping, rating and reviews, of which the page shows the name and price. No
// pick and no response: the panel lists the page's own data by itself. Page and panel are
// screenshotted apart and set side by side in one 1280×800.
import { launchExtension, openSidePanel } from '../../lib/extension.ts';
import { serveTestSite, TEST_SITE } from '../../lib/test-site.ts';
import { still, type Scene } from '../scene.ts';

const HEIGHT = 800;
const PANEL = 480;
const SITE = 1280 - PANEL;

export default {
	output: 'apps/chrome/store/chrome-page-data.png',
	async record() {
		const { ctx, worker } = await launchExtension({ sites: [TEST_SITE] });
		try {
			await serveTestSite(ctx);
			const site = await ctx.newPage();
			await site.setViewportSize({ width: SITE, height: HEIGHT });
			await site.goto(`${TEST_SITE}/product.html`);
			await site.locator('h1').waitFor();

			const panel = await openSidePanel(ctx, worker, {
				width: PANEL,
				height: HEIGHT,
				asInstalled: true
			});
			await panel.emulateMedia({ colorScheme: 'dark' });
			const entry = panel
				.locator('[aria-label="Captured responses"] button', {
					hasText: 'JSON-LD'
				})
				.first();
			// A page loaded before the panel shows its data once read again.
			const reload = panel.getByRole('button', { name: 'Reload to capture' });
			await reload.or(entry).first().waitFor({ timeout: 15_000 });
			if (await reload.isVisible()) await reload.click();
			await entry.click();
			const rating = panel.getByText('Orbit Ceramics').first();
			await rating.waitFor({ timeout: 15_000 });
			await panel.waitForTimeout(800);
			const shown = await still(panel, [
				{
					// Level with the type, in the room the short fields leave to their right.
					target: {
						locator: panel.getByText('Product', { exact: true }).first()
					},
					text: 'what it tells search engines',
					labelX: 200
				}
			]);

			await site.bringToFront();
			const page = await still(site, [
				{
					target: { locator: site.locator('.price') },
					text: 'the page shows a name and a price',
					labelX: 460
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
