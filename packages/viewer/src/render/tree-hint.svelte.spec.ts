import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { show } from './table-testing';

const files = [
	{ path: 'docs/guide/setup.md', size: 10 },
	{ path: 'docs/guide/usage.md', size: 20 },
	{ path: 'docs/notes.md', size: 30 },
	{ path: 'README.md', size: 40 }
];
const opened = [] as string[];
const tree = {
	$: { tree: columnKey('path') },
	path: { linkTemplate: '{value}' }
};

/** Lists the group lines' labels, in order. */
const groups = () =>
	[...document.querySelectorAll('.au-group .group-label')].map((g) =>
		g.textContent?.trim()
	);

describe('a tree hint', () => {
	it('nests the rows by their paths, each folder shut until opened', async () => {
		await show(files, tree, undefined, {
			openLink: (href) => {
				opened.push(href);
				return { opened: true };
			}
		});
		expect(groups()).toEqual(['docs']);
		await expect
			.element(page.getByRole('link', { name: 'README.md' }))
			.toBeVisible();
		await page.getByRole('button', { name: /docs/ }).click();
		expect(groups()).toEqual(['docs', 'guide']);
		await expect
			.element(page.getByRole('link', { name: 'notes.md' }))
			.toBeVisible();
	});

	it('names each row by its last segment, its link the whole path', async () => {
		await show(files, tree, undefined, {
			openLink: (href) => {
				opened.push(href);
				return { opened: true };
			}
		});
		await page.getByRole('button', { name: /docs/ }).click();
		await page.getByRole('button', { name: /guide/ }).click();
		await page.getByRole('link', { name: 'setup.md' }).click();
		expect(opened.at(-1)).toBe('docs/guide/setup.md');
	});
});
