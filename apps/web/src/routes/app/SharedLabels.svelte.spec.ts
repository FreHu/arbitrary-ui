import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import SharedLabels from './SharedLabels.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

describe('the shared labels list', () => {
	it('counts the fields, and opens to each one’s wording and the file it comes from', async () => {
		await render(SharedLabels, {
			shared: [
				{
					field: 'amount',
					label: 'Amount',
					from: 'tables/labels.json'
				},
				{ field: 'status', from: 'labels.json' }
			],
			locale: 'en'
		});
		const summary = page.getByText(t('app.sharedLabels', { count: 2, n: '2' }));
		await expect.element(summary).toBeVisible();
		await expect
			.element(page.getByText('tables/labels.json'))
			.not.toBeVisible();
		await summary.click();
		await expect
			.element(
				page.getByRole('row', { name: /amount Amount tables\/labels\.json/ })
			)
			.toBeVisible();
		await expect
			.element(
				page.getByRole('row', {
					name: new RegExp(
						`status ${t('app.sharedLabelsValues')} labels\\.json`
					)
				})
			)
			.toBeVisible();
	});
});
