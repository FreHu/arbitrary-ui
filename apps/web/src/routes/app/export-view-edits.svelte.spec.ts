// An export shows what the preview shows: what the reader changed in the view and hasn't saved goes
// into it, so a mask picked in a column's settings masks the exported page too.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { exportHtml, type ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import {
	openPanelGroup,
	openSettings,
	panelClick
} from '@arbitrary-ui/viewer/render/table-testing';
import Page from './+page.svelte';

const exported: ExportedDoc[] = [];
vi.mock('../../export/download.ts', () => ({
	downloadPage: (doc: ExportedDoc) => {
		exported.push(doc);
		return Promise.resolve();
	},
	downloadDataCopy: () => {},
	downloadWorkFiles: () => Promise.resolve()
}));

describe('exporting a view changed and not saved', () => {
	it('masks the page by a mask picked in the column settings', async () => {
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
	});
});
