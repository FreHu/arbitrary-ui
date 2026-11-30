// The made-up shop's admin page beside the side panel, which shows the orders the page loaded as a
// table.
import { afterCapture, siteBesidePanel, still, type Scene } from '../scene.ts';

export default {
	output: 'apps/chrome/store/chrome-side-panel.png',
	record: () =>
		siteBesidePanel(
			'',
			(site) => site.locator('#orders tr').first().waitFor(),
			async ({ site, panel }) => {
				// Ends with the orders read from the first response.
				await afterCapture(panel, panel.locator('.au-root tbody tr').first());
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
				return { site: page, panel: shown };
			}
		)
} satisfies Scene;
