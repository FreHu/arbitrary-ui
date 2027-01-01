// The structure of a markdown file, the list of its files, on the app's page: the search goes with what shows, and Back
// returns to the list as it was.
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { NOTHING_KEPT, openApp, rememberFolder } from './page-testing.ts';

const FILES = {
	'm.md':
		'# M\n\nThe harvest was late. [a](a.md) [b](b.md)\n\nharvest again\n\n```csv #sums\nn\n1\n```\n',
	'a.md': '# A\n\nharvest in a. [d](d.json)\n',
	'b.md': '# B\n\n[a](a.md)\n',
	'd.json': '{"v":"harvest"}'
};
const button = (name: string) =>
	page.getByRole('button', { name, exact: true }).first();
const names = () =>
	[...document.querySelectorAll('.au-linked .line')].map((l) =>
		l.textContent?.replace(/\s+/g, ' ').trim()
	);
/** Opens m.md from a folder, at its structure. */
async function atStructure() {
	await rememberFolder(FILES);
	await openApp(
		{ folder: 'page-spec', file: 'm.md', layout: 'one', panes: 'structure' },
		NOTHING_KEPT
	);
	await expect.poll(names).toEqual(['sums', 'a.md', 'b.md']);
}
/** Types in the search of the status bar, and gives what it says it found. */
async function finds(words: string) {
	const box = page.getByRole('searchbox').last();
	await box.fill(words);
	return () =>
		box.element().closest('[role=search]')?.textContent?.replace(/\s+/g, ' ');
}

describe('the search after a visit to the structure', () => {
	it('looks through the page again once the preview shows', async () => {
		await atStructure();
		await button(t('app.preview')).click();
		await expect.element(page.getByText('harvest again')).toBeVisible();
		await button(t('common.structure')).click();
		await expect.poll(names).toContain('a.md');
		await expect.poll(await finds('harvest')).toContain(t('find.noMatches'));
		await button(t('app.preview')).click();
		await expect.poll(await finds('harvest')).toMatch(/1 \D+ 2/);
	});

	it('looks through a file opened from the list', async () => {
		await atStructure();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		await expect.poll(await finds('harvest')).toMatch(/1 \D+ 1/);
	});
});

describe('Back from a file opened in the list', () => {
	it('returns to the list as it was, its documents open', async () => {
		await atStructure();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		await expect.poll(names).toHaveLength(4);
		const before = names();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		history.back();
		await expect.poll(names).toEqual(before);
	});

	it('returns to the diagram too, where it was moved to', async () => {
		await atStructure();
		await button(t('linked.modeDiagram')).click();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		const boxes = () => document.querySelectorAll('.au-linked-box').length;
		const moved = () =>
			document.querySelector<HTMLElement>('.au-linked-diagram .drawing')?.style
				.transform;
		await expect.poll(boxes).toBe(2);
		await button(t('structure.zoomIn')).click();
		await new Promise(requestAnimationFrame);
		const before = moved();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		history.back();
		await expect.poll(boxes).toBe(2);
		await expect.poll(moved).toBe(before);
	});
});
