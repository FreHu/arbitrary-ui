// A public product page beside the side panel, which shows the JSON-LD the page carries for search
// engines: its offer, shipping, rating and reviews, of which the page shows the name and price. No
// pick and no response: the panel lists the page's own data by itself.
import { afterCapture, siteBesidePanel, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/chrome/store/chrome-page-data.png',
	record: () =>
		siteBesidePanel(
			'/product.html',
			(site) => site.locator('h1').waitFor(),
			async ({ site, panel }) => {
				const entry = panel
					.locator('[aria-label="Captured responses"] button', {
						hasText: 'JSON-LD'
					})
					.first();
				await afterCapture(panel, entry);
				await entry.click();
				await panel
					.getByText('Orbit Ceramics')
					.first()
					.waitFor({ timeout: 15_000 });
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
				return { site: page, panel: shown };
			}
		)
} satisfies Scene;
