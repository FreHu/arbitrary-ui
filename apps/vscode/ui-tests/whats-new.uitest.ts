// What's new after an update: shown inside the first preview that opens, once, and never after a
// fresh install. `ARBITRARY_UI_SEEN_VERSION` stands in for the version an earlier install stored.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	closeAllEditors,
	explorerMenu,
	preview,
	previewShows,
	session,
	withVSCode
} from './harness.ts';

const files = {
	'orders.json': JSON.stringify([{ id: 'ORD-1', total: 120.5 }], null, 2),
	'stock.json': JSON.stringify([{ sku: 'SKU-1', count: 4 }], null, 2)
};

describe('after an update from 0.11.0', () => {
	const s = session('whats-new-update', {
		files,
		env: { ARBITRARY_UI_SEEN_VERSION: '0.11.0' }
	});

	test('the first preview shows what came since, inside the preview', () =>
		s.run('the first preview shows what came since', async ({ page, step }) => {
			await step('open orders.json in Arbitrary UI');
			await explorerMenu(page, 'orders.json', 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, '120.5');

			await step('What’s new lists 0.12.0, not 0.11.0 seen before');
			const dialog = view.getByRole('dialog', { name: "What's new" });
			await dialog.waitFor({ timeout: 20_000 });
			const version = (v: string) =>
				dialog.getByRole('heading', { name: new RegExp(`^${v}\\b`) });
			assert.equal(await version('0\\.12\\.0').count(), 1);
			assert.equal(await version('0\\.11\\.0').count(), 0);
			assert.equal(
				await page.locator('.notifications-toasts .notification-toast').count(),
				0,
				'no notification'
			);

			await step('Close closes it');
			await dialog.getByRole('button', { name: 'Close' }).click();
			await dialog.waitFor({ state: 'hidden' });
		}));

	test('the next preview shows nothing: the version was stored first', () =>
		s.run('the next preview shows nothing', async ({ page, step }) => {
			await closeAllEditors(page);
			await step('open stock.json in Arbitrary UI');
			await explorerMenu(page, 'stock.json', 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'SKU-1');
			// Long enough for the host's answer to the preview's ready.
			await page.waitForTimeout(1000);
			assert.equal(
				await view.getByRole('dialog', { name: "What's new" }).count(),
				0
			);
		}));
});

test('a fresh install shows no What’s new', () =>
	withVSCode('whats-new-fresh', { files }, async ({ page, step }) => {
		await step('open orders.json in Arbitrary UI');
		await explorerMenu(page, 'orders.json', 'Open Arbitrary UI to the Side');
		const view = preview(page);
		await previewShows(view, '120.5');
		await page.waitForTimeout(1000);
		assert.equal(
			await view.getByRole('dialog', { name: "What's new" }).count(),
			0
		);
	}));
