// An export shows what the preview shows: what the reader changed in the view and hasn't saved goes
// into it, so a mask picked in a column's settings masks the exported page too.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
	madeUpToken,
	TOKEN_SIGNATURE
} from '@arbitrary-ui/core/infer/token-testing';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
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

/** Exports what shows as a page, which `exported` then holds. */
async function exportPage() {
	await userEvent.click(
		page.getByRole('button', { name: t('app.exportPage'), exact: true })
	);
	await userEvent.click(
		page
			.getByRole('dialog')
			.getByRole('button', { name: t('exportFiles.now'), exact: true })
	);
	await expect.poll(() => exported.length).toBe(1);
}

/** Exports the page and writes it with no renderer: the document it carries is what counts. */
async function exportedHtml() {
	await exportPage();
	return exportHtml({ js: '', css: '' }, exported[0], { readable: true });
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
		await exportPage();
		expect(exported[0].title).toBe('Test cards');
		expect(exported[0].auiOptions.$?.heading).toBe('Test cards');
	});

	it('masks the page by a mask picked in the column settings', async () => {
		await openCards();
		await openSettings(
			document.querySelector('.au-table .au-td[data-key="card"]')!
		);
		await openPanelGroup(t('menu.mask'));
		await panelClick(t('menu.maskRedact'));
		await userEvent.keyboard('{Escape}');

		const html = await exportedHtml();
		expect(html).not.toContain('4242');
		expect(exported[0].auiOptions['$[].card']).toEqual({ mask: 'redact' });
		// The app is drawn in its own fonts here; the page goes out in the reader's.
		expect(exported[0].fonts).toBe('system');
	});
});

describe('exporting files opened together', () => {
	it('of two tokens carries their claims and that nobody checked them, without their signatures', async () => {
		await openOn({
			'works.jwt': madeUpToken({ aud: 'orders' }),
			'fails.jwt': madeUpToken({ aud: 'stock' })
		});
		await expect
			.element(page.getByText(t('document.tokensUnchecked')))
			.toBeVisible();
		const html = await exportedHtml();
		expect(html).toContain('"stock"');
		expect(html).toContain(
			`works.jwt","intro":"${t('document.tokenUnchecked')}`
		);
		expect(html).not.toContain(TOKEN_SIGNATURE);
	});

	it('reads one the compared data names from what was opened', async () => {
		await openOn({
			'a.json': '{ "see": "b.json" }',
			'b.json': '{ "see": "a.json" }'
		});
		await exportPage();
		// No folder to read them from: unread, they would stop the export.
		const { folder } = exportedWith[0];
		expect(folder?.files).toContain('b.json');
		const bytes = await folder!.read('b.json');
		expect(new TextDecoder().decode(bytes)).toContain('a.json');
	});
});
