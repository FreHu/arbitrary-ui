// The top line of the page VS Code and Orca show one file on, laid out by preview-page.css.
import { expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { viewerDoc } from '@arbitrary-ui/viewer/document/doc-testing';
import { mountOwnViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import { mountToolbar } from '@arbitrary-ui/viewer/preview-page/toolbar';
import { storage } from '@arbitrary-ui/viewer/preview-page/toolbar-testing';
import './preview-page.css';

/** Shows the file `name` under its toolbar, as VS Code's webview does. */
function shown(name: string, text: string, more: Partial<ViewerDoc> = {}) {
	const app = document.createElement('div');
	app.id = 'app';
	document.body.append(app);
	const at: { viewer?: ReturnType<typeof mountOwnViewer> } = {};
	const toolbar = mountToolbar(storage(), () => at.viewer);
	toolbar.showsMarkdown(name.endsWith('.md'));
	at.viewer = mountOwnViewer(
		app,
		viewerDoc(text, {
			name,
			...toolbar.chosen,
			...more
		}),
		{
			fillsWindow: true,
			opensSearch: true,
			viewStatus: toolbar.status,
			canEdit: (on, why) => toolbar.canEdit(on, why)
		}
	);
	onTestFinished(async () => {
		await at.viewer?.destroy();
		await toolbar.destroy();
		app.remove();
	});
}

const button = (name: string) =>
	page.getByRole('button', { name, exact: true });

it('holds Edit, the search, Show as and the display settings, level with each other', async () => {
	await page.viewport(700, 800);
	shown(
		'orders.json',
		'[{"id":1,"name":"Jan Horvat"},{"id":2,"name":"Ann Berg"}]'
	);
	await expect.element(page.getByText('Jan Horvat')).toBeVisible();
	const row = [
		...document.querySelectorAll('.top-line > .buttons > :is(button, select)')
	];
	expect(
		row.map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim())
	).toEqual([
		t('document.edit'),
		t('find.open'),
		t('common.showAs'),
		t('app.displaySettings')
	]);
	const boxes = row.map((e) => e.getBoundingClientRect());
	for (const { height, top } of boxes) {
		expect(height).toBe(boxes[0].height);
		expect(Math.abs(top - boxes[0].top)).toBeLessThanOrEqual(0.5);
	}
	expect(document.querySelector('.au-root .corner-tools')).toBeNull();

	await button(t('find.open')).click();
	const box = page.getByRole('searchbox');
	await expect.element(box).toHaveFocus();
	await userEvent.keyboard('Jan{Escape}');
	await expect.element(button(t('find.open'))).toHaveFocus();
});

it('has no search while the outline shows, which has its own', async () => {
	shown('orders.json', '[{"id":1,"name":"Jan Horvat"}]');
	await expect.element(button(t('find.open'))).toBeVisible();
	await page
		.getByRole('combobox', { name: t('common.showAs') })
		.selectOptions('outline');
	await expect.element(page.getByRole('tree')).toBeVisible();
	await expect.element(button(t('find.open'))).not.toBeInTheDocument();
});

it('of a markdown file covers nothing of the outline’s rail, on a narrow page', async () => {
	await page.viewport(560, 700);
	const long = 'Some text to scroll past.\n\n'.repeat(40);
	shown(
		'contents.md',
		`# First part\n\n${long}# Second part\n\nThe end.\n\n# Third part\n\nMore.\n`,
		{ auiFiles: [{ kind: 'own', file: 'contents.aui.json', options: 1 }] }
	);
	await expect
		.poll(() => document.querySelector('.au-heading-rail'))
		.toBeTruthy();
	await expect.element(button(t('app.viewMenu'))).toBeVisible();
	const rail = document
		.querySelector('.au-heading-rail')!
		.getBoundingClientRect();
	expect(rail.width * rail.height).toBeGreaterThan(0);
	const over = [
		...document.querySelectorAll(
			'.webview-top-line button, .au-doc-tools button'
		)
	].filter((e) => {
		const b = e.getBoundingClientRect();
		return (
			b.width
			&& b.left < rail.right
			&& b.right > rail.left
			&& b.top < rail.bottom
			&& b.bottom > rail.top
		);
	});
	expect(over).toEqual([]);
});
