// The top line of the page VS Code and Orca show one file on, laid out by preview-page.css.
import { expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { viewerDoc } from '@arbitrary-ui/viewer/document/doc-testing';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import { mountPage } from '@arbitrary-ui/viewer/preview-page/toolbar-testing';
import './preview-page.css';

/** Shows the file `name` under its toolbar, as VS Code's webview does. */
function shown(name: string, text: string, more: Partial<ViewerDoc> = {}) {
	const app = document.createElement('div');
	app.id = 'app';
	document.body.append(app);
	const { viewer, destroy } = mountPage(app, (toolbar) => {
		toolbar.showsMarkdown(name.endsWith('.md'), true);
		return viewerDoc(text, { name, ...toolbar.chosen, ...more });
	});
	onTestFinished(async () => {
		await destroy();
		app.remove();
	});
	return viewer;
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
		...document.querySelectorAll(
			'.top-line .buttons :is(button, select:not([aria-hidden]))'
		)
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

it('keeps its buttons in place, and one search, from view to view', async () => {
	await page.viewport(700, 800);
	shown(
		'orders.json',
		'[{"id":1,"name":"Jan Horvat"},{"id":2,"name":"Ann Horvat"}]'
	);
	const search = button(t('find.open'));
	const picker = page.getByRole('combobox', { name: t('common.showAs') });
	await expect.element(search).toBeVisible();
	const left = () => search.element().getBoundingClientRect().left;
	const first = left();
	await search.click();
	const box = page.getByRole('searchbox');
	await expect.element(box).toHaveFocus();
	// In the buttons' place, on their line.
	const line = document.querySelector('.top-line')!.getBoundingClientRect();
	const at = box.element().closest('[role=search]')!.getBoundingClientRect();
	expect(at.top).toBeGreaterThanOrEqual(line.top);
	expect(at.bottom).toBeLessThanOrEqual(line.bottom);
	await expect.element(picker).not.toBeInTheDocument();
	await userEvent.keyboard('horvat');
	const status = () =>
		document.querySelector('.au-find-status')?.textContent?.trim();
	await expect.poll(status).toBe(t('find.matchAt', { at: '1', n: '2' }));
	for (const [view, match] of [
		['outline', '.au-outline-current'],
		['structure', '.au-structure-current']
	]) {
		await userEvent.keyboard('{Escape}');
		await picker.selectOptions(view);
		await expect.poll(() => document.querySelector(match)).toBeTruthy();
		expect(left()).toBe(first);
		expect(document.querySelectorAll('input[type=search]')).toHaveLength(0);
		await expect
			.element(button(t('document.edit')))
			.toHaveAttribute(
				'data-tooltip',
				t('document.editBlockedOff', { why: 'view' })
			);
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.element(box).toHaveValue('horvat');
		await expect.poll(status).toMatch(/2$/);
	}
});

it('stays at the top as a long document scrolls', async () => {
	await page.viewport(700, 500);
	const fields = Array.from({ length: 80 }, (_, i) => [`field${i}`, i]);
	shown('long.json', JSON.stringify(Object.fromEntries(fields)));
	await expect.element(page.getByText('Field79')).toBeInTheDocument();
	document.documentElement.scrollTo(0, 800);
	await expect.poll(() => scrollY).toBeGreaterThan(500);
	const line = document.querySelector('.top-line')!.getBoundingClientRect();
	expect(line.top).toBe(0);
});

it('takes its words to the next document only while it is open', async () => {
	const viewer = shown('a.json', '[{"name":"Jan"}]');
	const box = page.getByRole('searchbox');
	await button(t('find.open')).click();
	await userEvent.keyboard('jan');
	viewer.update({ name: 'b.json', text: '[{"name":"Jana"}]' });
	await expect.element(page.getByText('Jana')).toBeVisible();
	await expect.element(box).toHaveValue('jan');
	await userEvent.keyboard('{Escape}');
	viewer.update({ name: 'c.json', text: '[{"name":"Janek"}]' });
	await expect.element(page.getByText('Janek')).toBeVisible();
	await button(t('find.open')).click();
	await expect.element(box).toHaveValue('');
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

it.each(['notes.md', 'orders.json'])(
	'keeps every button of %s on the line in a narrow pane, the view picker as an icon',
	async (name) => {
		await page.viewport(300, 600);
		shown(name, name.endsWith('.md') ? '# A\n\n## B\n\n## C\n' : '[{"id":1}]');
		const picker = page.getByRole('combobox', { name: t('common.showAs') });
		await expect.element(picker).toBeVisible();
		const width = () => picker.element().getBoundingClientRect().width;
		expect(width()).toBeLessThan(30);
		for (const view of ['structure', 'preview']) {
			await picker.selectOptions(view);
			for (const e of document.querySelectorAll(
				'.top-line .buttons :is(button, select:not([aria-hidden]))'
			))
				expect(e.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
		}
		await page.viewport(700, 600);
		await expect.poll(width).toBeGreaterThan(60);
	}
);
