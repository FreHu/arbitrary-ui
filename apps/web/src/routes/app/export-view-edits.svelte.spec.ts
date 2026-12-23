// An export shows what the preview shows: what the reader changed in the view and hasn't saved goes
// into it, so a mask picked in a column's settings masks the exported page too.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import {
	openPanelGroup,
	openSettings,
	panelClick
} from '@arbitrary-ui/viewer/render/table-testing';
import { exported } from '@arbitrary-ui/viewer/export/download-testing';
import Page from './+page.svelte';

vi.mock(
	'@arbitrary-ui/viewer/export/download',
	() => import('@arbitrary-ui/viewer/export/download-testing')
);

/** Opens the app on a file of two cards. */
async function openCards() {
	exported.length = 0;
	localStorage.clear();
	await page.viewport(1400, 1000);
	await render(Page);
	const input = document.querySelector<HTMLInputElement>('input.file-input')!;
	const list = new DataTransfer();
	list.items.add(
		new File(
			[
				JSON.stringify([
					{ id: 1, card: '4242 4242 4242 4242' },
					{ id: 2, card: '5555 5555 5555 4444' }
				])
			],
			'cards.json',
			{ type: 'application/json' }
		)
	);
	input.files = list.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
	await expect
		.poll(() => document.querySelector('.au-table td[data-key="card"]'))
		.toBeTruthy();
}

describe('exporting a view changed and not saved', () => {
	it('titles the page by a heading given in the View menu', async () => {
		await openCards();
		await userEvent.click(
			page.getByRole('button', { name: t('app.viewMenu') })
		);
		await userEvent.click(
			page.getByRole('menuitem', { name: t('app.documentHeading') })
		);
		await userEvent.fill(
			page.getByRole('textbox', { name: t('document.headingLabel') }),
			'Test cards'
		);
		await userEvent.keyboard('{Enter}');
		await userEvent.click(
			page.getByRole('button', { name: t('app.exportPage'), exact: true })
		);
		await expect.poll(() => exported.length).toBe(1);
		expect(exported[0].title).toBe('Test cards');
		expect(exported[0].auiOptions.$?.heading).toBe('Test cards');
	});

	it('masks the page by a mask picked in the column settings', async () => {
		await openCards();
		await openSettings(
			document.querySelector('.au-table td[data-key="card"]')!
		);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await userEvent.keyboard('{Escape}');

		await userEvent.click(
			page.getByRole('button', { name: t('app.exportPage'), exact: true })
		);
		await expect.poll(() => exported.length).toBe(1);
		// Written as the page is, with no renderer: the document it carries is what counts.
		const html = await exportHtml({ js: '', css: '' }, exported[0], {
			readable: true
		});
		expect(html).not.toContain('4242');
		expect(exported[0].auiOptions['$[].card']).toEqual({ mask: 'redact' });
		// The app is drawn in its own fonts here; the page goes out in the reader's.
		expect(exported[0].fonts).toBe('system');
	});
});
