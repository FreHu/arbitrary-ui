import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import SharedLabels from './SharedLabels.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

describe('the shared labels list', () => {
	it('counts the fields, and opens to each one’s wording and the file it comes from', async () => {
		await render(SharedLabels, {
			shared: [
				{
					field: 'amount',
					label: 'Amount',
					from: '01-tables/labels.json'
				},
				{ field: 'status', from: 'labels.json' }
			],
			locale: 'en'
		});
		const summary = page.getByText('2 fields worded by shared labels files');
		await expect.element(summary).toBeVisible();
		await expect
			.element(page.getByText('01-tables/labels.json'))
			.not.toBeVisible();
		await summary.click();
		await expect
			.element(
				page.getByRole('row', { name: /amount Amount 01-tables\/labels\.json/ })
			)
			.toBeVisible();
		await expect
			.element(
				page.getByRole('row', { name: /status its values labels\.json/ })
			)
			.toBeVisible();
	});
});
