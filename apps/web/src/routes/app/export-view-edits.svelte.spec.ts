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
import {
	exported,
	exportedWith
} from '@arbitrary-ui/viewer/export/download-testing';
import Page from './+page.svelte';
import { openFiles } from './open-files-testing';

vi.mock(
	'@arbitrary-ui/viewer/export/download',
	() => import('@arbitrary-ui/viewer/export/download-testing')
);

/** Opens the app on `files`, picked together. */
async function openOn(files: Record<string, string>) {
	exported.length = 0;
	exportedWith.length = 0;
	localStorage.clear();
	await page.viewport(1400, 1000);
	await render(Page);
	openFiles(files);
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
}

/** Opens the app on a file of two cards. */
const openCards = () =>
	openOn({
		'cards.json': JSON.stringify([
			{ id: 1, card: '4242 4242 4242 4242' },
			{ id: 2, card: '5555 5555 5555 4444' }
		])
	});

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

describe('exporting files opened together', () => {
	it('reads one the compared data names from what was opened', async () => {
		await openOn({
			'a.json': '{ "see": "b.json" }',
			'b.json': '{ "see": "a.json" }'
		});
		await userEvent.click(
			page.getByRole('button', { name: t('app.exportPage'), exact: true })
		);
		await expect.poll(() => exported.length).toBe(1);
		// No folder to read them from: unread, they would stop the export.
		const { folder } = exportedWith[0];
		expect(folder?.files).toContain('b.json');
		const bytes = await folder!.read('b.json');
		expect(new TextDecoder().decode(bytes)).toContain('a.json');
	});
});
