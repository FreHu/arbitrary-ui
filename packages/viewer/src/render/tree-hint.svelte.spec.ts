import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { menuLines, rightClick, show } from './table-testing';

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

	it('a group line’s right-click menu: the host’s commands on it, then opening or closing all below', async () => {
		const asked: string[][] = [];
		const ran: string[] = [];
		await show(files, tree, undefined, {
			groupCommands: (_table: unknown, segments: string[]) => {
				asked.push(segments);
				return [{ label: 'Open', run: () => ran.push(segments.join('/')) }];
			}
		});
		const line = (label: string) =>
			[...document.querySelectorAll('tr.au-group')].find(
				(tr) => tr.querySelector('.group-label')?.textContent?.trim() === label
			)!;
		rightClick(line('docs'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines()).toEqual(['Open', '—', 'Expand all', 'Collapse all']);
		expect(asked.at(-1)).toEqual(['docs']);

		await page.getByRole('menuitem', { name: 'Expand all' }).click();
		await expect.poll(groups).toEqual(['docs', 'guide']);
		await expect
			.element(page.getByRole('link', { name: 'setup.md' }))
			.toBeVisible();

		rightClick(line('guide'));
		await page.getByRole('menuitem', { name: 'Open' }).click();
		expect(ran).toEqual(['docs/guide']);

		rightClick(line('docs'));
		await page.getByRole('menuitem', { name: 'Collapse all' }).click();
		await expect.poll(groups).toEqual(['docs']);
		// Opened again by a click, what was below stays closed.
		await page.getByRole('button', { name: /docs/ }).click();
		await expect.poll(groups).toEqual(['docs', 'guide']);
		expect(page.getByRole('link', { name: 'setup.md' }).query()).toBeNull();
	});
});
